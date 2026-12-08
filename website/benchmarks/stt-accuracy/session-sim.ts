/**
 * Replays recorded speech-to-text output through the desktop's own logic:
 *
 *   live messages  → lib/liveTranscript   (caption assembly)
 *   captions + batch takes → lib/utteranceDraft (the question draft)
 *   draft + speaking / transcribing flags → lib/autoAnswer (when it would answer)
 *
 * The result is the text the app would have sent for an answer, not just what
 * the provider returned. Nothing here is a copy of app logic — it imports it.
 */
import { createAutoAnswerState, stepAutoAnswer, AUTO_ANSWER_TUNING } from "../../../desktop/src/lib/autoAnswer";
import { createLiveTranscript } from "../../../desktop/src/lib/liveTranscript";
import { createDraftRefs, ingestSpeechDraft } from "../../../desktop/src/lib/utteranceDraft";
import type { LiveEvent } from "./live";

export type SimTake = {
  /** Playback time when the silence take left the capture buffer. */
  takenAtMs: number;
  /** Playback time when its transcript came back. */
  returnedAtMs: number;
  text: string;
};

export type SimInput = {
  live: LiveEvent[] | null;
  takes: SimTake[];
  /** `speech` flag of each 80 ms live pull, in order. */
  pullSpeech: boolean[];
  /** Total playback length. */
  endMs: number;
};

export type SimOutput = {
  /** Caption after the last live message (what the live socket alone produced). */
  liveCaption: string;
  /** Draft on screen at the end — what a late Ctrl+Enter sends. */
  draft: string;
  /** Playback time of the last change to the draft. */
  draftSettledAtMs: number | null;
  /** First time any text reached the draft. */
  firstTextAtMs: number | null;
  autoAnswer: { atMs: number; text: string; confidence: string } | null;
};

const PULL_MS = 80;
/** Real timestamps are epoch-sized; a zero-based clock would look "recent" to the merge window. */
const CLOCK_BASE = 1_700_000_000_000;

type Step =
  | { at: number; order: number; kind: "live"; event: LiveEvent }
  | { at: number; order: number; kind: "take-start" }
  | { at: number; order: number; kind: "take-done"; take: SimTake }
  | { at: number; order: number; kind: "tick" };

export function simulateSession(input: SimInput): SimOutput {
  const refs = createDraftRefs();
  const transcript = createLiveTranscript();
  let draftChangedAt: number | null = null;
  let firstTextAt: number | null = null;
  let shown = "";
  let now = 0;
  const sink = {
    onUtterance: () => undefined,
    onLiveQuestion: (text: string) => {
      if (text !== shown) {
        shown = text;
        draftChangedAt = now;
        firstTextAt ??= now;
      }
    },
  };

  const steps: Step[] = [];
  let order = 0;
  let closeSentAt = Number.POSITIVE_INFINITY;
  for (const event of input.live ?? []) {
    if (event.type === "CloseSent") closeSentAt = event.atMs;
  }
  for (const event of input.live ?? []) {
    if (event.atMs > closeSentAt) continue;
    steps.push({ at: event.atMs, order: (order += 1), kind: "live", event });
  }
  for (const take of input.takes) {
    steps.push({ at: take.takenAtMs, order: (order += 1), kind: "take-start" });
    steps.push({ at: take.returnedAtMs, order: (order += 1), kind: "take-done", take });
  }
  const lastStep = Math.max(input.endMs, ...input.takes.map((take) => take.returnedAtMs + 200));
  for (let at = 0; at <= lastStep + 4_000; at += AUTO_ANSWER_TUNING.tickMs) {
    steps.push({ at, order: (order += 1), kind: "tick" });
  }
  steps.sort((a, b) => a.at - b.at || a.order - b.order);

  // liveCaption.ts: hearing goes on with a speech pull, off 140 ms after the first quiet pull.
  const liveHearingAt = (at: number): boolean => {
    const pull = Math.floor(at / PULL_MS) - 1;
    if (pull < 0) return false;
    let lastSpeech = -1;
    for (let i = Math.min(pull, input.pullSpeech.length - 1); i >= 0; i -= 1) {
      if (input.pullSpeech[i]) {
        lastSpeech = i;
        break;
      }
    }
    if (lastSpeech < 0) return false;
    // Quiet pull lastSpeech+1 arrives at (lastSpeech + 2) * PULL_MS and starts the 140 ms timer.
    return at < (lastSpeech + 2) * PULL_MS + 140;
  };

  let inFlightTakes = 0;
  let takeHearingUntil = -1;
  let auto = createAutoAnswerState();
  let fired: SimOutput["autoAnswer"] = null;

  for (const step of steps) {
    now = step.at;
    if (step.kind === "live") {
      const event = step.event;
      if (event.type === "SocketDropped") continue;
      if (event.type === "SocketReopened") {
        transcript.reset();
        continue;
      }
      if (event.type !== "Results") continue;
      const texts = transcript.apply({
        type: "Results",
        is_final: event.isFinal,
        speech_final: event.speechFinal,
        channel: { alternatives: [{ transcript: event.transcript ?? "" }] },
      });
      for (const text of texts) {
        ingestSpeechDraft(refs, sink, text, CLOCK_BASE + now, "full", refs.utteranceGen.current);
      }
    } else if (step.kind === "take-start") {
      inFlightTakes += 1;
    } else if (step.kind === "take-done") {
      inFlightTakes -= 1;
      // The hook reports hearing for 80 ms after the take's STT returns.
      takeHearingUntil = Math.max(takeHearingUntil, now + 80);
      if (step.take.text) {
        ingestSpeechDraft(
          refs,
          sink,
          step.take.text,
          CLOCK_BASE + step.take.takenAtMs,
          "full",
          refs.utteranceGen.current,
        );
      }
    } else {
      if (fired) continue;
      const speaking = liveHearingAt(now) || inFlightTakes > 0 || now < takeHearingUntil;
      const result = stepAutoAnswer(auto, {
        now: CLOCK_BASE + now,
        enabled: true,
        draftId: shown ? "draft-1" : null,
        draftText: shown,
        speaking,
        transcribing: inFlightTakes > 0,
        analyzing: false,
        hold: null,
        priorQuestion: null,
      });
      auto = result.state;
      if (result.fire) {
        fired = { atMs: now, text: result.fire.question, confidence: result.fire.confidence };
      }
    }
  }

  return {
    liveCaption: transcript.text(),
    draft: shown,
    draftSettledAtMs: draftChangedAt,
    firstTextAtMs: firstTextAt,
    autoAnswer: fired,
  };
}

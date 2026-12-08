/**
 * Turns a raw case record into the transcripts the app would have produced and
 * scores each one against the reference. No network: a recorded run can be
 * re-evaluated after the app's assembly logic changes.
 */
import { liveFinalsText } from "./live";
import { scoreTranscript, type TranscriptScore } from "./metrics";
import type { CaseRecord } from "./runner";
import { simulateSession } from "./session-sim";

/**
 * answer      what Auto Answer sends (or, if it would not fire, the draft a
 *             Ctrl+Enter sends) with the live socket up — the end-to-end result
 * draft       the question draft after everything has settled
 * liveCaption live socket only, through the app's caption assembly
 * liveFinals  live socket only, Deepgram's finalised segments joined as sent
 * batch       silence takes only, joined in order
 * whole       the whole question as one batch clip (only when the VAD split it)
 * fallback    the draft when the live socket is down (batch takes only)
 */
export const PATHS = ["answer", "draft", "liveCaption", "liveFinals", "batch", "whole", "fallback"] as const;
export type PathName = (typeof PATHS)[number];

export const PATH_LABEL: Record<PathName, string> = {
  answer: "Answer text (end to end)",
  draft: "Final draft on screen",
  liveCaption: "Live captions (app assembly)",
  liveFinals: "Live finals (provider only)",
  batch: "Batch takes (provider + VAD)",
  whole: "Whole clip, one batch call",
  fallback: "Draft with live socket down",
};

export type Evaluated = {
  id: string;
  record: CaseRecord;
  outputs: Record<PathName, string | null>;
  scores: Partial<Record<PathName, TranscriptScore>>;
  timing: {
    /** First words on screen, measured from the start of speech. */
    firstTextMs: number | null;
    /** Draft stopped changing, measured from the end of speech. */
    draftSettledMs: number | null;
    /** Auto Answer fired, measured from the end of speech. */
    autoAnswerMs: number | null;
    autoAnswerConfidence: string | null;
    /** Mean batch round trip for this case's takes. */
    batchLatencyMs: number | null;
    /** Last live final, measured from the end of speech. */
    liveFinalMs: number | null;
    takes: number;
  };
};

export function evaluate(record: CaseRecord): Evaluated {
  const item = record.case;
  const takes = record.takes.map((take) => ({
    takenAtMs: take.takenAtMs,
    returnedAtMs: take.takenAtMs + take.latencyMs,
    text: take.text,
  }));
  const liveEvents = record.live && !record.live.error ? record.live.events : null;
  const withLive = simulateSession({
    live: liveEvents,
    takes,
    pullSpeech: record.pullSpeech,
    endMs: record.audio.endMs,
  });
  const withoutLive = simulateSession({
    live: null,
    takes,
    pullSpeech: record.pullSpeech,
    endMs: record.audio.endMs,
  });

  const outputs: Record<PathName, string | null> = {
    answer: withLive.autoAnswer?.text ?? withLive.draft,
    draft: withLive.draft,
    liveCaption: liveEvents ? withLive.liveCaption : null,
    liveFinals: liveEvents ? liveFinalsText(liveEvents) : null,
    batch: record.takes
      .map((take) => take.text.trim())
      .filter(Boolean)
      .join(" "),
    whole: record.whole ? record.whole.text : null,
    fallback: withoutLive.draft,
  };

  const scores: Partial<Record<PathName, TranscriptScore>> = {};
  for (const path of PATHS) {
    const hypothesis = outputs[path];
    if (hypothesis === null) continue;
    scores[path] = scoreTranscript({
      reference: item.reference,
      hypothesis,
      critical: item.critical,
      options: { dropFillers: item.dropFillers },
    });
  }

  const finals = (liveEvents ?? []).filter((event) => event.type === "Results" && event.isFinal && event.transcript);
  const closeAt = (liveEvents ?? []).find((event) => event.type === "CloseSent")?.atMs ?? Number.POSITIVE_INFINITY;
  const lastFinal = finals.filter((event) => event.atMs <= closeAt).at(-1);
  const latencies = record.takes.filter((take) => !take.error).map((take) => take.latencyMs);

  return {
    id: item.id,
    record,
    outputs,
    scores,
    timing: {
      firstTextMs: withLive.firstTextAtMs === null ? null : withLive.firstTextAtMs - record.audio.speechStartMs,
      draftSettledMs: withLive.draftSettledAtMs === null ? null : withLive.draftSettledAtMs - record.audio.speechEndMs,
      autoAnswerMs: withLive.autoAnswer ? withLive.autoAnswer.atMs - record.audio.speechEndMs : null,
      autoAnswerConfidence: withLive.autoAnswer?.confidence ?? null,
      batchLatencyMs: latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null,
      liveFinalMs: lastFinal ? lastFinal.atMs - record.audio.speechEndMs : null,
      takes: record.takes.length,
    },
  };
}

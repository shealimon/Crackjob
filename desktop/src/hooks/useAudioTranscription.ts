import { useEffect, useRef } from "react";
import { transcribeAudio } from "../lib/api";
import { startLiveCaption } from "../lib/liveCaption";
import {
  isCompleteSpokenQuestion,
  isIncompleteCodingPrompt,
  isIncompleteNumericComparator,
  isDanglingComparatorPhrase,
  isIncompleteBetweenRange,
  isTruncatedQuestion,
  isWhisperHallucination,
  normalizeUtterance,
} from "../lib/interviewSpeech";
import { discardAudioChunk, forceTakeAudioChunk, peekAudioChunk, peekProgressAudioChunk, takeAudioChunk } from "../lib/tauri";
import type { Prefs } from "../lib/types";
import { ingestSpeechDraft, type DraftRefs, type DraftSink, type RepeatGate } from "../lib/utteranceDraft";

const POLL_MS = 25;
const MIN_SPEECH_MS = 280;
/** Start a batch preview once this much speech is buffered. Live captions
 * usually paint first; this is the fallback when the live socket is down. */
const EARLY_PEEK_MIN_MS = 180;
/** Re-run peek STT when the utterance grows by this much. */
const PEEK_REFRESH_GROWTH_MS = 450;
/** Don't sit on one batch call longer than this — start a fresher short clip. */
const STALE_PEEK_MS = 1_000;
/** Included in the live-socket effect deps so a protocol fix restarts an open session. */
const LIVE_SOCKET_EPOCH = 3;
/** Reuse peek STT when take is only a bit longer (silence padding). */
const SPECULATIVE_DURATION_SLACK_MS = 1600;
/**
 * Rust keeps mid-speech previews to the last ~9s. A clip that long is only the
 * ending — never the transcript we answer from.
 */
const TAIL_PREVIEW_MS = 8_500;

type Options = {
  enabled: boolean;
  paused?: boolean;
  /** Increment to clear dedupe state (Start Over / clear session). */
  resetEpoch?: number;
  /** Increment to drop in-flight STT without forgetting the last answered question. */
  interruptEpoch?: number;
  /**
   * After Ctrl+Enter answers a voice draft — mark that text as answered so live
   * STT does not reopen the same question as a new draft.
   */
  answeredEpoch?: number;
  answeredText?: string | null;
  /**
   * Bump when user presses Ctrl+Enter before STT text is ready — force-take
   * buffered speech and start transcription immediately (skip silence wait).
   */
  flushEpoch?: number;
  /**
   * Mirrors the current accumulated STT sentence so Ctrl+Enter can answer
   * before the overlay finishes painting the question text.
   */
  liveTextRef?: { current: string };
  prefs: Prefs | null;
  onLiveQuestion: (question: string) => void;
  /** Fired whenever accumulated interviewer speech text changes (for early Ctrl+Enter). */
  onUtteranceReady?: (question: string) => void;
  onHearing?: (hearing: boolean) => void;
  /** Fired while STT is in-flight (peek/take/flush) so UI can show Processing… */
  onTranscribing?: (busy: boolean) => void;
  /**
   * A speech-to-text request failed (not an intentional abort). Report only —
   * the polling loop carries on exactly as before.
   */
  onTranscribeError?: () => void;
};

type Speculative = {
  id: number;
  durationMs: number;
  promise: Promise<string>;
  text: string;
  done: boolean;
  /** Abort the HTTP STT call when this peek is superseded or consumed. */
  controller: AbortController;
  /** Transcript covers only the end of a longer utterance. */
  tailOnly: boolean;
  startedAt: number;
  /** utteranceGen when this audio was sent — leftover peeks stay on the old one. */
  gen: number;
};

export function useAudioTranscription({
  enabled,
  paused = false,
  resetEpoch = 0,
  interruptEpoch = 0,
  answeredEpoch = 0,
  answeredText = null,
  flushEpoch = 0,
  liveTextRef,
  prefs,
  onLiveQuestion,
  onUtteranceReady,
  onHearing,
  onTranscribing,
  onTranscribeError,
}: Options) {
  const busyRef = useRef(false);
  const lastQuestionRef = useRef<string | null>(null);
  const lastQuestionTextRef = useRef<string | null>(null);
  /**
   * Bumped every time a question is answered. STT that started before that
   * bump is leftover audio of the answered question and must not reopen it.
   */
  const utteranceGenRef = useRef(0);
  /** True while the mic still hears the question that was just answered. */
  const hearingNowRef = useRef(false);
  /**
   * Same words after an answer are a new ask only once the previous utterance
   * has gone quiet and the interviewer has started speaking again.
   * "open" until the first answer, so the opening question is never held back.
   */
  const repeatGateRef = useRef<RepeatGate>("open");
  const sentenceRef = useRef("");
  const lastChunkAtRef = useRef(0);
  const speculativeRef = useRef<Speculative | null>(null);
  const specIdRef = useRef(0);
  const sessionGenRef = useRef(0);
  const pendingFlushRef = useRef(false);
  const lastFlushEpochRef = useRef(0);
  const runFlushRef = useRef<(() => Promise<void>) | null>(null);
  /** Second VAD clip arrived before the first STT finished — hold "and …" until the head lands. */
  const orphanTailRef = useRef("");
  /** Live draft was built from end-of-utterance previews. The next full-clip STT replaces it. */
  const draftFromTailRef = useRef(false);
  const ingestRef = useRef<
    ((text: string, speechAt?: number, mode?: "full" | "tail") => void) | null
  >(null);
  /** Live Deepgram socket is up — skip batch previews so they don't lag behind it. */
  const liveOpenRef = useRef(false);
  /** Last time the live socket produced words. A silence-take can skip a second STT. */
  const liveTextAtRef = useRef(0);

  const onLiveQuestionRef = useRef(onLiveQuestion);
  const onUtteranceReadyRef = useRef(onUtteranceReady);
  const onHearingRef = useRef(onHearing);
  const onTranscribingRef = useRef(onTranscribing);
  const onTranscribeErrorRef = useRef(onTranscribeError);
  onTranscribeErrorRef.current = onTranscribeError;
  const prefsRef = useRef(prefs);
  const liveTextRefInternal = useRef(liveTextRef);
  const noteRepeatHearing = (next: boolean) => {
    hearingNowRef.current = next;
    const gate = repeatGateRef.current;
    if (gate === "wait-quiet" && !next) repeatGateRef.current = "wait-speech";
    else if (gate === "wait-speech" && next) repeatGateRef.current = "open";
  };

  onLiveQuestionRef.current = onLiveQuestion;
  onUtteranceReadyRef.current = onUtteranceReady;
  onHearingRef.current = onHearing;
  onTranscribingRef.current = onTranscribing;
  prefsRef.current = prefs;
  liveTextRefInternal.current = liveTextRef;

  useEffect(() => {
    // Start Over / new interview — forget answered-question dedupe.
    lastQuestionRef.current = null;
    lastQuestionTextRef.current = null;
    sentenceRef.current = "";
    lastChunkAtRef.current = 0;
    speculativeRef.current?.controller.abort();
    speculativeRef.current = null;
    orphanTailRef.current = "";
    draftFromTailRef.current = false;
  }, [resetEpoch]);

  useEffect(() => {
    if (interruptEpoch === 0) return;
    // Drop the current utterance only — poll loop restarts via interruptEpoch dep below.
    sentenceRef.current = "";
    lastChunkAtRef.current = 0;
    speculativeRef.current?.controller.abort();
    speculativeRef.current = null;
    orphanTailRef.current = "";
    draftFromTailRef.current = false;
    void discardAudioChunk(0).catch(() => undefined);
  }, [interruptEpoch]);

  useEffect(() => {
    if (answeredEpoch === 0) return;
    const trimmed = answeredText?.trim();
    if (!trimmed) return;
    utteranceGenRef.current += 1;
    // Trailing VAD of this question must not count as the interviewer asking it again.
    repeatGateRef.current = hearingNowRef.current ? "wait-quiet" : "wait-speech";
    lastQuestionRef.current = normalizeUtterance(trimmed);
    lastQuestionTextRef.current = trimmed;
    sentenceRef.current = "";
    lastChunkAtRef.current = 0;
    speculativeRef.current?.controller.abort();
    speculativeRef.current = null;
    orphanTailRef.current = "";
    draftFromTailRef.current = false;
    if (liveTextRefInternal.current) liveTextRefInternal.current.current = "";
    // Clear buffered speech from the answered ask so the next question starts clean.
    void discardAudioChunk(0).catch(() => undefined);
  }, [answeredEpoch, answeredText]);

  useEffect(() => {
    if (flushEpoch === 0 || flushEpoch === lastFlushEpochRef.current) return;
    lastFlushEpochRef.current = flushEpoch;
    pendingFlushRef.current = true;
    // Run immediately — don't wait up to POLL_MS for the next interval tick.
    void runFlushRef.current?.();
  }, [flushEpoch]);

  useEffect(() => {
    if (!enabled || paused || !prefs) {
      sessionGenRef.current += 1;
      speculativeRef.current?.controller.abort();
      speculativeRef.current = null;
      runFlushRef.current = null;
      busyRef.current = false;
      onHearingRef.current?.(false);
      onTranscribingRef.current?.(false);
      return;
    }

    const myGen = ++sessionGenRef.current;
    const stillActive = () => myGen === sessionGenRef.current;
    let transcribing = false;
    const reportTranscribing = (busy: boolean) => {
      if (transcribing === busy) return;
      transcribing = busy;
      onTranscribingRef.current?.(busy);
    };

    const draftRefs: DraftRefs = {
      sentence: sentenceRef,
      lastChunkAt: lastChunkAtRef,
      orphanTail: orphanTailRef,
      draftFromTail: draftFromTailRef,
      lastQuestion: lastQuestionRef,
      lastQuestionText: lastQuestionTextRef,
      utteranceGen: utteranceGenRef,
      repeatGate: repeatGateRef,
    };
    const draftSink: DraftSink = {
      onUtterance: (text) => {
        if (liveTextRefInternal.current) liveTextRefInternal.current.current = text;
        onUtteranceReadyRef.current?.(text);
      },
      onLiveQuestion: (text) => onLiveQuestionRef.current(text),
    };

    /**
     * Merge every usable STT fragment into the live question draft.
     * Peek + take both go through here so the Q section always shows what audio said so far.
     * The merge rules live in lib/utteranceDraft.ts.
     */
    const ingestSpeech = (
      text: string,
      speechAt = Date.now(),
      mode: "full" | "tail" = "full",
      // Generation captured when this audio was sent to STT. Defaults to "now"
      // for the live socket, which has no separate request.
      originGen = utteranceGenRef.current,
    ) => {
      if (!stillActive()) return;
      ingestSpeechDraft(draftRefs, draftSink, text, speechAt, mode, originGen);
    };
    ingestRef.current = ingestSpeech;

    let hearing = false;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    const reportHearing = (next: boolean) => {
      if (next) {
        if (idleTimer) {
          clearTimeout(idleTimer);
          idleTimer = null;
        }
        noteRepeatHearing(true);
        if (hearing) return;
        hearing = true;
        onHearingRef.current?.(true);
        return;
      }
      if (!hearing || idleTimer) return;
      idleTimer = setTimeout(() => {
        idleTimer = null;
        hearing = false;
        noteRepeatHearing(false);
        onHearingRef.current?.(false);
      }, 80);
    };

    const transcribeText = async (
      audioBase64: string,
      onPartial?: (text: string) => void,
      previewTail = false,
      signal?: AbortSignal,
    ) => {
      const currentPrefs = prefsRef.current;
      if (!currentPrefs) return "";
      const t0 = performance.now();
      const { text } = await transcribeAudio(
        currentPrefs,
        audioBase64,
        undefined,
        onPartial,
        {
          ...(previewTail ? { previewTail: true } : {}),
          signal,
          kind: previewTail ? "peek" : "take",
        },
      );
      if (import.meta.env.DEV) {
        console.debug(`[audio] STT ${Math.round(performance.now() - t0)}ms →`, text.slice(0, 80));
      }
      return text.trim();
    };

    const acceptPeekText = (id: number, text: string, tailOnly: boolean, originGen: number) => {
      const spec = speculativeRef.current;
      if (spec?.id === id) {
        spec.done = true;
        spec.text = text;
      }
      if (!stillActive()) return;
      if (!text || isWhisperHallucination(text)) return;
      // A newer peek owns the slot. Still keep a from-the-start read — it has
      // the beginning of the question. Drop a superseded ending-only read.
      if (spec?.id !== id && tailOnly) return;
      ingestSpeech(text, Date.now(), tailOnly ? "tail" : "full", originGen);
    };

    const startSpeculative = (audioBase64: string, durationMs: number, tailOnly: boolean) => {
      // Ending-only previews are redundant once a longer one starts. A peek that
      // still includes the start of the question is left to finish.
      if (speculativeRef.current?.tailOnly) speculativeRef.current.controller.abort();
      const originGen = utteranceGenRef.current;
      const id = ++specIdRef.current;
      const controller = new AbortController();
      const slot: Speculative = {
        id,
        durationMs,
        text: "",
        done: false,
        promise: Promise.resolve(""),
        controller,
        tailOnly,
        startedAt: Date.now(),
        gen: originGen,
      };
      reportTranscribing(true);
      slot.promise = transcribeText(
        audioBase64,
        (partial) => {
        const spec = speculativeRef.current;
        if (!spec || spec.id !== id || !stillActive()) return;
        spec.text = partial;
        if (!partial || isWhisperHallucination(partial)) return;
        // Stream partials to the Q section ASAP (don't wait for final STT).
        ingestSpeech(partial, Date.now(), tailOnly ? "tail" : "full", originGen);
      },
        // Server trims previewTail clips to the last few seconds. Only do that
        // for a real ending-preview. A silence peek is the whole question.
        tailOnly,
        controller.signal,
      )
        .then((text) => {
          acceptPeekText(id, text, tailOnly, originGen);
          return text;
        })
        .catch((err) => {
          if (controller.signal.aborted) return "";
          if (import.meta.env.DEV) console.warn("[audio] peek transcribe failed:", err);
          onTranscribeErrorRef.current?.();
          if (speculativeRef.current?.id === id) speculativeRef.current = null;
          return "";
        })
        .finally(() => {
          // Clear only if this peek still owns the slot and take/flush isn't busy.
          if (busyRef.current) return;
          if (speculativeRef.current?.id === id) {
            reportTranscribing(false);
          } else if (!speculativeRef.current) {
            reportTranscribing(false);
          }
        });
      speculativeRef.current = slot;
    };

    const resolveTranscript = async (
      chunk: { audioBase64: string; durationMs: number },
      spec: Speculative | null,
      onFreshPartial?: (text: string) => void,
    ) => {
      // The peek only heard the end of this clip. Answer from a fresh read of
      // the whole take — a complete-looking last sentence is still the wrong ask.
      if (spec?.tailOnly) {
        spec.controller.abort();
        return transcribeText(chunk.audioBase64, onFreshPartial, false);
      }

      if (!spec) {
        // Stream the final take too — first partial paints the Q section
        // ~1s earlier than waiting for the non-streaming final result.
        return transcribeText(chunk.audioBase64, onFreshPartial);
      }

      const partial = spec.text?.trim() || "";
      const longerBy = chunk.durationMs - spec.durationMs;
      const peekLooksCut =
        Boolean(partial) &&
        (isTruncatedQuestion(partial) || isIncompleteCodingPrompt(partial));

      // Complete peek only when take did not grow — otherwise full clip may include the rest of the ask.
      if (
        partial &&
        !peekLooksCut &&
        isCompleteSpokenQuestion(partial) &&
        longerBy <= SPECULATIVE_DURATION_SLACK_MS
      ) {
        return partial;
      }

      const peekText = partial || (spec.done ? spec.text : "");
      const trimmed = peekText.trim();

      // In-flight peek on a barely-grown clip: awaiting its single result is
      // faster than abort + fresh full transcribe (aborted calls keep
      // competing server-side and slowed the real take to ~6s).
      if (!spec.done && longerBy <= SPECULATIVE_DURATION_SLACK_MS) {
        const awaited = (await spec.promise).trim();
        if (
          awaited &&
          !(isTruncatedQuestion(awaited) || isIncompleteCodingPrompt(awaited))
        ) {
          return awaited;
        }
      }
      // Clip grew well past the peek (or peek failed) — stop wasting its call.
      spec.controller.abort();
      const cut =
        Boolean(trimmed) &&
        (isTruncatedQuestion(trimmed) || isIncompleteCodingPrompt(trimmed));

      if (
        trimmed &&
        !cut &&
        isCompleteSpokenQuestion(trimmed) &&
        longerBy <= SPECULATIVE_DURATION_SLACK_MS
      ) {
        return trimmed;
      }

      if (trimmed && longerBy <= SPECULATIVE_DURATION_SLACK_MS && !cut) {
        return trimmed;
      }

      if (longerBy > SPECULATIVE_DURATION_SLACK_MS || !trimmed) {
        if (import.meta.env.DEV) {
          console.debug(`[audio] peek stale (+${longerBy}ms) — fresh STT only`);
        }
        return transcribeText(chunk.audioBase64, onFreshPartial);
      }

      return trimmed || transcribeText(chunk.audioBase64, onFreshPartial);
    };

    const peekReusable = (peekText: string, spec: Speculative, chunkMs: number) => {
      if (spec.tailOnly) return false;
      if (!peekText.trim()) return false;
      if (isTruncatedQuestion(peekText) || isIncompleteCodingPrompt(peekText)) return false;
      if (!isCompleteSpokenQuestion(peekText)) return false;
      return chunkMs - spec.durationMs <= SPECULATIVE_DURATION_SLACK_MS;
    };

    const runFlush = async () => {
      if (!stillActive() || !pendingFlushRef.current) return;
      // Question is already on screen from the live socket. Answer that text
      // now — don't wait for a silence-take STT that is still in flight.
      const liveReady = liveOpenRef.current && sentenceRef.current.trim().length >= 8;
      if (busyRef.current && !liveReady) return;
      pendingFlushRef.current = false;
      if (liveReady) {
        ingestSpeech(sentenceRef.current.trim(), Date.now(), "full");
        return;
      }
      busyRef.current = true;
      reportTranscribing(true);
      const speechAt = Date.now();
      const originGen = utteranceGenRef.current;
      try {
        const spec = speculativeRef.current;
        const peekDraft = spec?.text?.trim() || "";
        const peekGen = spec?.gen ?? originGen;
        // Ctrl+Enter: take buffered speech now (no silence wait), then STT.
        // Prefer peek only when take barely grew — never discard a longer clip.
        const chunk = await forceTakeAudioChunk(MIN_SPEECH_MS);
        if (!stillActive()) return;

        if (chunk?.audioBase64) {
          reportHearing(true);
          const specForResolve = speculativeRef.current;
          speculativeRef.current = null;
          specForResolve?.controller.abort();
          if (specForResolve && peekDraft && peekReusable(peekDraft, specForResolve, chunk.durationMs)) {
            ingestSpeech(peekDraft, speechAt, specForResolve.tailOnly ? "tail" : "full", peekGen);
            return;
          }
          const text = await resolveTranscript(chunk, specForResolve ?? spec, (partial) =>
            ingestSpeech(partial, speechAt, "full", originGen),
          );
          if (!stillActive() || !text) return;
          ingestSpeech(text, speechAt, "full", originGen);
          return;
        }

        // Buffer still below min — reuse peek so Ctrl+Enter isn't a no-op.
        const fallbackMode = spec?.tailOnly ? "tail" : "full";
        if (peekDraft) {
          speculativeRef.current = null;
          ingestSpeech(peekDraft, speechAt, fallbackMode, peekGen);
          return;
        }
        if (spec?.done && spec.text.trim()) {
          speculativeRef.current = null;
          ingestSpeech(spec.text, speechAt, fallbackMode, peekGen);
          return;
        }
        if (spec && !spec.done) {
          const peekText = await spec.promise;
          if (!stillActive()) return;
          speculativeRef.current = null;
          if (peekText.trim()) ingestSpeech(peekText, speechAt, spec.tailOnly ? "tail" : "full", peekGen);
        }
      } catch (err) {
        if (import.meta.env.DEV) console.warn("[audio] flush transcribe failed:", err);
        onTranscribeErrorRef.current?.();
      } finally {
        busyRef.current = false;
        reportTranscribing(false);
        reportHearing(false);
      }
    };
    runFlushRef.current = () => runFlush();

    const tickInner = async () => {
      const currentPrefs = prefsRef.current;
      if (!stillActive() || busyRef.current || !currentPrefs) return;

      // Ctrl+Enter before text: skip silence wait, STT whatever speech is buffered.
      if (pendingFlushRef.current) {
        await runFlush();
        return;
      }

      const originGen = utteranceGenRef.current;
      const chunk = await takeAudioChunk(MIN_SPEECH_MS);
      if (!stillActive()) return;
      if (chunk?.audioBase64) {
        reportHearing(true);
        busyRef.current = true;
        reportTranscribing(true);
        // Stamp before STT — continue-window must survive a slow transcript on long clips.
        const speechAt = Date.now();
        try {
          const spec = speculativeRef.current;
          if (spec?.text?.trim()) {
            ingestSpeech(spec.text, speechAt, spec.tailOnly ? "tail" : "full", spec.gen);
          }
          speculativeRef.current = null;
          const text = await resolveTranscript(chunk, spec, (partial) =>
            ingestSpeech(partial, speechAt, "full", originGen),
          );
          if (!stillActive() || !text) return;
          ingestSpeech(text, speechAt, "full", originGen);
        } catch (err) {
          if (import.meta.env.DEV) console.warn("[audio] transcription tick failed:", err);
          onTranscribeErrorRef.current?.();
        } finally {
          busyRef.current = false;
          reportTranscribing(false);
          reportHearing(false);
          // Early Ctrl+Enter may have armed flush while we were busy — run it now.
          if (pendingFlushRef.current) void runFlush();
        }
        return;
      }

      if (liveOpenRef.current) {
        const liveSpec = speculativeRef.current;
        if (liveSpec && !liveSpec.done) {
          liveSpec.controller.abort();
          speculativeRef.current = null;
        }
        if (!busyRef.current) reportTranscribing(false);
        return;
      }

      let spec = speculativeRef.current;
      // In-flight peek — don't stack another STT unless this one is already late.
      if (spec && !spec.done) {
        if (Date.now() - spec.startedAt < STALE_PEEK_MS) {
          reportTranscribing(true);
          reportHearing(true);
          return;
        }
        spec.controller.abort();
        speculativeRef.current = null;
        spec = null;
      }

      // Prefer near-end silence peek; else mid-speech progress peek for early Q text.
      // This runs every POLL_MS, so only ask Rust to copy + encode + ship the audio
      // when it would actually start a new STT (speech grew enough past the last
      // peek). Otherwise it answers "speech present, nothing new" with an empty
      // payload — the old code shipped 100–300KB of base64 audio per tick and
      // threw it away, which kept the main window's JS thread (stream parsing,
      // overlay emits) busy while the answer was streaming.
      const draftText = speculativeRef.current?.text?.trim() || sentenceRef.current.trim();
      const numericStillGrowing = Boolean(
        draftText &&
          (isIncompleteNumericComparator(draftText) ||
            isDanglingComparatorPhrase(draftText) ||
            isIncompleteBetweenRange(draftText)),
      );
      const peekGrowthMs = numericStillGrowing ? 120 : PEEK_REFRESH_GROWTH_MS;
      const minDuration = spec ? spec.durationMs + peekGrowthMs : undefined;
      const silencePeek = await peekAudioChunk(MIN_SPEECH_MS, minDuration);
      // Empty silence stubs ("speech grew but not enough for refresh") must not
      // block progress peek — mid-speech STT would stall until a long pause.
      const progressPeek = silencePeek?.audioBase64
        ? null
        : await peekProgressAudioChunk(EARLY_PEEK_MIN_MS, minDuration);
      const peek = silencePeek?.audioBase64 ? silencePeek : progressPeek ?? silencePeek;
      if (!stillActive()) return;
      if (!peek) {
        if (spec?.done && spec.text) {
          ingestSpeech(spec.text, Date.now(), spec.tailOnly ? "tail" : "full", spec.gen);
          if (!busyRef.current) reportTranscribing(false);
          reportHearing(false);
          return;
        }
        if (!busyRef.current) reportTranscribing(false);
        reportHearing(false);
        return;
      }

      reportHearing(true);
      // Refresh speculative when speech grew — old peek used to freeze Q text until silence.
      const shouldRefreshPeek =
        !spec ||
        peek.durationMs > spec.durationMs + peekGrowthMs ||
        (numericStillGrowing && spec.done && peek.durationMs > spec.durationMs + 40);
      if (peek.audioBase64 && shouldRefreshPeek) {
        const fromProgress = !silencePeek?.audioBase64;
        const tailOnly =
          Boolean(peek.tail) || (fromProgress && peek.durationMs >= TAIL_PREVIEW_MS);
        startSpeculative(peek.audioBase64, peek.durationMs, tailOnly);
      } else if (!busyRef.current && spec?.done) {
        reportTranscribing(false);
      }
    };

    // Single-flight: overlapping async ticks used to both pass the
    // "no in-flight peek" check during their IPC awaits and each start a
    // speculative STT — the extras were aborted (server logs them as
    // "(empty)") and competed with the real call and the solve stream.
    let tickActive = false;
    const tick = async () => {
      if (tickActive) return;
      tickActive = true;
      try {
        await tickInner();
      } finally {
        tickActive = false;
      }
    };

    void tick();
    const interval = setInterval(() => void tick(), POLL_MS);
    return () => {
      sessionGenRef.current += 1;
      clearInterval(interval);
      if (idleTimer) clearTimeout(idleTimer);
      busyRef.current = false;
      sentenceRef.current = "";
      lastChunkAtRef.current = 0;
      speculativeRef.current?.controller.abort();
      speculativeRef.current = null;
      orphanTailRef.current = "";
      draftFromTailRef.current = false;
      ingestRef.current = null;
      runFlushRef.current = null;
      if (hearing) onHearingRef.current?.(false);
      onTranscribingRef.current?.(false);
    };
    // interruptEpoch / resetEpoch must restart the poll — bumping sessionGen alone
    // used to leave stillActive() false forever after Ctrl+Enter screenshot solve.
  }, [
    enabled,
    paused,
    prefs?.apiUrl,
    prefs?.token,
    prefs?.meetingAudioLanguage,
    interruptEpoch,
    resetEpoch,
  ]);

  useEffect(() => {
    if (!enabled || paused || !prefs?.token) {
      liveOpenRef.current = false;
      return;
    }
    // Bearer grant socket — words stream in while the interviewer is still talking.
    return startLiveCaption({
      getPrefs: () => prefsRef.current,
      onText: (text) => {
        liveTextAtRef.current = Date.now();
        ingestRef.current?.(text, Date.now(), "full");
      },
      onHearing: (hearing) => {
        noteRepeatHearing(hearing);
        onHearingRef.current?.(hearing);
      },
      onOpen: () => {
        liveOpenRef.current = true;
      },
      onClose: () => {
        liveOpenRef.current = false;
      },
    });
  }, [
    enabled,
    paused,
    prefs?.token,
    prefs?.apiUrl,
    prefs?.meetingAudioLanguage,
    interruptEpoch,
    resetEpoch,
    answeredEpoch,
    LIVE_SOCKET_EPOCH,
  ]);
}

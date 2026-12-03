import { useEffect, useRef } from "react";
import { transcribeAudio } from "../lib/api";
import {
  isFollowUpQuestion,
  isBareInterviewerAck,
  isConstraintAnswerTail,
  isInterviewerProceedReply,
  looksLikeInterviewerConstraintSpeech,
  isNoiseTranscription,
  isQuestionExtension,
  isSameSpokenQuestion,
  isCompleteSpokenQuestion,
  isIncompleteCodingPrompt,
  isSplitQuestionTail,
  isTruncatedQuestion,
  isUtteranceContinuation,
  isWhisperHallucination,
  mergeUtterance,
  normalizeUtterance,
  stitchTailPreview,
} from "../lib/interviewSpeech";
import { discardAudioChunk, forceTakeAudioChunk, peekAudioChunk, peekProgressAudioChunk, takeAudioChunk } from "../lib/tauri";
import type { Prefs } from "../lib/types";

const POLL_MS = 25;
const MIN_SPEECH_MS = 280;
/** Start STT while interviewer is still talking (no silence wait). */
const EARLY_PEEK_MIN_MS = 300;
/** Re-run peek STT when buffered speech grows by this much. Each peek is a
 * full re-transcribe, and only one peek is ever in flight (the tick skips while
 * one is pending), so a smaller step just means fresher text. It used to be
 * 1000ms because overlapping calls shared one Deepgram socket and slowed each
 * other down; the server now keeps a pool of warm sockets. */
const PEEK_REFRESH_GROWTH_MS = 700;
/**
 * STT of a long clip often takes 2–10s while the next fragment is already buffered.
 * Measuring from speech-take time (not STT return) + a wide window keeps merges alive.
 */
const CONTINUE_WINDOW_MS = 14_000;
/** Reuse peek STT when take is only a bit longer (silence padding). */
const SPECULATIVE_DURATION_SLACK_MS = 1600;
/**
 * Rust keeps mid-speech previews to the last ~9s. A clip that long is only the
 * ending — never the transcript we answer from.
 */
const TAIL_PREVIEW_MS = 8_500;

/** Soft gate for live Q preview — show almost anything that isn't filler/hallucination. */
function canShowAsLiveQuestion(text: string) {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length < 2) return false;
  if (isWhisperHallucination(trimmed)) return false;
  // Exact one-word filler ("okay", "hmm") — skip. Partials like "What does" still show.
  if (/^(you|thank you|thanks|hmm+|uh+|um+|bye|hi|hey|hup)[\s.!?,]*$/i.test(trimmed)) {
    return false;
  }
  if (isInterviewerProceedReply(trimmed)) return true;
  return true;
}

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
}: Options) {
  const busyRef = useRef(false);
  const lastQuestionRef = useRef<string | null>(null);
  const lastQuestionTextRef = useRef<string | null>(null);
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

  const onLiveQuestionRef = useRef(onLiveQuestion);
  const onUtteranceReadyRef = useRef(onUtteranceReady);
  const onHearingRef = useRef(onHearing);
  const onTranscribingRef = useRef(onTranscribing);
  const prefsRef = useRef(prefs);
  const liveTextRefInternal = useRef(liveTextRef);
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

    const publishUtterance = (question: string) => {
      const trimmed = question.trim();
      if (!trimmed) return;
      if (liveTextRefInternal.current) liveTextRefInternal.current.current = trimmed;
      onUtteranceReadyRef.current?.(trimmed);
      if (!canShowAsLiveQuestion(trimmed)) return;
      if (normalizeUtterance(trimmed) === lastQuestionRef.current) return;
      onLiveQuestionRef.current(trimmed);
    };

    /**
     * Merge every usable STT fragment into the live question draft.
     * Peek + take both go through here so the Q section always shows what audio said so far.
     */
    const ingestSpeech = (
      text: string,
      speechAt = Date.now(),
      mode: "full" | "tail" = "full",
    ) => {
      if (!stillActive()) return;
      let trimmed = text.trim();
      if (!trimmed || isWhisperHallucination(trimmed)) return;

      // End-of-utterance preview. Keep the words already heard; do not replace
      // the question with only its last few seconds, and do not paste a
      // non-overlapping window on the end (that duplicates the ask).
      if (mode === "tail") {
        const prev = sentenceRef.current;
        const stitched = prev ? stitchTailPreview(prev, trimmed) : trimmed;
        draftFromTailRef.current = true;
        lastChunkAtRef.current = speechAt;
        if (!stitched) {
          if (prev) publishUtterance(prev);
          return;
        }
        sentenceRef.current = stitched;
        publishUtterance(stitched);
        return;
      }

      const prevSentence = sentenceRef.current;

      // Tail clip finished STT first — never paint "and regular synchronous…" alone.
      if (isSplitQuestionTail(trimmed) && !prevSentence) {
        orphanTailRef.current = trimmed;
        lastChunkAtRef.current = speechAt;
        return;
      }

      // STT/VAD split: "Yes," then "N is up to 100000…" — hold tail until head lands.
      if (
        isConstraintAnswerTail(trimmed) &&
        !prevSentence &&
        !lastQuestionTextRef.current
      ) {
        orphanTailRef.current = trimmed;
        lastChunkAtRef.current = speechAt;
        return;
      }

      if (orphanTailRef.current && !isSplitQuestionTail(trimmed)) {
        trimmed = mergeUtterance(trimmed, orphanTailRef.current);
        orphanTailRef.current = "";
      }

      // Clip 1 was bare "yes" — stitch constraint tail from clip 2.
      if (prevSentence && isBareInterviewerAck(prevSentence) && (isConstraintAnswerTail(trimmed) || looksLikeInterviewerConstraintSpeech(trimmed))) {
        trimmed = mergeUtterance(prevSentence, trimmed);
      }

      // Soft gate for first paint — allow 2+ word partials onto the Q section ASAP.
      // Old 3-word noise filter hid early streaming STT tokens for seconds.
      const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
      const proceedOrFollowUp =
        isInterviewerProceedReply(trimmed) ||
        (Boolean(lastQuestionTextRef.current) &&
          isFollowUpQuestion(trimmed, lastQuestionTextRef.current));
      if (
        !sentenceRef.current &&
        !trimmed.includes("?") &&
        wordCount < 2 &&
        !proceedOrFollowUp &&
        (isNoiseTranscription(trimmed) || trimmed.length < 8)
      ) {
        return;
      }

      const recent = speechAt - lastChunkAtRef.current < CONTINUE_WINDOW_MS;
      const lastAnswered = lastQuestionTextRef.current || "";
      const extendsLastAnswer =
        Boolean(lastAnswered) && isQuestionExtension(lastAnswered, trimmed);
      const followUpToLast =
        Boolean(lastAnswered) && isFollowUpQuestion(trimmed, lastAnswered);
      // Exact / near-exact text we already answered — ignore unless it's a longer
      // extension or an explicit follow-up. Stops leftover PCM from reopening Q1.
      // Use strict same-ask matching (not bag-of-words) so a new question is never dropped.
      if (
        lastAnswered &&
        !extendsLastAnswer &&
        !followUpToLast &&
        (normalizeUtterance(trimmed) === lastQuestionRef.current ||
          isSameSpokenQuestion(trimmed, lastAnswered))
      ) {
        return;
      }

      // Tail previews can be longer than the real question (two windows pasted
      // together) or only the ending. The full-clip read replaces that draft
      // so the answer follows the whole utterance.
      if (draftFromTailRef.current) {
        draftFromTailRef.current = false;
        sentenceRef.current = trimmed;
        lastChunkAtRef.current = speechAt;
        publishUtterance(trimmed);
        return;
      }

      // Same as current draft — refresh + notify (early Ctrl+Enter may be waiting).
      if (prevSentence && normalizeUtterance(trimmed) === normalizeUtterance(prevSentence)) {
        lastChunkAtRef.current = speechAt;
        publishUtterance(prevSentence);
        return;
      }

      // Prefer the longer form when a later STT extends the same ask
      // ("What are args?" → "What are args and kwargs?").
      if (
        prevSentence &&
        recent &&
        isQuestionExtension(prevSentence, trimmed)
      ) {
        sentenceRef.current = trimmed;
        lastChunkAtRef.current = speechAt;
        publishUtterance(sentenceRef.current);
        return;
      }

      const shouldMerge =
        Boolean(prevSentence) &&
        recent &&
        (isUtteranceContinuation(prevSentence, trimmed) ||
          isQuestionExtension(prevSentence, trimmed) ||
          // Prefer growing the same ask over replacing with a shorter peek fragment.
          normalizeUtterance(trimmed).startsWith(
            normalizeUtterance(prevSentence).replace(/[?.!,;:]+$/g, "").slice(0, 24),
          ));

      // Don't shrink the live draft with a shorter peek of the same question.
      if (
        prevSentence &&
        recent &&
        trimmed.length + 8 < prevSentence.length &&
        normalizeUtterance(prevSentence).includes(normalizeUtterance(trimmed).slice(0, 20))
      ) {
        publishUtterance(prevSentence);
        return;
      }

      // After an answered question, a clearly new ask must replace — not merge into Q1.
      const startsFreshAfterAnswer =
        Boolean(lastAnswered) &&
        !prevSentence &&
        !extendsLastAnswer &&
        !followUpToLast &&
        !isSplitQuestionTail(trimmed);

      sentenceRef.current =
        shouldMerge && !startsFreshAfterAnswer
          ? mergeUtterance(prevSentence, trimmed)
          : trimmed;
      if (orphanTailRef.current && isUtteranceContinuation(sentenceRef.current, orphanTailRef.current)) {
        sentenceRef.current = mergeUtterance(sentenceRef.current, orphanTailRef.current);
        orphanTailRef.current = "";
      }
      lastChunkAtRef.current = speechAt;

      publishUtterance(sentenceRef.current);
    };

    let hearing = false;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    const reportHearing = (next: boolean) => {
      if (next) {
        if (idleTimer) {
          clearTimeout(idleTimer);
          idleTimer = null;
        }
        if (hearing) return;
        hearing = true;
        onHearingRef.current?.(true);
        return;
      }
      if (!hearing || idleTimer) return;
      idleTimer = setTimeout(() => {
        idleTimer = null;
        hearing = false;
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

    const acceptPeekText = (id: number, text: string, tailOnly: boolean) => {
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
      ingestSpeech(text, Date.now(), tailOnly ? "tail" : "full");
    };

    const startSpeculative = (audioBase64: string, durationMs: number, tailOnly: boolean) => {
      // Ending-only previews are redundant once a longer one starts. A peek that
      // still includes the start of the question is left to finish.
      if (speculativeRef.current?.tailOnly) speculativeRef.current.controller.abort();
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
        ingestSpeech(partial, Date.now(), tailOnly ? "tail" : "full");
      },
        // Server trims previewTail clips to the last few seconds. Only do that
        // for a real ending-preview. A silence peek is the whole question.
        tailOnly,
        controller.signal,
      )
        .then((text) => {
          acceptPeekText(id, text, tailOnly);
          return text;
        })
        .catch((err) => {
          if (controller.signal.aborted) return "";
          if (import.meta.env.DEV) console.warn("[audio] peek transcribe failed:", err);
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
      if (!stillActive() || !pendingFlushRef.current || busyRef.current) return;
      pendingFlushRef.current = false;
      busyRef.current = true;
      reportTranscribing(true);
      const speechAt = Date.now();
      try {
        const spec = speculativeRef.current;
        const peekDraft = spec?.text?.trim() || "";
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
            ingestSpeech(peekDraft, speechAt);
            return;
          }
          const text = await resolveTranscript(chunk, specForResolve ?? spec, (partial) =>
            ingestSpeech(partial, speechAt),
          );
          if (!stillActive() || !text) return;
          ingestSpeech(text, speechAt);
          return;
        }

        // Buffer still below min — reuse peek so Ctrl+Enter isn't a no-op.
        const fallbackMode = spec?.tailOnly ? "tail" : "full";
        if (peekDraft) {
          speculativeRef.current = null;
          ingestSpeech(peekDraft, speechAt, fallbackMode);
          return;
        }
        if (spec?.done && spec.text.trim()) {
          speculativeRef.current = null;
          ingestSpeech(spec.text, speechAt, fallbackMode);
          return;
        }
        if (spec && !spec.done) {
          const peekText = await spec.promise;
          if (!stillActive()) return;
          speculativeRef.current = null;
          if (peekText.trim()) ingestSpeech(peekText, speechAt, spec.tailOnly ? "tail" : "full");
        }
      } catch (err) {
        if (import.meta.env.DEV) console.warn("[audio] flush transcribe failed:", err);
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
            ingestSpeech(spec.text, speechAt, spec.tailOnly ? "tail" : "full");
          }
          speculativeRef.current = null;
          const text = await resolveTranscript(chunk, spec, (partial) =>
            ingestSpeech(partial, speechAt),
          );
          if (!stillActive() || !text) return;
          ingestSpeech(text, speechAt);
        } catch (err) {
          if (import.meta.env.DEV) console.warn("[audio] transcription tick failed:", err);
        } finally {
          busyRef.current = false;
          reportTranscribing(false);
          reportHearing(false);
          // Early Ctrl+Enter may have armed flush while we were busy — run it now.
          if (pendingFlushRef.current) void runFlush();
        }
        return;
      }

      const spec = speculativeRef.current;
      // In-flight peek — don't stack another STT; take/flush will reuse it.
      if (spec && !spec.done) {
        reportTranscribing(true);
        reportHearing(true);
        return;
      }

      // Prefer near-end silence peek; else mid-speech progress peek for early Q text.
      // This runs every POLL_MS, so only ask Rust to copy + encode + ship the audio
      // when it would actually start a new STT (speech grew enough past the last
      // peek). Otherwise it answers "speech present, nothing new" with an empty
      // payload — the old code shipped 100–300KB of base64 audio per tick and
      // threw it away, which kept the main window's JS thread (stream parsing,
      // overlay emits) busy while the answer was streaming.
      const minDuration = spec ? spec.durationMs + PEEK_REFRESH_GROWTH_MS : undefined;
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
          ingestSpeech(spec.text, Date.now(), spec.tailOnly ? "tail" : "full");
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
      if (peek.audioBase64 && (!spec || peek.durationMs > spec.durationMs + PEEK_REFRESH_GROWTH_MS)) {
        const fromProgress = !silencePeek?.audioBase64;
        const tailOnly = fromProgress && peek.durationMs >= TAIL_PREVIEW_MS;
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
}

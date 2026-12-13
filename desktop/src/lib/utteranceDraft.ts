/**
 * The live question draft: how speech-to-text fragments (live captions, batch
 * previews, the silence take) are merged into the one line that Ctrl+Enter and
 * Auto Answer send.
 *
 * Pure logic (no React, no Tauri, no clock). `useAudioTranscription` owns the
 * refs and passes them in, so the same code can be replayed from recorded
 * speech-to-text output in tests and in the accuracy benchmark.
 */
import {
  cleanSttDraft,
  isBareInterviewerAck,
  isConstraintAnswerTail,
  isFollowUpQuestion,
  isInterviewerProceedReply,
  isNoiseTranscription,
  isQuestionExtension,
  isSameSpokenQuestion,
  isSplitQuestionTail,
  isUtteranceContinuation,
  isWhisperHallucination,
  looksLikeInterviewerConstraintSpeech,
  mergeUtterance,
  normalizeUtterance,
  reconcileSttFragments,
  stitchTailPreview,
} from "./interviewSpeech";

/**
 * STT of a long clip often takes 2–10s while the next fragment is already buffered.
 * Measuring from speech-take time (not STT return) + a wide window keeps merges alive.
 */
export const CONTINUE_WINDOW_MS = 14_000;

type Ref<T> = { current: T };

export type RepeatGate = "wait-quiet" | "wait-speech" | "open";

export type DraftRefs = {
  /** The draft on screen. */
  sentence: Ref<string>;
  lastChunkAt: Ref<number>;
  /** Second VAD clip arrived before the first STT finished — hold "and …" until the head lands. */
  orphanTail: Ref<string>;
  /** Draft was built from end-of-utterance previews. The next full-clip STT replaces it. */
  draftFromTail: Ref<boolean>;
  /** Last answered question, normalised / as shown. */
  lastQuestion: Ref<string | null>;
  lastQuestionText: Ref<string | null>;
  /** Bumped every time a question is answered. */
  utteranceGen: Ref<number>;
  repeatGate: Ref<RepeatGate>;
};

export type DraftSink = {
  /** Every draft update (early Ctrl+Enter reads this). */
  onUtterance: (text: string) => void;
  /** Draft updates that should be shown as the live question. */
  onLiveQuestion: (text: string) => void;
};

export function createDraftRefs(): DraftRefs {
  return {
    sentence: { current: "" },
    lastChunkAt: { current: 0 },
    orphanTail: { current: "" },
    draftFromTail: { current: false },
    lastQuestion: { current: null },
    lastQuestionText: { current: null },
    utteranceGen: { current: 0 },
    repeatGate: { current: "open" },
  };
}

/** Soft gate for live Q preview — show almost anything that isn't filler/hallucination. */
export function canShowAsLiveQuestion(text: string) {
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

function isLeftoverOfAnswered(refs: DraftRefs, text: string, originGen: number) {
  const lastAnswered = refs.lastQuestionText.current || "";
  if (!lastAnswered) return false;
  const extendsLast = isQuestionExtension(lastAnswered, text);
  const followUp = isFollowUpQuestion(text, lastAnswered);
  if (extendsLast || followUp) return false;
  const same =
    normalizeUtterance(text) === refs.lastQuestion.current ||
    isSameSpokenQuestion(text, lastAnswered);
  if (!same) return false;
  // Audio captured before the answer, or a re-emit before the interviewer
  // actually speaks again. A real repeat (gate open, new capture) is kept.
  return originGen < refs.utteranceGen.current || refs.repeatGate.current !== "open";
}

function publishUtterance(refs: DraftRefs, sink: DraftSink, question: string, originGen: number) {
  const trimmed = question.trim();
  if (!trimmed) return;
  sink.onUtterance(trimmed);
  if (!canShowAsLiveQuestion(trimmed)) return;
  if (isLeftoverOfAnswered(refs, trimmed, originGen)) return;
  sink.onLiveQuestion(trimmed);
}

/**
 * Merge one usable STT fragment into the live question draft.
 * Live captions, peeks and takes all go through here so the Q section always
 * shows what the audio said so far.
 *
 * `originGen` is the answered-question generation captured when this audio was
 * sent to STT (the live socket has no separate request, so it passes "now").
 */
export function ingestSpeechDraft(
  refs: DraftRefs,
  sink: DraftSink,
  text: string,
  speechAt: number,
  mode: "full" | "tail",
  originGen: number,
) {
  let trimmed = cleanSttDraft(text.trim());
  if (!trimmed || isWhisperHallucination(trimmed)) return;

  // End-of-utterance preview. Keep the words already heard; do not replace
  // the question with only its last few seconds, and do not paste a
  // non-overlapping window on the end (that duplicates the ask).
  if (mode === "tail") {
    const prev = refs.sentence.current;
    // "and how is it implemented in Python" before the head arrives — hold it.
    if (isSplitQuestionTail(trimmed) && !prev) {
      refs.orphanTail.current = trimmed;
      refs.lastChunkAt.current = speechAt;
      return;
    }
    const stitched = prev ? stitchTailPreview(prev, trimmed) : trimmed;
    // A pause-split "and …" preview does not overlap the head. Keep the head.
    if (prev && isSplitQuestionTail(trimmed) && !stitched) {
      refs.orphanTail.current = trimmed;
      refs.lastChunkAt.current = speechAt;
      publishUtterance(refs, sink, prev, originGen);
      return;
    }
    refs.draftFromTail.current = true;
    refs.lastChunkAt.current = speechAt;
    if (!stitched) {
      if (prev) publishUtterance(refs, sink, prev, originGen);
      return;
    }
    refs.sentence.current = stitched;
    publishUtterance(refs, sink, stitched, originGen);
    return;
  }

  const prevSentence = refs.sentence.current;

  // Tail clip finished STT first — never paint "and regular synchronous…" alone.
  if (isSplitQuestionTail(trimmed) && !prevSentence) {
    refs.orphanTail.current = trimmed;
    refs.lastChunkAt.current = speechAt;
    return;
  }

  // STT/VAD split: "Yes," then "N is up to 100000…" — hold tail until head lands.
  if (isConstraintAnswerTail(trimmed) && !prevSentence && !refs.lastQuestionText.current) {
    refs.orphanTail.current = trimmed;
    refs.lastChunkAt.current = speechAt;
    return;
  }

  if (refs.orphanTail.current && !isSplitQuestionTail(trimmed)) {
    const orphanKey = normalizeUtterance(refs.orphanTail.current);
    const nextKey = normalizeUtterance(trimmed);
    // The new read may already be the whole question ("What is polymorphism,
    // and how…"). Appending the held tail again would repeat the second clause.
    if (orphanKey && !nextKey.includes(orphanKey.slice(0, 24))) {
      trimmed = mergeUtterance(trimmed, refs.orphanTail.current);
    }
    refs.orphanTail.current = "";
  }

  // Clip 1 was bare "yes" — stitch constraint tail from clip 2.
  if (
    prevSentence &&
    isBareInterviewerAck(prevSentence) &&
    (isConstraintAnswerTail(trimmed) || looksLikeInterviewerConstraintSpeech(trimmed))
  ) {
    trimmed = mergeUtterance(prevSentence, trimmed);
  }

  // Soft gate for first paint — allow 2+ word partials onto the Q section ASAP.
  // Old 3-word noise filter hid early streaming STT tokens for seconds.
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  const proceedOrFollowUp =
    isInterviewerProceedReply(trimmed) ||
    (Boolean(refs.lastQuestionText.current) &&
      isFollowUpQuestion(trimmed, refs.lastQuestionText.current));
  if (
    !refs.sentence.current &&
    !trimmed.includes("?") &&
    wordCount < 2 &&
    !proceedOrFollowUp &&
    (isNoiseTranscription(trimmed) || trimmed.length < 8)
  ) {
    return;
  }

  const recent = speechAt - refs.lastChunkAt.current < CONTINUE_WINDOW_MS;
  const lastAnswered = refs.lastQuestionText.current || "";
  const extendsLastAnswer = Boolean(lastAnswered) && isQuestionExtension(lastAnswered, trimmed);
  const followUpToLast = Boolean(lastAnswered) && isFollowUpQuestion(trimmed, lastAnswered);
  // Leftover audio of the question just answered. A repeat spoken after that
  // answer (new capture, interviewer started again) is shown in full.
  if (isLeftoverOfAnswered(refs, trimmed, originGen)) return;

  // The second VAD clip ("and how…") is the rest of the question already on
  // screen. Drop a held copy of that same tail so it is not appended twice.
  if (prevSentence && isSplitQuestionTail(trimmed)) {
    refs.orphanTail.current = "";
  }

  // Tail previews can be longer than the real question (two windows pasted
  // together) or only the ending. The full-clip read replaces that draft
  // so the answer follows the whole utterance — except a pause-split tail,
  // which must extend the head ("What is polymorphism" + "and how…").
  if (refs.draftFromTail.current) {
    refs.draftFromTail.current = false;
    const kept =
      prevSentence && isSplitQuestionTail(trimmed)
        ? reconcileSttFragments(prevSentence, trimmed)
        : trimmed;
    refs.sentence.current = kept;
    refs.lastChunkAt.current = speechAt;
    publishUtterance(refs, sink, kept, originGen);
    return;
  }

  // Same as current draft — refresh + notify (early Ctrl+Enter may be waiting).
  if (prevSentence && normalizeUtterance(trimmed) === normalizeUtterance(prevSentence)) {
    refs.lastChunkAt.current = speechAt;
    publishUtterance(refs, sink, prevSentence, originGen);
    return;
  }

  // Prefer the longer form when a later STT extends the same ask
  // ("What are args?" → "What are args and kwargs?").
  if (prevSentence && recent && isQuestionExtension(prevSentence, trimmed)) {
    refs.sentence.current = trimmed;
    refs.lastChunkAt.current = speechAt;
    publishUtterance(refs, sink, refs.sentence.current, originGen);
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
    publishUtterance(refs, sink, prevSentence, originGen);
    return;
  }

  // After an answered question, a clearly new ask must replace — not merge into Q1.
  const startsFreshAfterAnswer =
    Boolean(lastAnswered) &&
    !prevSentence &&
    !extendsLastAnswer &&
    !followUpToLast &&
    !isSplitQuestionTail(trimmed);

  refs.sentence.current =
    shouldMerge && !startsFreshAfterAnswer ? reconcileSttFragments(prevSentence, trimmed) : trimmed;
  if (
    refs.orphanTail.current &&
    isUtteranceContinuation(refs.sentence.current, refs.orphanTail.current)
  ) {
    refs.sentence.current = mergeUtterance(refs.sentence.current, refs.orphanTail.current);
    refs.orphanTail.current = "";
  }
  refs.lastChunkAt.current = speechAt;

  publishUtterance(refs, sink, refs.sentence.current, originGen);
}

/** Fast local checks — interviewer vs candidate — before hitting the API. */

const CANDIDATE_SPEECH =
  /\b(i think|i would|i will|i'd|i can|i am|i'm|my approach|my solution|let me explain|let me think|so i|in my experience|we can use|i'll use|i have used|thank you|thanks for|great question|makes sense|sounds good|yes so|okay so i)\b/i;

const CANDIDATE_CLARIFICATION =
  /\b(sorry|pardon|come again|didn't understand|don't understand|did not understand|not clear|what do you mean|can you repeat|could you repeat|say that again|explain again|didn't get|don't get|confused about|can you clarify what)\b/i;

const DISCUSSION_FRAGMENT =
  /\b(i mean|what i'?m asking|let me rephrase|to be clear|just to confirm|are you asking|do you mean|hold on|wait|one second|give me a moment|let me explain the question|the question is actually)\b/i;

const INTERVIEWER_ACK =
  /^(okay|ok|yes|yeah|yep|right|good|great|nice|continue|go on|sure|alright|hmm|uh huh|i see)[\s.!?,]*$/i;

/** Short interviewer replies after clarify ("yes", "go ahead") — not STT noise. */
export function isInterviewerProceedReply(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 48) return false;
  if (INTERVIEWER_ACK.test(trimmed)) return true;
  return /\b(go ahead|please proceed|proceed|you can (?:go ahead|proceed|start)|sounds good|that works|correct|exactly)\b/i.test(
    trimmed,
  );
}

/** Interviewer answering a clarify turn with facts (STT often splits "Yes," from the rest). */
const INTERVIEWER_CONSTRAINT_SPEECH_RE =
  /\b(n\s+is|k\s+is|up to|at most|at least|assume|assumes? valid|duplicates? (?:are|can)|can contain|values? can be|negative|between\s+\d|10\^?\d|return null|return -1|return empty|index(?:ed)? from|0[- ]indexed|one solution|unique solution|sorted|unsorted|in[- ]place|million|thousand|billions?)\b/i;

export function looksLikeInterviewerConstraintSpeech(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  return INTERVIEWER_CONSTRAINT_SPEECH_RE.test(trimmed);
}

/**
 * Lone "yes" / "ok" from STT clip 1 — constraints usually arrive in clip 2.
 * Do not auto-solve or treat as a finished spoken question until merged.
 */
export function isBareInterviewerAck(text: string): boolean {
  const trimmed = text.trim();
  if (!isInterviewerProceedReply(trimmed)) return false;
  if (looksLikeInterviewerConstraintSpeech(trimmed)) return false;
  const words = trimmed.split(/\s+/).filter(Boolean);
  return words.length <= 2;
}

/** VAD tail: clip 2 starts with constraint facts, not "and …". */
export function isConstraintAnswerTail(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || isSplitQuestionTail(trimmed)) return false;
  if (/^(n\s+is|k\s+is|assume|assumes?|values?\s+can|the\s+input|input\s+can|duplicates?\s+are)\b/i.test(trimmed)) {
    return true;
  }
  return looksLikeInterviewerConstraintSpeech(trimmed) && !isInterviewerProceedReply(trimmed);
}

const INTERVIEWER_QUESTION =
  /\b(can you|could you|would you|tell me|explain|what is|what are|what does|what do|how would you|how do you|why did you|why would you|walk me through|describe|implement|write (?:a |code|an? )?|solve this|difference between|design (?:a |an )?|given an? |suppose you|your task is|the question is|build (?:a |an )?)\b/i;

export function isLikelyCandidateSpeech(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 8) return false;
  if (isCandidateClarificationRequest(trimmed)) return true;
  return CANDIDATE_SPEECH.test(trimmed);
}

export function isCandidateClarificationRequest(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 6) return false;
  return CANDIDATE_CLARIFICATION.test(trimmed);
}

export function isDiscussionFragment(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 6) return false;
  if (INTERVIEWER_ACK.test(trimmed)) return true;
  return DISCUSSION_FRAGMENT.test(trimmed);
}

export function isClearlyInterviewerQuestion(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 12) return false;
  if (isLikelyCandidateSpeech(trimmed)) return false;
  if (isDiscussionFragment(trimmed) && !trimmed.endsWith("?")) return false;
  if (trimmed.endsWith("?")) return true;
  return INTERVIEWER_QUESTION.test(trimmed);
}

/** Trailing phrases that mean the interviewer is still mid-question. */
const TRUNCATED_TAIL =
  /\b(the difference|the differences|difference between|differences between|the relationship|compare(?:\s+and\s+contrast)?|versus|vs\.?|tell me about|walk me through|what about|how about|the answer should be|answer should be|if the array is|explain your approach|explain the approach)$/i;

/** VAD split mid-question — second clip often starts with "and …" / "or …". */
export function isSplitQuestionTail(text: string) {
  return /^(and|or)\b/i.test(text.trim());
}

/**
 * "Difference between async await?" — pause before "and regular synchronous code"
 * makes the first clip look complete (?) but the compare list is missing its second side.
 */
export function isIncompleteDifferenceQuestion(text: string): boolean {
  const trimmed = text.trim().replace(/[?.!,;:]+$/g, "");
  if (!/\bdifference between\b/i.test(trimmed)) return false;
  const afterBetween = trimmed.replace(/^[\s\S]*?\bdifference between\b/i, "").trim();
  if (!afterBetween) return true;
  return !/\band\b/i.test(afterBetween);
}

/**
 * "Difference between A, B, C?" with no final "and D" — STT often stops after the third
 * item (e.g. list/tuple/set) before "and dictionary in Python".
 */
export function isIncompleteComparisonEnum(text: string): boolean {
  const trimmed = text.trim().replace(/[?.!,;:]+$/g, "");
  if (!/\bdifferences?\s+between\b/i.test(trimmed)) return false;
  if (/\band\b/i.test(trimmed)) return false;
  return (trimmed.match(/,/g) || []).length >= 2;
}

const NUMERIC_COMPARATOR_TAIL =
  /\b(?:greater|less|more)\s+than\s+\d+\s*$|\b(?:at least|at most)\s+\d+\s*$/i;

/** "…between 40000" with no upper bound yet — "and 70000" still in flight. */
export function isIncompleteBetweenRange(text: string): boolean {
  const trimmed = text.trim().replace(/[?.!,;:]+$/g, "");
  if (!/\bbetween\b/i.test(trimmed)) return false;
  if (/\band\s+\d+/i.test(trimmed)) return false;
  return /\bbetween\s+\d+\s*$/i.test(trimmed);
}

/** Comparator with no threshold yet — "…salary is greater than" mid-utterance. */
export function isDanglingComparatorPhrase(text: string): boolean {
  const trimmed = text.trim().replace(/[?.!,;:]+$/g, "");
  return (
    /\b(?:greater|less|more)\s+than\s*$/i.test(trimmed) ||
    /\b(?:at least|at most)\s*$/i.test(trimmed)
  );
}

/**
 * Comparator plus a short trailing numeral — STT often latches "50" before "000"
 * lands ("salary greater than 50000"). Treat as still in flight until digits settle.
 */
export function isIncompleteNumericComparator(text: string): boolean {
  const trimmed = text.trim().replace(/[?.!,;:]+$/g, "");
  if (!NUMERIC_COMPARATOR_TAIL.test(trimmed)) return false;
  const digits = trimmed.match(/\b(\d+)\s*$/);
  if (!digits) return false;
  const n = digits[1];
  if (n.length <= 2) return true;
  if (
    /\b(?:salary|salaries|compensation|\bctc\b|package|pay|income|wage|earning)\b/i.test(
      trimmed,
    ) &&
    n.length < 5
  ) {
    return true;
  }
  return false;
}

/** STT stopped before "…first and then write the code" (common with TTS / NaturalReader). */
export function isIncompleteCodingPrompt(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || /\bwrite the code\b/i.test(trimmed)) return false;
  if (/\b(please explain|explain your approach|explain the approach)\s*\.?\s*$/i.test(trimmed)) {
    return true;
  }
  return /\bexplain (?:your |the )?approach\b/i.test(trimmed);
}

/** Question was cut off before the object / clause — do not answer yet. */
export function isTruncatedQuestion(text: string): boolean {
  const trimmed = text.trim().replace(/[?.!,;:]+$/g, "");
  if (!trimmed) return true;
  const words = trimmed.split(/\s+/).filter(Boolean);

  // Stub asks that need an object: "Explain the difference", "Tell me about", "What about"
  if (words.length <= 4 && /^(explain|describe|tell me|what about|how about|compare)\b/i.test(trimmed)) {
    return true;
  }
  if (TRUNCATED_TAIL.test(trimmed)) return true;
  // "…your role, and what" — the next clause ("problems…") has not arrived.
  if (/\b(and|or|but)\s+(what|how|why|which|who|where|when)\s*$/i.test(trimmed)) return true;
  if (isIncompleteDifferenceQuestion(trimmed)) return true;
  if (isIncompleteComparisonEnum(trimmed)) return true;
  if (isIncompleteCodingPrompt(trimmed)) return true;
  if (isIncompleteNumericComparator(trimmed)) return true;
  if (isDanglingComparatorPhrase(trimmed)) return true;
  if (isIncompleteBetweenRange(trimmed)) return true;
  // A question cannot end on a hanging function word ("…salary without", "…greater than").
  // This is one grammar rule for every ask — not a per-question exception.
  if (
    /\b(?:without|using|within|via|across|into|onto|during|per|following|including|excluding|unlike|despite|toward|towards|upon|the|a|an|of|in|on|to|for|and|or|with|from|is|are|your|this|between|be|than)\s*$/i.test(
      trimmed,
    )
  ) {
    return true;
  }
  return false;
}

/** Long spoken problem statements (often no "?") — probability / DSA setups. */
const PROBLEM_STATEMENT =
  /\b(there (?:are|is)|given (?:an?|two|the)|suppose|consider|each (?:user|node|element|person)|expected (?:value|number)|probability|randomly (?:chooses?|selected)|mutual|group [ab]|prove that|show that|compute|find the|two (?:distinct )?groups|best friend)\b/i;

/** Spoken or on-screen task title with no question mark: "Reduce repeated database load…". */
function looksLikeEngineeringTaskTitle(text: string): boolean {
  const trimmed = text.trim().replace(/[?.!]+$/g, "");
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length < 5 || words.length > 40) return false;
  if (
    /^(?:please\s+)?(?:reduce|optimi[sz]e|minimi[sz]e|improve|refactor(?:ing)?|design|implement|build|secure)\b/i.test(
      trimmed,
    )
  ) {
    return true;
  }
  return /\b(?:api design|kafka pattern|tenant isolation)\b/i.test(trimmed);
}

export function isCompleteSpokenQuestion(text: string): boolean {
  const trimmed = text.trim();
  if (looksLikeEngineeringTaskTitle(trimmed)) return true;
  if (!isSubstantialQuestion(trimmed)) return false;
  // "Yes" alone is never complete — wait for constraint tail or Ctrl+Enter after merge.
  if (isBareInterviewerAck(trimmed)) return false;
  if (isTruncatedQuestion(trimmed)) return false;
  if (trimmed.endsWith("?")) return true;
  const words = trimmed.split(/\s+/).filter(Boolean);
  // Short/mid interviewer asks without "?":
  // "Design a URL shortener service like Bitly." / "Implement LRU cache in Python"
  // Previously required 8+ words OR a what/how prefix — 6–7 word Design/Implement
  // asks stayed as live drafts forever and never flushed an answer.
  if (words.length >= 5 && isClearlyInterviewerQuestion(trimmed)) {
    return true;
  }
  // Multi-sentence interview prompts rarely end with "?" — answer once long enough.
  if (words.length >= 28 && PROBLEM_STATEMENT.test(trimmed) && /[.!]\s*$/.test(trimmed)) {
    return true;
  }
  if (words.length >= 40 && /[.!]\s*$/.test(trimmed) && !isLikelyCandidateSpeech(trimmed)) {
    return true;
  }
  // Interviewer constraint answer after clarify (often no "?").
  if (words.length >= 6 && looksLikeInterviewerConstraintSpeech(trimmed)) {
    return true;
  }
  return false;
}

export function mightNeedClassification(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 15) return false;
  if (isLikelyCandidateSpeech(trimmed)) return false;
  if (isDiscussionFragment(trimmed)) return true;
  if (isClearlyInterviewerQuestion(trimmed)) return false;
  return /\?|explain|what|how|why|implement|design|solve|write|describe|mean|asking|clear|repeat/i.test(
    trimmed,
  );
}

const GENERIC_QUESTION_LABEL =
  /^(on[- ]screen question|screenshot question|question|on-screen question|reading question…|reading question\.\.\.)$/i;

export function isGenericQuestionLabel(text: string) {
  const trimmed = text.trim();
  return !trimmed || GENERIC_QUESTION_LABEL.test(trimmed);
}

/** Spoken asks that mean "solve what's on the monitor", not a standalone audio question. */
export function refersToOnScreenQuestion(text: string) {
  // Do NOT match bare "screenshot" — that auto-fired vision solve and killed voice answers.
  return /\b((on|this) screen|on[- ]screen|this (page|screenshot)|what('s| is) (the |this )?(question|problem) on (this |the )?(screen|page)|solve (what('s| is) )?on (this |the )?screen)\b/i.test(
    text.trim(),
  );
}

export function pickDisplayQuestion(original: string, aiHeadline?: string | null) {
  const orig = collapseDuplicateQuestionLines(original.trim());
  const ai = collapseDuplicateQuestionLines(aiHeadline?.trim() ?? "");
  if (orig && !isGenericQuestionLabel(orig)) return orig;
  if (ai && !isGenericQuestionLabel(ai)) return ai;
  // Never surface placeholders like "Screenshot question" in the UI.
  return "";
}

function collapseDuplicateQuestionLines(text: string) {
  const lines = text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const unique: string[] = [];
  for (const line of lines) {
    const prev = unique[unique.length - 1];
    if (prev && normalizeUtterance(line) === normalizeUtterance(prev)) continue;
    unique.push(line.replace(/^(?:#{1,3}\s*)?Q:\s*/i, "").trim());
  }
  return unique.join(" ").trim();
}

export function stripRepeatedQuestion(answer: string, question: string) {
  const q = question.trim();
  if (!q || q.length < 8) return answer;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return answer
    .replace(new RegExp(`^(?:#{1,3}\\s*)?(?:Q:\\s*)?${escaped}(?:\\s*[?.!]*)?\\s*`, "i"), "")
    .trimStart();
}

export function normalizeUtterance(text: string) {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

const NOISE_UTTERANCE =
  /^(you|thank you|thanks|okay|ok|hmm+|uh+|um+|the|a|an|so|and|it|is|this|that|on[- ]screen question|what|bye|hi|hey|hup)[\s.!?,]*$/i;

const WHISPER_HALLUCINATION =
  /\b(thanks for watching|thank you for watching|see you next time|please subscribe|subscribe to|run for your lives|subtitles by|amara\.org|like and subscribe|copyright|\bsubscribe\b|\btranscribed\b)/i;

/** Short or noisy clips sometimes come back as prompt-echo junk. */
const WHISPER_PROMPT_ECHO =
  /\b(ignore filler words|no commentary|job interview\.?\s*transcribe|transcribe the interviewer'?s spoken question|fix obvious speech-to-text errors)\b/i;

export function isWhisperHallucination(text: string) {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (WHISPER_HALLUCINATION.test(trimmed)) return true;
  if (WHISPER_PROMPT_ECHO.test(trimmed)) return true;
  if (/^[A-Z0-9\s!?.',-]{8,}$/.test(trimmed) && trimmed === trimmed.toUpperCase()) return true;
  return false;
}

/** True when `next` is a longer completion of `previous` (same ask, more words). */
export function isQuestionExtension(previous: string, next: string) {
  const prevRaw = previous.trim().replace(/[?.!,;:]+$/g, "");
  const nextRaw = next.trim().replace(/[?.!,;:]+$/g, "");
  const compRe = /^(.+\b(?:greater|less|more)\s+than\s+)(\d+)$/i;
  const prevNum = prevRaw.match(compRe);
  const nextNum = nextRaw.match(compRe);
  if (
    prevNum &&
    nextNum &&
    prevNum[1].toLowerCase() === nextNum[1].toLowerCase() &&
    nextNum[2].startsWith(prevNum[2]) &&
    nextNum[2].length > prevNum[2].length
  ) {
    return true;
  }

  const left = normalizeUtterance(previous).replace(/[?.!,;:]+$/g, "");
  const right = normalizeUtterance(next).replace(/[?.!,;:]+$/g, "");
  if (!left || !right || right.length <= left.length + 3) return false;
  if (right === left) return false;
  if (right.startsWith(left) || right.includes(left)) return true;
  const leftWords = left.split(" ").filter(Boolean);
  const rightWords = right.split(" ").filter(Boolean);
  if (leftWords.length < 3 || rightWords.length <= leftWords.length) return false;
  let shared = 0;
  const limit = Math.min(leftWords.length, rightWords.length);
  for (; shared < limit; shared += 1) {
    if (leftWords[shared] !== rightWords[shared]) break;
  }
  // Same ask with a longer ending ("…list and tuple" → "…list and tuple in Python").
  // A shared opener ("what is the difference between") is a different question.
  return shared >= leftWords.length - 1 && shared >= 4 && rightWords.length >= leftWords.length + 1;
}

export function isNoiseTranscription(text: string) {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (isInterviewerProceedReply(trimmed)) return false;
  if (isWhisperHallucination(trimmed)) return true;
  if (NOISE_UTTERANCE.test(trimmed)) return true;
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length < 3 && !trimmed.includes("?")) return true;
  return false;
}

export function isSimilarUtterance(a: string, b: string | null | undefined) {
  if (!b) return false;
  const left = normalizeUtterance(a);
  const right = normalizeUtterance(b);
  if (!left || !right) return false;
  if (left === right) return true;
  if (left.includes(right) || right.includes(left)) return true;
  const wordsA = new Set(left.split(" ").filter(Boolean));
  const wordsB = new Set(right.split(" ").filter(Boolean));
  if (wordsA.size === 0 || wordsB.size === 0) return false;
  let overlap = 0;
  for (const word of wordsA) {
    if (wordsB.has(word)) overlap += 1;
  }
  return overlap / Math.max(wordsA.size, wordsB.size) >= 0.65;
}

/**
 * Strict "same ask" check for already-answered / stale gates.
 * Bag-of-words similarity is too loose (two different array problems look "similar")
 * and was blocking brand-new questions after Ctrl+Enter.
 */
export function isSameSpokenQuestion(a: string, b: string | null | undefined) {
  if (!b) return false;
  const left = normalizeUtterance(a).replace(/[?.!,;:]+$/g, "");
  const right = normalizeUtterance(b).replace(/[?.!,;:]+$/g, "");
  if (!left || !right) return false;
  if (left === right) return true;

  // Longer clip of the same ask. A short shared opener is not that clip —
  // "what is the difference between" sits inside many different questions.
  if (isQuestionExtension(left, right) || isQuestionExtension(right, left)) {
    const growth =
      Math.min(left.length, right.length) / Math.max(left.length, right.length);
    if (growth >= 0.72) return true;
  }

  // One contains the other only when lengths are nearly equal (not a shared phrase).
  if (left.includes(right) || right.includes(left)) {
    const ratio =
      Math.min(left.length, right.length) / Math.max(left.length, right.length);
    return ratio >= 0.82;
  }

  // Same growing utterance only when the shorter text is almost the whole longer
  // one. A shared opener ("what is the difference between") must still show and
  // still answer — that prefix used to hide the next question and ignore Ctrl+Enter.
  let sharedChars = 0;
  const cap = Math.min(left.length, right.length);
  while (sharedChars < cap && left.charCodeAt(sharedChars) === right.charCodeAt(sharedChars)) {
    sharedChars += 1;
  }
  const shorter = Math.min(left.length, right.length);
  const longer = Math.max(left.length, right.length);
  if (sharedChars >= 28 && sharedChars / shorter >= 0.92 && shorter / longer >= 0.82) {
    return true;
  }
  return false;
}

const CONTINUATION_START =
  /^(first|and|or|but|so|then|also|please|when|where|to|for|of|with|that|which|if|in|on|the|a|an|your|this|these|those|function|method|class|should|would|could|do|does|did|is|are|was|were|you|we|it|use|using)\b/i;

const NEW_QUESTION_START =
  /^(what|how|why|can you|could you|would you|tell me|explain|describe|walk me|implement|write|design)\b/i;

function stripEndingPunctuation(text: string) {
  return text.replace(/[?.!,;:]+$/g, "");
}

function wordsOf(text: string) {
  return stripEndingPunctuation(text).split(" ").filter(Boolean);
}

/** True when `next` is the rest of the same interviewer question, not a new one. */
export function isUtteranceContinuation(previous: string, next: string) {
  const leftRaw = previous.trim();
  const rightRaw = next.trim();
  if (!leftRaw) return true;
  if (!rightRaw) return false;
  if (isDanglingComparatorPhrase(leftRaw) && /^\d/.test(rightRaw)) return true;
  if (isSplitQuestionTail(rightRaw)) return true;
  if (isBareInterviewerAck(leftRaw) && (isConstraintAnswerTail(rightRaw) || looksLikeInterviewerConstraintSpeech(rightRaw))) {
    return true;
  }

  const left = stripEndingPunctuation(normalizeUtterance(leftRaw));
  const right = stripEndingPunctuation(normalizeUtterance(rightRaw));
  if (!left) return true;
  if (right.includes(left) || left.includes(right)) return true;

  const leftWords = wordsOf(left);
  const rightWords = wordsOf(right);
  const tail = leftWords.slice(-4).join(" ");
  if (tail.length >= 6 && right.includes(tail)) return true;

  for (let n = Math.min(4, leftWords.length, rightWords.length); n >= 1; n -= 1) {
    const leftTail = leftWords.slice(-n).join(" ");
    const rightHead = rightWords.slice(0, n).join(" ");
    if (leftTail === rightHead && leftTail.length >= 3) return true;
  }

  if (CONTINUATION_START.test(rightRaw) && !NEW_QUESTION_START.test(rightRaw)) return true;

  // Only "?" ends a spoken ask for merge purposes. Speech-to-text adds periods between
  // sentences of the same long problem — treating "." as done broke stitching
  // and left Response stuck on the last scrap ("They form a mutual best.").
  const prevEndedAsk = /\?\s*$/.test(leftRaw);
  if (prevEndedAsk) {
    if (NEW_QUESTION_START.test(rightRaw) && rightWords.length >= 6) return false;
    if (isClearlyInterviewerQuestion(rightRaw) && rightWords.length >= 6) return false;
    // Short trailing clause after "?" ("…? In Python.") can still be same ask.
    if (rightWords.length <= 10) return true;
    return false;
  }

  // Mid-problem narrative: prefer merge within the continue window.
  if (rightWords.length <= 14) return true;
  if (PROBLEM_STATEMENT.test(rightRaw) || PROBLEM_STATEMENT.test(leftRaw)) return true;
  if (NEW_QUESTION_START.test(rightRaw) && leftWords.length >= 20 && /[.!]\s*$/.test(leftRaw)) {
    return false;
  }
  return true;
}

function sttTokens(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

function sttTokenKey(word: string): string {
  return word
    .toLowerCase()
    .replace(/(\d),(?=\d{3}(?:\D|$))/g, "$1")
    .replace(/^["“‘]+|[.?!,;:"”’]+$/g, "");
}

// A read is either fully contained in another read, or its beginning overlaps
// the end of the other read. Match words, not substrings ("5" is not "50").
function matchedWindow(haystack: string[], needle: string[]): number {
  for (let start = 0; start < haystack.length; start++) {
    if (haystack[start] !== needle[0]) continue;
    let n = 1;
    while (n < needle.length && haystack[start + n] === needle[n]) n++;
    if (n === needle.length || start + n === haystack.length) return n;
  }
  return 0;
}

function alignSpeechWindows(left: string, right: string, minOverlap: number): string | null {
  const leftWords = sttTokens(left);
  const rightWords = sttTokens(right);
  const a = leftWords.map(sttTokenKey);
  const b = rightWords.map(sttTokenKey);
  if (!a.length || !b.length) return null;
  const overlap = matchedWindow(a, b);
  if (overlap === b.length) return a.length === b.length ? right : left;
  if (matchedWindow(b, a) === a.length) return right;
  return overlap >= minOverlap ? [...leftWords, ...rightWords.slice(overlap)].join(" ") : null;
}

function sharedPrefixCount(a: string[], b: string[]): number {
  let n = 0;
  const cap = Math.min(a.length, b.length);
  while (n < cap && sttTokenKey(a[n]) === sttTokenKey(b[n])) n += 1;
  return n;
}

/** Prefer a finished range / word over a cut-off or "40070 thousand" mishear. */
function sttQuality(text: string): number {
  const t = text.trim();
  let score = Math.min(t.length, 500);
  if (/\bbetween\s+[\d,]+\s+and\s+[\d,]+/i.test(t)) score += 1000;
  if (/\b(?:greater|less|more)\s+than\s+[\d,]{4,}/i.test(t)) score += 200;
  if (/\bthousand\b/i.test(t)) score -= 400;
  if (/\boracle\b/i.test(t)) score += 120;
  if (/\bor\s*[.!]?\s*$/i.test(t) && !/\boracle\b/i.test(t)) score -= 220;
  return score;
}

function pickBetterStt(previous: string, next: string): string {
  const prevScore = sttQuality(previous);
  const nextScore = sttQuality(next);
  if (prevScore !== nextScore) return nextScore > prevScore ? next : previous;
  return next.length >= previous.length ? next : previous;
}

function joinClauses(head: string, tail: string): string {
  const left = head.trim();
  const right = tail.trim();
  if (!left) return right;
  if (!right) return left;
  const ended = /[.?!]$/.test(left);
  return `${ended ? left : `${left}.`} ${right}`.replace(/\s+/g, " ").trim();
}

/** Split a follow-on ask ("Write query in Oracle") off the sentence it was pasted onto. */
function splitExtraClause(text: string): { first: string; rest: string } {
  const trimmed = text.trim();
  const punct = trimmed.match(/^([\s\S]*?[.?!])\s+(\S[\s\S]*)$/);
  if (punct) return { first: punct[1].trim(), rest: punct[2].trim() };
  const follow = trimmed.match(
    /^(.*\d[\d,]*)\s+((?:write|can|could|would|please|now|also|then)\b[\s\S]*)$/i,
  );
  if (follow && sttTokens(follow[1]).length >= 4) {
    return { first: follow[1].trim(), rest: follow[2].trim() };
  }
  return { first: trimmed, rest: "" };
}

/**
 * Live STT re-sends the whole phrase ("…between 40,000 and 70,000" then
 * "…between 40070 thousand") — not a tail to append. A long shared opener
 * counts even when both sides already have extra words ("Write query in or").
 */
const SHORT_ASK_OPENER = /^(what|what's|whats|how|why|explain|define|tell|describe|compare)\b/i;

export function isSttPhraseRevision(previous: string, next: string): boolean {
  const a = sttTokens(previous);
  const b = sttTokens(next);
  if (a.length < 3 || b.length < 3) return false;
  const shared = sharedPrefixCount(a, b);
  if (shared >= 6) return true;
  if (shared >= 3 && shared >= Math.min(a.length, b.length) - 1) return true;
  // Short prompts often revise only the last word ("What is Pine?" → "What is Python?").
  // Without this, reconcile falls through to concatenation and duplicates the ask.
  if (a.length <= 6 && b.length <= 6 && shared >= 2 && Math.abs(a.length - b.length) <= 1) {
    return true;
  }
  // Competing short asks with different openers ("Why is c" → "What is C#") — keep the newer read.
  if (
    a.length <= 5 &&
    b.length <= 6 &&
    Math.abs(a.length - b.length) <= 2 &&
    SHORT_ASK_OPENER.test(a[0] ?? "") &&
    SHORT_ASK_OPENER.test(b[0] ?? "")
  ) {
    return true;
  }
  return false;
}

function replaceSuffixRevision(previous: string, next: string): string | null {
  const prevWords = sttTokens(previous);
  const nextWords = sttTokens(next);
  if (nextWords.length < 3 || nextWords.length > 10) return null;
  for (let i = 0; i <= prevWords.length - 3; i += 1) {
    const suffix = prevWords.slice(i);
    if (suffix.length > 10) continue;
    if (!isSttPhraseRevision(suffix.join(" "), next)) continue;
    if (sharedPrefixCount(suffix, nextWords) < 3) continue;
    const head = prevWords.slice(0, i).join(" ");
    return joinClauses(head, pickBetterStt(suffix.join(" "), next));
  }
  return null;
}

function reconcilePair(previous: string, next: string, depth: number): string {
  const left = previous.trim();
  const right = next.trim();
  if (!left) return right;
  if (!right) return left;
  if (depth > 6) return pickBetterStt(left, right);

  const aligned = alignSpeechWindows(left, right, 2);
  if (aligned !== null) return aligned;

  if (isSttPhraseRevision(left, right)) {
    const leftParts = splitExtraClause(left);
    const rightParts = splitExtraClause(right);
    if (leftParts.rest || rightParts.rest) {
      // Segment punctuation is not an audio boundary. If only one read has a
      // break in the shared opener, compare both tails from the same word.
      const a = sttTokens(left);
      const b = sttTokens(right);
      const boundary = Math.min(sttTokens(leftParts.first).length, sttTokens(rightParts.first).length);
      if (boundary <= sharedPrefixCount(a, b)) {
        return joinClauses(
          b.slice(0, boundary).join(" "),
          reconcilePair(a.slice(boundary).join(" "), b.slice(boundary).join(" "), depth + 1),
        );
      }
      const head = pickBetterStt(leftParts.first, rightParts.first);
      const tail = reconcilePair(leftParts.rest, rightParts.rest, depth + 1);
      return joinClauses(head, tail);
    }
    return pickBetterStt(left, right);
  }

  const replaced = replaceSuffixRevision(left, right);
  if (replaced) return replaced;
  return mergeUtterance(left, right);
}

function findRepeatedOpener(words: string[], size: number): number {
  if (words.length < size * 2) return -1;
  const head = words.slice(0, size).map(sttTokenKey).join(" ");
  for (let j = size; j <= words.length - size; j += 1) {
    const gram = words.slice(j, j + size).map(sttTokenKey).join(" ");
    if (gram === head) return j;
  }
  return -1;
}

/**
 * The start of the line was pasted twice ("Retrieve employees … Retrieve employees …").
 * A second, different question that only shares "what is the difference between" stays.
 */
function findRestartedOpener(words: string[]): number {
  const keys = words.map(sttTokenKey);
  const max = Math.min(10, Math.floor(keys.length / 2));
  for (let size = max; size >= 3; size -= 1) {
    const head = keys.slice(0, size).join("\0");
    for (let j = size; j <= keys.length - size; j += 1) {
      if (keys.slice(j, j + size).join("\0") !== head) continue;
      const leftRest = keys.slice(size, j);
      const rightRest = keys.slice(j + size);
      if (leftRest.length === 0) return j;
      let shared = 0;
      while (
        shared < leftRest.length &&
        shared < rightRest.length &&
        leftRest[shared] === rightRest[shared]
      ) {
        shared += 1;
      }
      const sameAsk =
        shared >= leftRest.length - 1 ||
        (leftRest.length <= 2 && shared >= leftRest.length);
      if (sameAsk && keys.length - j >= j - 1) return j;
    }
  }
  return -1;
}

/** Also catch short competing asks pasted back-to-back ("Why is c What is C#"). */
function findCompetingShortAsk(words: string[]): number {
  if (words.length < 6 || words.length > 12) return -1;
  for (let split = 3; split <= 5 && split <= words.length - 3; split += 1) {
    const left = words.slice(0, split);
    const right = words.slice(split);
    if (right.length > 6) continue;
    if (!SHORT_ASK_OPENER.test(left[0] ?? "") || !SHORT_ASK_OPENER.test(right[0] ?? "")) continue;
    if (Math.abs(left.length - right.length) > 2) continue;
    // "What is polymorphism, and how is it implemented" is one ask.
    // The word before "how" is the conjunction, not a second pasted question.
    const before = sttTokenKey(words[split - 1] ?? "");
    if (before === "and" || before === "or" || before === "but") continue;
    return split;
  }
  return -1;
}

function collapseShortRevision(words: string[]): string | null {
  for (let i = 0; i <= words.length - 6; i += 1) {
    for (let len = 3; len <= 8 && i + len * 2 <= words.length; len += 1) {
      const left = words.slice(i, i + len);
      const right = words.slice(i + len, i + len * 2);
      const shared = sharedPrefixCount(left, right);
      if (shared < 3 || shared < len - 1) continue;
      const chosen = sttTokens(pickBetterStt(left.join(" "), right.join(" ")));
      return [...words.slice(0, i), ...chosen, ...words.slice(i + len * 2)].join(" ");
    }
  }
  return null;
}

/** Drop a phrase that was pasted twice (restarted STT line, or "in or" + "in Oracle"). */
export function cleanSttDraft(text: string): string {
  let current = text.trim().replace(/\s+/g, " ");
  for (let pass = 0; pass < 6 && current; pass += 1) {
    const words = sttTokens(current);
    const looseRestart = findRestartedOpener(words);
    const restartAt = looseRestart > 0 ? looseRestart : findRepeatedOpener(words, 6);
    if (restartAt > 0) {
      current = reconcilePair(
        words.slice(0, restartAt).join(" "),
        words.slice(restartAt).join(" "),
        0,
      );
      continue;
    }
    const shortAskAt = findCompetingShortAsk(words);
    if (shortAskAt > 0) {
      current = reconcilePair(
        words.slice(0, shortAskAt).join(" "),
        words.slice(shortAskAt).join(" "),
        0,
      );
      continue;
    }
    const shortened = collapseShortRevision(words);
    if (shortened && shortened !== current) {
      current = shortened;
      continue;
    }
    break;
  }
  return current;
}

/**
 * Combine STT fragments without duplicating a restarted phrase.
 * Falls back to word-overlap merge for genuine continuations.
 */
export function reconcileSttFragments(previous: string, next: string): string {
  return cleanSttDraft(reconcilePair(previous, next, 0));
}

export function mergeUtterance(previous: string, next: string) {
  const left = previous.trim();
  const right = next.trim();
  if (!left) return right;
  if (!right) return left;

  return alignSpeechWindows(left, right, 1) ?? `${left} ${right}`;
}

/**
 * Live STT of a long question only hears the latest few seconds. Stitch that
 * ending onto text we already have when they share words. Never concatenate
 * a non-overlapping tail — that duplicates the question and the answer follows
 * the garbled line.
 * Returns null when the tail does not continue `previous` (caller keeps `previous`).
 */
export function stitchTailPreview(previous: string, tail: string): string | null {
  const left = previous.trim();
  const right = tail.trim();
  if (!right) return null;
  if (!left) return right;

  return alignSpeechWindows(left, right, 2);
}

const EXPLICIT_FOLLOW_UP =
  /\b(what if|how about|how would|instead|without|with sorted|follow[- ]?up|modify|change (the|it|this)|another (approach|way|solution|method|constraint|option)|other (approach|way|solution|method)|different (approach|way|solution|method)|alternate|alternative|brute[- ]?force|optimize(?:\s+it|\s+further|\s+this)?|optimis(?:e|ation)|better (approach|way|solution|complexity)|time complexity|space complexity|edge case|handle when|duplicate|negative numbers|empty array|return all|not just|any order|k sorted|two pointers|do it in|what about|same problem|variant|variation|tweak|assume|given that|if the array|if we|but what|one more|and if|still works|works when|time limit|memory limit|constant space|O\(1\)|O\(n\)|log n|sorted order|unsorted|distinct|unique|constraints change|write (?:the )?(?:code|solution)|now (?:write|solve|do|try|implement)|try (?:again|another)|same (?:question|problem|one)|continue|go on|go ahead|yes please|please proceed|proceed|next (?:step|part)|walk (?:me )?through|dry[- ]?run|trace|explain (?:that|this|the|your)|why (?:this|that|not|did|would|do|use)|trade[- ]?off|use cases?|pros?(?: and cons)?|cons\b|advantages?|disadvantages?|when (?:would|do|should) (?:you|we|i)|real[- ]?world|in practice|tell me more|go deeper|elaborate|more detail|give (?:me )?(?:an? )?example|code example|example code|sample code|show (?:me )?(?:the )?code|give (?:me )?(?:a |an |the )?(?:code|example|snippet)|(?:can|could|would) you (?:please )?(?:give|show|write|share|provide|add|include|explain that|explain this))\b/i;

const DEICTIC_FOLLOW_UP =
  /\b(this|that|it|its|your (?:answer|approach|solution|code)|the (?:previous|prior|same|above|last)|same (?:problem|question|one)|the (?:approach|solution|code|implementation|function|method))\b/i;

const INDEPENDENT_NEW_ASK =
  /^(what|what's|whats|how|why|can you|could you|would you|tell me|explain|describe|walk me|implement|write|design|have you|do you)\b/i;

const INDEPENDENT_TOPIC =
  /\b(tell me about yourself|your (?:background|experience)|design a |system design)\b/i;

/** Full LeetCode-style prompt — must start a fresh thread, not continue SQL/HR/index Q&A. */
export function looksLikeStandaloneCodingProblem(text: string): boolean {
  const q = text.trim();
  if (!q) return false;
  if (
    /\b(duplicate|duplicates|transaction|idempoten|two sum|subarray|anagram|palindrome)\b/i.test(
      q,
    ) &&
    /\b(list|array|find|detect|identify|check|whether|approach|receive|process|appear|id)\b/i.test(q)
  ) {
    return true;
  }
  if (
    /\bhow would you approach\b/i.test(q) &&
    /\b(problem|duplicate|list|array|find|detect|algorithm|transaction|stream|data structure)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (
    /\b(suppose|consider|imagine)\b/i.test(q) &&
    /\b(list|duplicate|find|detect|identify|process|receive|transaction)\b/i.test(q)
  ) {
    return true;
  }
  if (
    /\bgiven\b/i.test(q) &&
    /\b(array|integer|string|matrix|tree|graph|target|indices|return|find|two numbers)\b/i.test(q)
  ) {
    return true;
  }
  if (/\b(two sum|leetcode|binary search tree|linked list|dynamic programming)\b/i.test(q)) {
    return true;
  }
  return wordsOf(q).length >= 24 && PROBLEM_STATEMENT.test(q);
}

/** New HLD/LLD prompt — do not treat as follow-up to prior coding/HR thread. */
export function looksLikeStandaloneDesignProblem(text: string): boolean {
  const q = text.trim();
  if (!q || looksLikeStandaloneCodingProblem(q)) return false;
  if (
    /\b(system design|high[- ]level design|\bhld\b|url shortener|rate limiter|news feed|millions of users)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (
    /\b(suppose|imagine|your team needs)\b/i.test(q) &&
    /\b(million|billions?|real[- ]time|notifications?|distributed|system design|architecture)\b/i.test(q)
  ) {
    return true;
  }
  if (
    /\b(\blld\b|low[- ]level design|machine cod|parking lot|elevator|class design|object design)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (
    /\b(imagine|suppose|you're asked)\b/i.test(q) &&
    /\b(class design|object design|design the classes|entities)\b/i.test(q)
  ) {
    return true;
  }
  return (
    /\bdesign (?:a |the )?(?:system|platform|parking|elevator|class)\b/i.test(q) &&
    q.length >= 70
  );
}

export function isFollowUpQuestion(text: string, previousQuestion?: string | null) {
  const trimmed = text.trim();
  if (!trimmed || !previousQuestion?.trim()) return false;

  if (looksLikeStandaloneCodingProblem(trimmed)) return false;
  if (looksLikeStandaloneDesignProblem(trimmed)) return false;

  // Explicit follow-up / continuation cues (spoken interview style).
  if (EXPLICIT_FOLLOW_UP.test(trimmed)) return true;

  // Short elliptical asks continue the prior problem ("other approach", "in Python").
  // A complete new opener ("How does React work?") is NOT a follow-up just because
  // it contains "how" — that was re-solving the previous screenshot on audio turns.
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length <= 12 && !INDEPENDENT_TOPIC.test(trimmed)) {
    if (INDEPENDENT_NEW_ASK.test(trimmed) && !DEICTIC_FOLLOW_UP.test(trimmed)) {
      return false;
    }
    if (
      /\b(approach|solution|method|code|example|optimize|complexity|hash|map|array|pointer|recursion|dp|stack|queue|tree|graph|sql|query|(?:database )?indexes?|cache|api|classes?|object|schema|pipeline|test|deploy|model|metric|use cases?|pros?|cons|why|when|where|how|python|java|javascript|typescript|pricing|pattern|concurr|inheritance|interface|solid)\b/i.test(
        trimmed,
      )
    ) {
      return true;
    }
  }

  return false;
}

/** True when the new ask is a different problem, not a continuation of `previousQuestion`. */
export function isNewIndependentQuestion(text: string, previousQuestion?: string | null) {
  const trimmed = text.trim();
  if (!trimmed) return true;
  const prior = previousQuestion?.trim() || "";
  if (looksLikeStandaloneCodingProblem(trimmed) && !isSameSpokenQuestion(trimmed, prior)) {
    return true;
  }
  if (prior && isFollowUpQuestion(trimmed, prior)) return false;
  if (prior && isQuestionExtension(prior, trimmed)) return false;
  if (INDEPENDENT_TOPIC.test(trimmed)) return true;

  const words = trimmed.split(/\s+/).filter(Boolean);
  if (INDEPENDENT_NEW_ASK.test(trimmed) && !DEICTIC_FOLLOW_UP.test(trimmed)) {
    if (words.length >= 4) return true;
    if (
      words.length >= 3 &&
      /^(what|what's|whats|how|why|explain|describe|tell me)\b/i.test(trimmed)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * After a combine / screen answer, hold that question until a new independent ask.
 * Follow-ups ("in Python", "time complexity", "optimize it") stay on the last thread.
 */
export function shouldContinueLastThread(input: {
  newQuestion?: string | null;
  priorQuestion?: string | null;
  lastSolveHadScreen?: boolean;
}): boolean {
  const question = input.newQuestion?.trim() || "";
  const prior = input.priorQuestion?.trim() || "";
  if (!question || !prior) return false;
  if (isFollowUpQuestion(question, prior)) return true;
  if (!input.lastSolveHadScreen) {
    if (INTERVIEWER_ACK.test(question)) return true;
    if (/\b(go ahead|proceed|please continue|you can (?:go ahead|proceed|start))\b/i.test(question)) {
      return true;
    }
    const words = question.split(/\s+/).filter(Boolean);
    if (
      words.length <= 14 &&
      !looksLikeStandaloneCodingProblem(question) &&
      !looksLikeStandaloneDesignProblem(question) &&
      !isNewIndependentQuestion(question, prior)
    ) {
      return true;
    }
    return false;
  }
  return !isNewIndependentQuestion(question, prior);
}

/**
 * Prior screenshot/audio Q&A may attach only when the new ask continues that thread.
 * After combine, hold last Q until a clearly new independent question.
 */
export function shouldAttachConversationContext(input: {
  questionText?: string | null;
  priorQuestion?: string | null;
  lastSolveHadScreen?: boolean;
}): boolean {
  return shouldContinueLastThread({
    newQuestion: input.questionText,
    priorQuestion: input.priorQuestion,
    lastSolveHadScreen: input.lastSolveHadScreen,
  });
}
export type ConversationThreadEntry = {
  question: string;
  answer: string;
  /** The newer solve was captured with a screen attached. */
  hadScreen?: boolean;
};

/**
 * Prior Q&A for the next solve: the latest answered pair plus older pairs of
 * the SAME thread, walked backwards only while each newer question verifiably
 * continues the older one. Stops at the first topic break, caps at maxPairs,
 * and renders oldest → newest so the original question stays in context.
 * `A:` text is the previous AI-generated answer (expected context), never a
 * verified transcript of what the candidate actually said.
 */
export function buildThreadConversationContext(
  entriesNewestFirst: ConversationThreadEntry[],
  maxPairs = 3,
): string | undefined {
  const usable = entriesNewestFirst.filter(
    (entry) => entry.question.trim() && entry.answer.trim(),
  );
  if (!usable.length) return undefined;

  const chain: ConversationThreadEntry[] = [usable[0]];
  for (let i = 1; i < usable.length && chain.length < maxPairs; i += 1) {
    const older = usable[i];
    const newer = chain[chain.length - 1];
    const continues = shouldContinueLastThread({
      newQuestion: newer.question,
      priorQuestion: older.question,
      lastSolveHadScreen: newer.hadScreen,
    });
    if (!continues) break;
    chain.push(older);
  }

  const lines = [
    "PRIOR Q&A (same interview thread only, oldest first — the new ask continues THIS thread; answer only what was just asked; ignore any older unrelated problems). A: entries are previous AI-generated answers (expected context, not verified candidate speech — only interviewer audio is captured; the interviewer's latest line is the primary evidence):",
  ];
  for (let i = chain.length - 1; i >= 0; i -= 1) {
    const entry = chain[i];
    const maxChars = i === 0 ? 2200 : 900;
    const compact = entry.answer.replace(/\s+/g, " ").trim();
    lines.push(`Q: ${entry.question}`);
    lines.push(`A: ${compact.length > maxChars ? `${compact.slice(0, maxChars)}…` : compact}`);
    lines.push("");
  }
  return lines.join("\n").trim();
}

export function isSubstantialQuestion(text: string) {
  const trimmed = text.trim();
  if (isInterviewerProceedReply(trimmed)) return true;
  if (looksLikeInterviewerConstraintSpeech(trimmed)) return true;
  if (isNoiseTranscription(trimmed)) return false;
  if (trimmed.includes("?")) return trimmed.length >= 10;
  if (isClearlyInterviewerQuestion(trimmed)) return true;
  const words = trimmed.split(/\s+/).filter(Boolean);
  // Long declarative problem statements (no "what/how") still need a solve.
  if (words.length >= 28 && PROBLEM_STATEMENT.test(trimmed)) return true;
  return trimmed.length >= 18 && /\b(what|how|why|explain|describe|implement|write|design|difference)\b/i.test(
    trimmed,
  );
}

export function buildQuestionFromContext(recentInterviewerLines: string[], latest: string): string {
  const parts = [...recentInterviewerLines, latest]
    .map((line) => line.trim())
    .filter(Boolean);
  const unique: string[] = [];
  for (const part of parts) {
    const key = normalizeUtterance(part);
    if (!unique.some((existing) => normalizeUtterance(existing) === key)) {
      unique.push(part);
    }
  }
  return unique.join(" ").trim();
}

/** HR / project / behavioral — attach resume for grounding (not for coding screenshots). */
export function shouldAttachResumeForQuestion(question: string): boolean {
  const q = question.trim();
  if (!q) return false;
  if (questionNeedsResume(q)) return true;
  return (
    /\bwalk me through\b|explain your (?:project|architecture|system)\b|explain the architecture\b/i.test(
      q,
    )
  );
}

/** HR / behavioral asks — only then attach resume (keeps paste/coding TTFT low). */
export function questionNeedsResume(question: string): boolean {
  return /tell me about yourself|introduce yourself|about yourself|tell me about your (?:current )?(?:project|work|role)|your (background|experience|resume|cv|career|journey)|walk me through (your )?(?:resume|cv|background|experience|career|project|current project)|why should we hire|why (are you|do you want)|why (this|our) (company|role|team|opportunity)|why.*(change|leave|looking|switch|move)|notice period|available to join|joining date|date of joining|interview availability|relocat|location preference|current (\/|or )?expected salary|salary expectation|\bctc\b|compensation expectation|total experience|years of experience|professional experience|how many years|current (company|role|project|position|work|job)|previous (role|project|company|job)|what are you (currently )?(working on|doing)|your (typical )?day|responsibilities|what (part|portion) (of|did)|your contribution|who (are|were) the users|what problem does|challenging (part|project|problem)|technical decision|production issue|outage you|incident you|biggest achievement|proudest|difficult problem|leadership experience|describe a time|tell me about a time|tell me about a (situation|project|conflict|mistake|failure|challenge)|your (strengths|skills|weakness|weaknesses)|what did you do at|what was your role|which technolog|tech stack you|why did you choose (this|that|the)|conflict with|difficult stakeholder|made a mistake|handle(d)? pressure|how do you prioritiz|changing requirements|have you mentor|mentored anyone|took ownership|took end[- ]to[- ]end ownership|influenced (the )?technical|team(mate)? conflict|disagreed with/i.test(
    question,
  );
}

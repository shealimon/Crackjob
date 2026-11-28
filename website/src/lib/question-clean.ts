/**
 * Local heuristics to clean interview question lists for the dashboard.
 * No GPT / no extra API — used at parse (GET) and upsert (POST) time.
 */

const GENERIC_LABEL =
  /^(on[- ]screen question|screenshot question|question|on-screen question|reading question…|reading question\.\.\.)$/i;

const NOISE =
  /^(you|thank you|thanks|okay|ok|hmm+|uh+|um+|the|a|an|so|and|it|is|this|that|what|bye|hi|hey|hup|yes|yeah|right|good|great|nice|sure|alright)[\s.!?,]*$/i;

const WHISPER_JUNK =
  /\b(thanks for watching|thank you for watching|see you next time|please subscribe|subscribe to|subtitles by|amara\.org|like and subscribe|copyright|\btranscribed\b|ignore filler words|no commentary|job interview\.?\s*transcribe|transcribe the interviewer|moment of silence|please join me in a)\b/i;

const CONNECTIVITY_NOISE =
  /\b(sorry,?\s+i didn'?t hear you|didn'?t catch that|can you hear me|could you hear me|you'?re breaking up|bad connection|audio (?:is )?cutting|the channel\b|please repeat (?:that|yourself))\b/i;

const TRUNCATED_TAIL =
  /\b(the difference|the differences|difference between|differences between|the relationship|compare(?:\s+and\s+contrast)?|versus|vs\.?|tell me about|walk me through|what about|how about)$/i;

const INTERVIEWER_CUE =
  /\b(can you|could you|would you|tell me|explain|what is|what are|what does|what do|how would you|how do you|why did you|why would you|walk me through|describe|implement|write (?:a |code|an? )?|solve this|difference between|design (?:a |an )?|given an? |suppose you|build (?:a |an )?)\b/i;

const PROBLEM_STATEMENT =
  /\b(there (?:are|is)|given (?:an?|two|the)|suppose|consider|expected (?:value|number)|probability|prove that|show that|compute|find the)\b/i;

const CANDIDATE_SPEECH =
  /\b(i think|i would|i will|i'd|i can|i am|i'm|my approach|my solution|let me explain|let me think|in my experience|thank you|thanks for|great question|makes sense|sounds good)\b/i;

export function normalizeQuestionKey(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[?.!,;:]+$/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Same ask with wrappers stripped — "Can you tell me about X?" ≈ "Tell me about X". */
export function canonicalQuestionKey(text: string): string {
  let t = normalizeQuestionKey(text)
    .replace(/\bwhat s\b/g, "what is")
    .replace(/\bwhats\b/g, "what is")
    .replace(/\bdifferences\b/g, "difference")
    .replace(/\bversus\b/g, "vs");
  for (let i = 0; i < 4; i++) {
    const next = t.replace(
      /^(?:can you|could you|would you|will you|please|so|okay so|okay|ok|alright|now|then)\s+/,
      "",
    );
    if (next === t) break;
    t = next;
  }
  return t
    .replace(/\b(?:a|an|the)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function isTruncated(text: string): boolean {
  const trimmed = text.trim().replace(/[?.!,;:]+$/g, "");
  if (!trimmed) return true;
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (
    words.length <= 4 &&
    /^(explain|describe|tell me|what about|how about|compare)\b/i.test(trimmed)
  ) {
    return true;
  }
  if (TRUNCATED_TAIL.test(trimmed)) return true;
  if (
    /\b(the|a|an|of|in|on|to|for|and|or|with|from|is|are|your|this|between|and)\s*$/i.test(
      trimmed,
    )
  ) {
    return true;
  }
  return false;
}

function looksGarbled(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  const letters = (trimmed.match(/[a-zA-Z]/g) || []).length;
  // Allow short asks like "Use a map?" — only reject near-empty letter soup.
  if (letters < 5) return true;
  if (!trimmed.includes("?") && letters < 8 && wordCount(trimmed) < 4) return true;
  const compact = trimmed.replace(/\s+/g, "");
  if (compact.length >= 12 && letters / compact.length < 0.4) return true;
  // Repeated filler tokens from bad STT: "the the the what"
  if (/\b(\w+)\s+\1\s+\1\b/i.test(trimmed)) return true;
  return false;
}

/** Same short phrase repeated 4+ times in a row (Whisper hallucination tail). */
export function hasSttRepetitionLoop(text: string): boolean {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length < 10) return false;
  const lower = words.map((w) => w.toLowerCase().replace(/[,.]/g, ""));
  for (let len = 1; len <= 4; len++) {
    for (let start = 0; start <= lower.length - len * 4; start++) {
      const phrase = lower.slice(start, start + len).join(" ");
      let pos = start;
      let reps = 0;
      while (pos + len <= lower.length) {
        const chunk = lower.slice(pos, pos + len).join(" ");
        if (chunk !== phrase) break;
        reps += 1;
        pos += len;
      }
      if (reps >= 4 && pos === lower.length) return true;
      if (reps >= 4 && pos >= lower.length - len && start >= 6) return true;
    }
  }
  return false;
}

/**
 * Trim STT stutter and phrase loops ("Coding with Coding with…").
 * Keeps the ask before the hallucinated tail.
 */
export function stripSttRepetition(text: string): string {
  let t = text.trim();
  if (!t) return t;
  t = t.replace(/\b([A-Za-z]+)(?:\s*,\s*\1\b)+/gi, "$1");

  const words = t.split(/\s+/).filter(Boolean);
  if (words.length < 8) return t;

  const lower = words.map((w) => w.toLowerCase().replace(/[,.]/g, ""));
  let cutAt: number | null = null;

  for (let len = 2; len <= 4; len++) {
    for (let start = 5; start <= lower.length - len * 4; start++) {
      const phrase = lower.slice(start, start + len).join(" ");
      if (phrase.length < 3) continue;
      let pos = start;
      let reps = 0;
      while (pos + len <= lower.length) {
        const chunk = lower.slice(pos, pos + len).join(" ");
        if (chunk !== phrase) break;
        reps += 1;
        pos += len;
      }
      if (reps >= 4 && (pos === lower.length || pos >= lower.length - len)) {
        if (cutAt === null || start < cutAt) cutAt = start;
      }
    }
  }

  if (cutAt !== null) {
    return words.slice(0, cutAt).join(" ").replace(/\s+/g, " ").trim();
  }
  return t.replace(/\s+/g, " ").trim();
}

/**
 * Filler / captions / candidate speech — not a recoverable interview question.
 * Used by Question ALL before Luna so we never send junk to the model.
 */
export function isDefinitelyNotQuestion(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (GENERIC_LABEL.test(trimmed)) return true;
  if (NOISE.test(trimmed)) return true;
  if (WHISPER_JUNK.test(trimmed)) return true;
  const core = stripSttRepetition(trimmed);
  if (!core) return true;
  if (looksGarbled(core)) return true;
  if (hasSttRepetitionLoop(trimmed) && !INTERVIEWER_CUE.test(core)) return true;
  if (CANDIDATE_SPEECH.test(trimmed) && !trimmed.endsWith("?") && !INTERVIEWER_CUE.test(trimmed)) {
    return true;
  }
  return false;
}

/** Unclear STT / filler mixed into a real ask — send these to Luna on Question ALL. */
export function needsQuestionPolish(text: string): boolean {
  if (isUnclearQuestion(text)) return true;
  const trimmed = text.trim();
  if (hasSttRepetitionLoop(trimmed)) return true;
  if (/\b(okay|ok|yeah|yep|alright|um+|uh+|hi[,.]?\s*i['’]?m here)\b/i.test(trimmed)) {
    return true;
  }
  if ((trimmed.match(/[.!?]/g) || []).length >= 3) return true;
  if (/[a-z0-9]\?\s+[A-Z]/.test(trimmed)) return true;
  if ((trimmed.match(/\?/g) || []).length >= 2) return true;
  if (/\b(\w+)\s*,\s*\1\b/i.test(trimmed)) return true;
  if (/\b(so|in|and)\b.*\b\1\b.*\b\1\b/i.test(trimmed.toLowerCase())) return true;
  return false;
}

/** Unclear / incomplete / noise — do not show in Questions panel. */
export function isUnclearQuestion(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (GENERIC_LABEL.test(trimmed)) return true;
  if (NOISE.test(trimmed)) return true;
  if (WHISPER_JUNK.test(trimmed)) return true;
  if (hasSttRepetitionLoop(trimmed) && INTERVIEWER_CUE.test(stripSttRepetition(trimmed))) {
    return false;
  }
  if (looksGarbled(trimmed)) return true;
  if (isTruncated(trimmed)) return true;
  if (CANDIDATE_SPEECH.test(trimmed) && !trimmed.endsWith("?") && !INTERVIEWER_CUE.test(trimmed)) {
    return true;
  }

  const words = wordCount(trimmed);
  if (words < 3 && !trimmed.includes("?")) return true;
  if (trimmed.includes("?")) return trimmed.length < 10;
  if (INTERVIEWER_CUE.test(trimmed) && words >= 4) return false;
  if (words >= 28 && PROBLEM_STATEMENT.test(trimmed)) return false;
  if (
    trimmed.length >= 18 &&
    /\b(what|how|why|explain|describe|implement|write|design|difference)\b/i.test(trimmed)
  ) {
    return false;
  }
  // Short declarative scraps without question cues — usually unclear audio.
  return words < 6;
}

export function lexicalDiversity(text: string): number {
  const words = text
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z0-9]/g, ""))
    .filter(Boolean);
  if (words.length === 0) return 0;
  return new Set(words).size / words.length;
}

/** STT hallucination: the same phrase pasted many times in a row. */
function hasRepeatedContentWord(text: string): boolean {
  const counts = new Map<string, number>();
  for (const raw of text.toLowerCase().split(/\s+/)) {
    const w = raw.replace(/[^a-z0-9]/g, "");
    if (w.length < 5) continue;
    if (/^(would|could|should|there|their|about|which|question|interview|answer)$/.test(w)) continue;
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  for (const c of counts.values()) {
    if (c >= 3) return true;
  }
  return false;
}

export function hasLongPhraseRepetition(
  text: string,
  options?: { minPhraseWords?: number; minReps?: number },
): boolean {
  const minPhraseWords = options?.minPhraseWords ?? 3;
  const minReps = options?.minReps ?? 5;
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length < minPhraseWords * minReps) return false;
  const lower = words.map((w) => w.toLowerCase().replace(/[,.]/g, ""));
  for (let len = minPhraseWords; len <= 8; len++) {
    for (let start = 0; start <= lower.length - len * minReps; start++) {
      const phrase = lower.slice(start, start + len).join(" ");
      let pos = start;
      let reps = 0;
      while (pos + len <= lower.length) {
        if (lower.slice(pos, pos + len).join(" ") !== phrase) break;
        reps += 1;
        pos += len;
      }
      if (reps >= minReps) return true;
    }
  }
  return false;
}

/**
 * Meaningless transcript — spam loops, call quality noise, or text that is not an interview ask.
 * Used before Luna on the All User Questions dashboard.
 */
export function isMeaninglessQuestion(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (isDefinitelyNotQuestion(trimmed)) return true;
  if (isUnclearQuestion(trimmed)) return true;

  const stripped = stripSttRepetition(trimmed);
  if (!stripped) return true;
  if (CONNECTIVITY_NOISE.test(trimmed) || CONNECTIVITY_NOISE.test(stripped)) {
    const words = wordCount(trimmed);
    if (words < 16 || !INTERVIEWER_CUE.test(stripped)) return true;
  }
  if (hasSttRepetitionLoop(trimmed) || hasLongPhraseRepetition(trimmed) || hasLongPhraseRepetition(stripped)) {
    return true;
  }

  const words = wordCount(stripped);
  const diversity = lexicalDiversity(stripped);
  if (words >= 22 && diversity < 0.3) return true;
  if (words >= 36 && diversity < 0.38) return true;

  if (!trimmed.includes("?") && words >= 10 && words <= 22) {
    const cueHits = (stripped.match(/\b(what|how|why|explain|describe|implement|design|tell me)\b/gi) || [])
      .length;
    if (cueHits === 0 && !PROBLEM_STATEMENT.test(stripped)) return true;
  }

  if (hasRepeatedContentWord(stripped) && words >= 12) return true;
  if (/\b[a-z]+\s+was\s+a\s+[a-z]+\b.*\bwhy\s+you\s+use\b/i.test(stripped)) return true;

  // Two unrelated asks glued with broken grammar — common STT merge.
  if (
    words >= 14 &&
    (stripped.match(/\?/g) || []).length === 0 &&
    /\b(?:or|and)\s+(?:any|you|what|how)\b/i.test(stripped) &&
    !PROBLEM_STATEMENT.test(stripped)
  ) {
    const fragments = stripped.split(/\.\s+/).filter((p) => p.trim().length > 8);
    if (fragments.length >= 2 && !INTERVIEWER_CUE.test(fragments[0]!)) return true;
  }

  return false;
}

function isQuestionExtension(shorter: string, longer: string): boolean {
  const left = normalizeQuestionKey(shorter);
  const right = normalizeQuestionKey(longer);
  if (!left || !right || right.length <= left.length + 3) return false;
  if (right.startsWith(left) || right.includes(left)) return true;
  const leftWords = left.split(" ").filter(Boolean);
  const rightWords = right.split(" ").filter(Boolean);
  if (leftWords.length < 3 || rightWords.length <= leftWords.length) return false;
  const head = leftWords.slice(0, Math.min(4, leftWords.length)).join(" ");
  return right.startsWith(head) && rightWords.length >= leftWords.length + 2;
}

/** Same ask (exact / near-duplicate / extension). */
export function isSameQuestion(a: string, b: string): boolean {
  const left = canonicalQuestionKey(a);
  const right = canonicalQuestionKey(b);
  if (!left || !right) return false;
  if (left === right) return true;
  if (isQuestionExtension(left, right) || isQuestionExtension(right, left)) return true;
  if (left.includes(right) || right.includes(left)) {
    const ratio =
      Math.min(left.length, right.length) / Math.max(left.length, right.length);
    return ratio >= 0.72;
  }
  const prefixLen = Math.min(left.length, right.length, 48);
  if (prefixLen >= 28 && left.slice(0, prefixLen) === right.slice(0, prefixLen)) {
    return true;
  }
  const wordsA = new Set(left.split(" ").filter((w) => w.length > 2));
  const wordsB = new Set(right.split(" ").filter((w) => w.length > 2));
  if (wordsA.size < 4 || wordsB.size < 4) return false;
  let overlap = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) overlap += 1;
  }
  const jaccard = overlap / (wordsA.size + wordsB.size - overlap);
  return jaccard >= 0.7 && Math.abs(wordsA.size - wordsB.size) <= 8;
}

function preferQuestion(a: string, b: string): string {
  // Prefer clearer, more complete text.
  if (a.length !== b.length) return a.length >= b.length ? a : b;
  return a;
}

/** Collapse same-day repeats — keep the clearer wording of each ask. */
export function dedupeQuestionTexts(questions: string[]): string[] {
  const cleaned: string[] = [];
  for (const raw of questions) {
    const q = raw.trim();
    if (!q) continue;
    const dupIdx = cleaned.findIndex((existing) => isSameQuestion(existing, q));
    if (dupIdx >= 0) {
      cleaned[dupIdx] = preferQuestion(cleaned[dupIdx], q);
      continue;
    }
    cleaned.push(q);
  }
  return cleaned;
}

/** Drop unclear rows and collapse duplicates — keep best wording of each ask. */
export function cleanQuestionTexts(questions: string[]): string[] {
  return dedupeQuestionTexts(questions.filter((q) => q.trim() && !isUnclearQuestion(q.trim())));
}

type DayEntry = {
  id?: string;
  time?: string;
  question?: string;
  answer?: string;
  synced?: boolean;
};

type DaySession = {
  sessionId?: string;
  startedAt?: string;
  mode?: string;
  entries?: DayEntry[];
};

type DayFile = {
  date?: string;
  sessions?: DaySession[];
};

function dayEntryForStorage(entry: DayEntry, question: string): DayEntry {
  return {
    id: entry.id,
    time: entry.time,
    question,
    synced: entry.synced,
  };
}

/**
 * Clean full day JSON string before DB upsert.
 * Removes unclear questions and merges near-duplicates across sessions.
 * Entries with a real answer are kept even if the Q text is borderline.
 * Answers are used only for merge heuristics — not written to the DB blob.
 */
export function cleanDayQuestionJson(questionJson: string): string {
  let parsed: DayFile;
  try {
    parsed = JSON.parse(questionJson) as DayFile;
  } catch {
    return questionJson;
  }

  if (!Array.isArray(parsed.sessions)) return questionJson;

  type Ranked = {
    sessionIndex: number;
    entry: DayEntry;
    question: string;
    hasAnswer: boolean;
  };

  const ranked: Ranked[] = [];
  parsed.sessions.forEach((session, sessionIndex) => {
    for (const entry of session.entries ?? []) {
      const question = entry.question?.trim() ?? "";
      if (!question) continue;
      const hasAnswer = Boolean(entry.answer?.trim());
      if (!hasAnswer && isUnclearQuestion(question)) continue;
      // Even with an answer, skip pure noise / hallucinations.
      if (GENERIC_LABEL.test(question) || NOISE.test(question) || WHISPER_JUNK.test(question)) {
        continue;
      }
      ranked.push({ sessionIndex, entry, question, hasAnswer });
    }
  });

  const kept: Ranked[] = [];
  for (const item of ranked) {
    const dupIdx = kept.findIndex((existing) =>
      isSameQuestion(existing.question, item.question),
    );
    if (dupIdx < 0) {
      kept.push(item);
      continue;
    }
    const prev = kept[dupIdx];
    const takeNew =
      (item.hasAnswer && !prev.hasAnswer) ||
      (item.hasAnswer === prev.hasAnswer &&
        preferQuestion(prev.question, item.question) === item.question);
    if (takeNew) {
      const mergedAnswer = item.entry.answer?.trim() || prev.entry.answer || "";
      kept[dupIdx] = {
        ...item,
        entry: {
          ...item.entry,
          question: preferQuestion(prev.question, item.question),
          answer: mergedAnswer,
        },
        question: preferQuestion(prev.question, item.question),
        hasAnswer: Boolean(mergedAnswer.trim()),
      };
    } else if (item.hasAnswer && !prev.entry.answer?.trim()) {
      kept[dupIdx] = {
        ...prev,
        entry: { ...prev.entry, answer: item.entry.answer },
        hasAnswer: true,
      };
    }
  }

  const bySession = new Map<number, DayEntry[]>();
  for (const item of kept) {
    const list = bySession.get(item.sessionIndex) ?? [];
    list.push(dayEntryForStorage(item.entry, item.question));
    bySession.set(item.sessionIndex, list);
  }

  const sessions = parsed.sessions
    .map((session, index) => {
      const entries = bySession.get(index) ?? [];
      if (!entries.length) return null;
      return { ...session, entries };
    })
    .filter(Boolean);

  return JSON.stringify({ ...parsed, sessions });
}

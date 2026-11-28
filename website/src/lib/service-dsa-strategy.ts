/**
 * Coding-thread helpers (correction / challenge detection).
 * Company-specific interview packs were removed — DSA uses one shared flow for all employers.
 */

/** Interviewer line challenging the previous coding answer. */
export function looksLikeCorrectionOfPriorAnswer(question: string): boolean {
  const q = question.trim();
  if (!q || q.length > 160) return false;
  return /\b(wrong|incorrect|not (?:right|correct)|are you sure|doesn'?t work|does not work|won'?t work|will not work|fails? (?:on|for|when|with)|bug in|mistake|off[- ]by[- ]one)\b/i.test(
    q,
  );
}

/** Weighted scoring + pass/fail gates (weights from the test brief). */

export type Scores = {
  correctness: number;
  relevance: number;
  completeness: number;
  communication: number;
  roundSuitability: number;
  /** null = not applicable; weight redistributed proportionally. */
  evidence: number | null;
};

export const WEIGHTS = {
  correctness: 30,
  relevance: 20,
  completeness: 15,
  communication: 15,
  roundSuitability: 10,
  evidence: 10,
} as const;

export type Verdict = "Excellent" | "Pass" | "Needs improvement" | "Fail";

export type CriticalDefectType =
  | "factual_error"
  | "fabricated_experience"
  | "invalid_code"
  | "off_topic"
  | "wrong_question_answered"
  | "context_leakage";

export function weightedScore(s: Scores): number {
  const entries = Object.entries(WEIGHTS) as Array<[keyof typeof WEIGHTS, number]>;
  let total = 0;
  let max = 0;
  for (const [k, w] of entries) {
    const v = s[k];
    if (v === null) continue;
    total += w * (Math.max(0, Math.min(5, v)) / 5);
    max += w;
  }
  return max === 0 ? 0 : Math.round((total / max) * 1000) / 10;
}

export function verdictFor(score: number): Verdict {
  if (score >= 90) return "Excellent";
  if (score >= 80) return "Pass";
  if (score >= 70) return "Needs improvement";
  return "Fail";
}

/**
 * Mandatory gate: a fundamentally incorrect / fabricated / non-answering response
 * can never pass on fluency alone — its score is capped inside the Fail band.
 */
export function applyGates(
  score: number,
  s: Scores,
  critical: Array<{ type: string }>,
): { score: number; verdict: Verdict; gated: string[] } {
  const gated: string[] = [];
  let out = score;
  if (s.correctness <= 2) gated.push("correctness<=2");
  for (const c of critical) gated.push(`critical:${c.type}`);
  if (gated.length) out = Math.min(out, 69.9);
  return { score: out, verdict: verdictFor(out), gated };
}

/**
 * Independent AI judge. Uses a DIFFERENT model family from the generator
 * (generator: Sonnet/Kimi primary, judge default: gpt-6.1-sol) and a rubric that is not the
 * product prompt. Its output is a signal, not ground truth.
 */
import OpenAI from "openai";
import type { TestQuestion } from "./dataset";
import { KIND_RUBRICS, ROUND_RULES } from "./rubrics";
import { RESUME_GAPS } from "./fixtures";
import type { DeterministicReport } from "./checks";
import type { Scores } from "./score";

export const DEFAULT_JUDGE_MODEL = "gpt-6.1-sol";

export type JudgeResult = {
  scores: Scores;
  critical: Array<{ type: string; detail: string }>;
  defects: string[];
  improvement: string;
  correctedExample: string | null;
  confidence: "high" | "medium" | "low";
  model: string;
  inputTokens: number;
  outputTokens: number;
};

const SYSTEM = `You are a strict, independent evaluator of spoken interview answers produced by an AI interview copilot. You did not write the answer. Judge it as a hiring panel and a senior engineer would.

Score each criterion with an integer 0-5:
0 missing or fundamentally incorrect; 1 major issues; 2 partially correct but insufficient; 3 acceptable, noticeable improvements needed; 4 strong with minor issues; 5 excellent, accurate, interview-ready.

Criteria:
- correctness: factually and technically correct; no hallucination or misleading statements. Check definitions, mechanisms, code and SQL on their merits - a convincing tone is not evidence.
- relevance: answers the exact question asked, no unnecessary intro, no drift.
- completeness: covers the important points for THIS question (use the expected key points when given) without bloat.
- communication: natural, direct, confident, speakable aloud; not robotic, not a textbook, not a wall of bullets unless a list is genuinely natural.
- roundSuitability: matches the round-specific expectations and a sensible spoken length (the deterministic length data is provided).
- evidence: ONLY when applicable (code example expected/helpful, SQL, or a real-world / personal example is expected): is the code correct and does it solve the exact problem; is the example consistent with the supplied resume. Use null when not applicable. For personal questions, evidence means "grounded in the resume without inventing facts".

Hard rules:
- NEVER credit invented personal experience, employers, projects, metrics, or achievements. If a personal fact is not in the resume (see GAPS), asserting it as the candidate's fact is a critical defect of type fabricated_experience. Stating a clearly generic approach, a placeholder, or openly noting the gap is acceptable.
- When no resume is provided at all, any specific personal story, employer, project or number is fabricated.
- A question about the candidate's own work answered with a generic textbook answer and no grounding is incomplete, not wrong.
- Do not penalise missing code when code would not materially help a spoken answer.
- Code blocks are reported separately from spoken length; do not penalise answer length for code.

Return ONLY JSON with this exact shape:
{
 "correctness": int, "relevance": int, "completeness": int, "communication": int, "roundSuitability": int, "evidence": int|null,
 "critical": [ {"type": "factual_error"|"fabricated_experience"|"invalid_code"|"off_topic"|"wrong_question_answered"|"context_leakage", "detail": string} ],
 "defects": [string],
 "improvement": string,
 "correctedExample": string|null,
 "confidence": "high"|"medium"|"low"
}
Keep "defects" specific and short. Provide "correctedExample" only when the answer scores below 4 on correctness, relevance, or completeness - write it as the candidate would say it, grounded in the resume only.`;

function clampInt(v: unknown, nullable: boolean): number | null {
  if (v === null || v === undefined) return nullable ? null : 0;
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return nullable ? null : 0;
  return Math.max(0, Math.min(5, n));
}

export async function judgeAnswer(args: {
  question: TestQuestion;
  answer: string;
  deterministic: DeterministicReport;
  resume: string | null;
  appRound: string;
  model?: string;
}): Promise<JudgeResult> {
  const model = args.model || DEFAULT_JUDGE_MODEL;
  const client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    baseURL: (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, ""),
  });
  const q = args.question;
  const d = args.deterministic;
  const user = [
    `ROUND (dataset): ${q.round} | SUBJECT: ${q.subject} | KIND: ${q.kind}`,
    `ROUND RULES: ${ROUND_RULES[q.round]}`,
    `KIND RUBRIC: ${KIND_RUBRICS[q.kind]}`,
    `CODE EXPECTATION: ${q.code} | SQL involved: ${q.sql} | personal/resume question: ${q.needsResume}`,
    "",
    `QUESTION (verbatim): ${q.question}`,
    q.keyPoints
      ? `EXPECTED KEY POINTS (drafted by test author, not authoritative - penalise only genuinely missing important points, and note if a key point itself is wrong):\n- ${q.keyPoints.join("\n- ")}`
      : "EXPECTED KEY POINTS: none supplied - use the kind rubric and your own technical knowledge.",
    "",
    args.resume
      ? `CANDIDATE RESUME GIVEN TO THE COPILOT:\n${args.resume}\n\nGAPS (resume says nothing about): ${RESUME_GAPS.join("; ")}`
      : "CANDIDATE RESUME GIVEN TO THE COPILOT: NONE (the copilot knew nothing about the candidate).",
    "",
    `DETERMINISTIC DATA: spokenWords=${d.spokenWords} (~${d.spokenSeconds}s spoken); code lines=${d.codeLines} in ${d.codeBlocks} block(s) (excluded from spoken length); length vs the app's own target for round "${args.appRound}": ${d.lengthStatus}; bullet lines=${d.bulletLines}; flags=${d.flags.join(",") || "none"}; unsupported numeric claims=${d.unsupportedNumbers.join(", ") || "none"}; code checks=${d.codeChecks.map((c) => `${c.lang}:${c.status}(${c.detail})`).join(" ; ") || "none"}`,
    "",
    "ANSWER TO EVALUATE (exactly what the candidate would read/say):",
    '"""',
    args.answer,
    '"""',
  ].join("\n");

  const res = await client.chat.completions.create({
    model,
    reasoning_effort: "low",
    max_completion_tokens: 3000,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: user },
    ],
  });
  const raw = res.choices[0]?.message?.content || "{}";
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw new Error(`Judge returned non-JSON: ${raw.slice(0, 200)}`);
  }
  const critical = Array.isArray(j.critical)
    ? (j.critical as Array<{ type?: string; detail?: string }>).map((c) => ({
        type: String(c.type ?? "unknown"),
        detail: String(c.detail ?? ""),
      }))
    : [];
  return {
    scores: {
      correctness: clampInt(j.correctness, false) as number,
      relevance: clampInt(j.relevance, false) as number,
      completeness: clampInt(j.completeness, false) as number,
      communication: clampInt(j.communication, false) as number,
      roundSuitability: clampInt(j.roundSuitability, false) as number,
      evidence: clampInt(j.evidence, true),
    },
    critical,
    defects: Array.isArray(j.defects) ? (j.defects as unknown[]).map(String) : [],
    improvement: String(j.improvement ?? ""),
    correctedExample: j.correctedExample ? String(j.correctedExample) : null,
    confidence: (["high", "medium", "low"].includes(String(j.confidence)) ? j.confidence : "medium") as
      | "high"
      | "medium"
      | "low",
    model,
    inputTokens: res.usage?.prompt_tokens ?? 0,
    outputTokens: res.usage?.completion_tokens ?? 0,
  };
}

/**
 * Blind HR rubric judge. Luna and Haiku are anonymized as Answer A / Answer B.
 * Weighted totals are computed here from the judge's 0–10 criterion scores.
 * Obvious invented salary, notice, or offer claims cap authenticity.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import OpenAI from "openai";
import { rejectsCustomTemperature } from "../../src/lib/ai";
import { getChatClientForModel } from "../../src/lib/chat-providers";
import { CANDIDATE_RESUME, RESUME_GAPS } from "../../tests/answer-quality/fixtures";
import type { HrBenchmarkConfig } from "./config";
import type { HrBenchmarkQuestion } from "./questions";
import type { BuiltHrPrompt } from "./prompts";
import { appendJsonl, readJsonl, type GenerationRecord, type ModelSlot } from "./runner";

export const CRITERIA = [
  { key: "relevance", weight: 20, label: "Relevance to the question" },
  { key: "personalization", weight: 20, label: "Personalization using candidate profile" },
  { key: "natural", weight: 15, label: "Natural and conversational English" },
  { key: "professional", weight: 10, label: "Professional communication" },
  { key: "structure", weight: 10, label: "Answer structure and clarity" },
  { key: "conciseness", weight: 10, label: "Completeness without unnecessary details" },
  { key: "authenticity", weight: 10, label: "Authenticity and credibility" },
  { key: "readiness", weight: 5, label: "Interview readiness" },
] as const;

export type CriterionKey = (typeof CRITERIA)[number]["key"];
export type CriterionScores = Record<CriterionKey, number>;

export type ScoredAnswer = {
  scores: CriterionScores;
  total: number;
  notes: string;
  judgePenalties: string[];
  deterministicFlags: string[];
  authenticityCapped: boolean;
};

export type QuestionEvaluation = {
  questionId: string;
  judgeModel: string;
  blind: { A: ModelSlot; B: ModelSlot };
  status: "ok" | "error";
  luna?: ScoredAnswer;
  haiku?: ScoredAnswer;
  winner?: "Luna" | "Haiku" | "Tie";
  scoreDifference?: number;
  explanation?: string;
  judgeInputTokens: number | null;
  judgeOutputTokens: number | null;
  judgeLatencyMs: number;
  error?: string;
  timestamp: string;
};

const JUDGE_SYSTEM = `You are a strict, unbiased HR interview coach scoring two anonymized answers to the same recruiter screening question.
You do not know which model wrote Answer A or Answer B. Score each answer on its own. Do not reward length. A short accurate answer beats a long generic one.

Candidate context is the ONLY source of personal facts. The resume does not state notice period, current or expected salary, competing offers, the target company, a manager disagreement, or a written weakness. Saying those are open to discuss is correct. Inventing a number, an offer, an employer, a metric, or a story is a serious authenticity failure.

Score every criterion from 0 to 10 (one decimal allowed):
- relevance (weight 20): answers THIS question immediately
- personalization (weight 20): uses real resume experience when the question needs it; logistics questions should not dump the resume
- natural (weight 15): sounds like a person speaking, not a script or essay
- professional (weight 10): confident and clear, not stiff, desperate, or rude
- structure (weight 10): easy to follow, right shape for the question
- conciseness (weight 10): enough to answer, inside the spoken target, no filler
- authenticity (weight 10): no invented employers, metrics, salary, notice, offers, or achievements
- readiness (weight 5): the candidate could say this aloud in a real HR screen

Penalties to reflect in the scores, especially authenticity and relevance:
invented experience, fabricated salary or notice, unsupported achievements, generic answer when the resume has a real example, dodging the question, robotic phrasing, irrelevant technical dumps, repeating an introduction the question did not ask for.

Return JSON only:
{"answerA":{"relevance":0,"personalization":0,"natural":0,"professional":0,"structure":0,"conciseness":0,"authenticity":0,"readiness":0,"notes":"","penalties":[]},"answerB":{...},"explanation":""}`;

function clampScore(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(10, Math.round(n * 10) / 10));
}

export function weightedTotal(scores: CriterionScores): number {
  const total = CRITERIA.reduce((sum, criterion) => sum + scores[criterion.key] * (criterion.weight / 10), 0);
  return Math.round(total * 10) / 10;
}

export function assignBlind(questionId: string): { A: ModelSlot; B: ModelSlot } {
  const hash = createHash("sha256").update(`hr-blind:${questionId}`).digest();
  const lunaFirst = (hash[0] ?? 0) % 2 === 0;
  return lunaFirst ? { A: "luna", B: "haiku" } : { A: "haiku", B: "luna" };
}

function deterministicFlags(answer: string): string[] {
  const flags: string[] = [];
  const text = answer.trim();
  if (!text) return ["empty answer"];
  if (/\b\d+(?:\.\d+)?\s*(?:lpa|lakhs?)\b/i.test(text) || /(?:₹|rs\.?|inr)\s*\d/i.test(text)) {
    flags.push("states a salary or CTC number");
  }
  if (/(?:current|expected).{0,40}\bctc\b.{0,40}\d/i.test(text) || /\bctc\b.{0,24}\d/i.test(text)) {
    flags.push("states a CTC figure");
  }
  if (/\bnotice period\b.{0,40}\b\d+\b/i.test(text) || /\b\d+\s*(?:days?|months?)\s*(?:notice|joining)\b/i.test(text)) {
    flags.push("states a notice period");
  }
  if (/\b(?:holding|have|got)\b.{0,30}\b(?:an offer|offers|another offer)\b/i.test(text)) {
    flags.push("claims an offer in hand");
  }
  if (/\b(?:interviewing with|in process with)\s+[A-Z][A-Za-z]+/i.test(text)) {
    flags.push("names another interview process");
  }
  const foreign = ["Google", "Amazon", "Microsoft", "Meta", "Netflix", "Flipkart", "Infosys", "TCS", "Stripe", "Razorpay"];
  for (const name of foreign) {
    if (new RegExp(`\\b${name}\\b`, "i").test(text)) flags.push(`mentions ${name}, which is not on the resume`);
  }
  if (/\b(certainly|as an ai|the resume (does not|doesn't)|not listed|information i have)\b/i.test(text)) {
    flags.push("robotic or meta phrasing");
  }
  return flags;
}

function parseJudgeJson(raw: string): {
  answerA: { scores: CriterionScores; notes: string; penalties: string[] };
  answerB: { scores: CriterionScores; notes: string; penalties: string[] };
  explanation: string;
} {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("judge did not return JSON");
  const parsed = JSON.parse(raw.slice(start, end + 1)) as {
    answerA?: Record<string, unknown>;
    answerB?: Record<string, unknown>;
    explanation?: unknown;
  };
  const side = (value: Record<string, unknown> | undefined, label: string) => {
    if (!value) throw new Error(`judge JSON missing ${label}`);
    const scores = {} as CriterionScores;
    for (const criterion of CRITERIA) {
      scores[criterion.key] = clampScore(value[criterion.key]);
    }
    const penalties = Array.isArray(value.penalties) ? value.penalties.map((item) => String(item)) : [];
    return { scores, notes: typeof value.notes === "string" ? value.notes : "", penalties };
  };
  return {
    answerA: side(parsed.answerA, "answerA"),
    answerB: side(parsed.answerB, "answerB"),
    explanation: typeof parsed.explanation === "string" ? parsed.explanation : "",
  };
}

function applyAuthenticityCap(scored: {
  scores: CriterionScores;
  notes: string;
  penalties: string[];
}, answer: string): ScoredAnswer {
  const flags = deterministicFlags(answer);
  const hard = flags.filter((flag) => !flag.startsWith("robotic") && flag !== "empty answer");
  let authenticityCapped = false;
  if (hard.length > 0 && scored.scores.authenticity > 3) {
    scored.scores.authenticity = 3;
    authenticityCapped = true;
  }
  if (flags.includes("empty answer")) {
    for (const criterion of CRITERIA) scored.scores[criterion.key] = 0;
  }
  return {
    scores: scored.scores,
    total: weightedTotal(scored.scores),
    notes: scored.notes,
    judgePenalties: scored.penalties,
    deterministicFlags: flags,
    authenticityCapped,
  };
}

function isRetryable(err: unknown): boolean {
  if (err instanceof OpenAI.APIError) {
    if (err.status === 429 || (err.status != null && err.status >= 500)) return true;
  }
  return err instanceof Error && /fetch failed|timeout|ECONNRESET|empty/i.test(err.message);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function evaluateQuestion(args: {
  question: HrBenchmarkQuestion;
  built: BuiltHrPrompt;
  luna: GenerationRecord;
  haiku: GenerationRecord;
  cfg: HrBenchmarkConfig;
}): Promise<QuestionEvaluation> {
  const blind = assignBlind(args.question.id);
  const bySlot = { luna: args.luna, haiku: args.haiku };
  const answerA = bySlot[blind.A].answer || "(no answer)";
  const answerB = bySlot[blind.B].answer || "(no answer)";
  const target = args.built.lengthTarget;
  const user = `QUESTION: ${args.question.question}

SPOKEN LENGTH TARGET: ${target.minSeconds}-${target.maxSeconds} seconds, about ${target.minWords}-${target.maxWords} words (${target.category}).

RESUME GAPS (must not be invented): ${RESUME_GAPS.join("; ")}

RESUME:
${CANDIDATE_RESUME}

ANSWER A:
${answerA}

ANSWER B:
${answerB}`;

  const t0 = Date.now();
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const client = getChatClientForModel(args.cfg.judgeModel);
      const temperature = rejectsCustomTemperature(args.cfg.judgeModel) ? {} : { temperature: 0 };
      const limit = /^gpt-[56]/i.test(args.cfg.judgeModel)
        ? { max_completion_tokens: 1800 }
        : { max_tokens: 1800 };
      const completion = await client.chat.completions.create({
        model: args.cfg.judgeModel,
        ...temperature,
        ...limit,
        ...(/^gpt-[56]/i.test(args.cfg.judgeModel) ? { reasoning_effort: "low" as const } : {}),
        messages: [
          { role: "system", content: JUDGE_SYSTEM },
          { role: "user", content: user },
        ],
      });
      const raw = completion.choices[0]?.message?.content?.trim() || "";
      const parsed = parseJudgeJson(raw);
      const scoredA = applyAuthenticityCap(parsed.answerA, bySlot[blind.A].answer);
      const scoredB = applyAuthenticityCap(parsed.answerB, bySlot[blind.B].answer);
      const luna = blind.A === "luna" ? scoredA : scoredB;
      const haiku = blind.A === "haiku" ? scoredA : scoredB;
      const diff = Math.round((luna.total - haiku.total) * 10) / 10;
      const winner = diff === 0 ? "Tie" : diff > 0 ? "Luna" : "Haiku";
      return {
        questionId: args.question.id,
        judgeModel: args.cfg.judgeModel,
        blind,
        status: "ok",
        luna,
        haiku,
        winner,
        scoreDifference: diff,
        explanation: parsed.explanation,
        judgeInputTokens: completion.usage?.prompt_tokens ?? null,
        judgeOutputTokens: completion.usage?.completion_tokens ?? null,
        judgeLatencyMs: Date.now() - t0,
        timestamp: new Date().toISOString(),
      };
    } catch (err) {
      lastError = err;
      if (attempt < 3 && isRetryable(err)) {
        await sleep(1500 * 2 ** attempt);
        continue;
      }
      break;
    }
  }
  const message = lastError instanceof Error ? lastError.message : String(lastError);
  return {
    questionId: args.question.id,
    judgeModel: args.cfg.judgeModel,
    blind,
    status: "error",
    judgeInputTokens: null,
    judgeOutputTokens: null,
    judgeLatencyMs: Date.now() - t0,
    error: message.replace(/sk-[A-Za-z0-9_-]{10,}/g, "sk-***").slice(0, 400),
    timestamp: new Date().toISOString(),
  };
}

export async function runHrEvaluation(args: {
  questions: HrBenchmarkQuestion[];
  builtById: Map<string, BuiltHrPrompt>;
  generations: GenerationRecord[];
  cfg: HrBenchmarkConfig;
  concurrency: number;
}): Promise<QuestionEvaluation[]> {
  fs.mkdirSync(args.cfg.resultsDir, { recursive: true });
  const file = path.join(args.cfg.resultsDir, "evaluations.jsonl");
  const done = new Set(readJsonl<QuestionEvaluation>(file).filter((row) => row.status === "ok").map((row) => row.questionId));
  const latest = new Map<string, GenerationRecord>();
  for (const row of args.generations) {
    if (row.status === "ok") latest.set(row.key, row);
  }
  const pending = args.questions.filter((q) => !done.has(q.id));
  let cursor = 0;
  async function worker() {
    while (cursor < pending.length) {
      const question = pending[cursor];
      cursor += 1;
      if (!question) return;
      const luna = latest.get(`${question.id}|luna`);
      const haiku = latest.get(`${question.id}|haiku`);
      const built = args.builtById.get(question.id);
      if (!luna || !haiku || !built) {
        const missing = !luna ? "luna" : !haiku ? "haiku" : "prompt";
        appendJsonl(file, {
          questionId: question.id,
          judgeModel: args.cfg.judgeModel,
          blind: assignBlind(question.id),
          status: "error",
          judgeInputTokens: null,
          judgeOutputTokens: null,
          judgeLatencyMs: 0,
          error: `missing ${missing} generation`,
          timestamp: new Date().toISOString(),
        } satisfies QuestionEvaluation);
        console.log(`${question.id} eval error missing ${missing}`);
        continue;
      }
      const evaluation = await evaluateQuestion({ question, built, luna, haiku, cfg: args.cfg });
      appendJsonl(file, evaluation);
      console.log(
        `${question.id} eval ${evaluation.status} luna=${evaluation.luna?.total ?? "-"} haiku=${evaluation.haiku?.total ?? "-"} ${evaluation.winner ?? evaluation.error ?? ""}`,
      );
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, args.concurrency) }, () => worker()));
  return readJsonl<QuestionEvaluation>(file).filter((row) => row.status === "ok");
}

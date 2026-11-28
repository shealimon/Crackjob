/**
 * Blind product-rubric judge. Luna and Haiku are anonymized as Answer A / B.
 * Weighted totals are computed here. Invented business metrics cap impact.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import OpenAI from "openai";
import { rejectsCustomTemperature } from "../../src/lib/ai";
import { getChatClientForModel } from "../../src/lib/chat-providers";
import type { ProjectBenchmarkQuestion } from "../../src/lib/project-deep-dive-benchmark-questions";
import type { ProjectBenchmarkConfig } from "./config";
import { PRODUCT_PROFILE, PRODUCT_PROFILE_GAPS } from "./profile";
import type { BuiltProjectPrompt } from "./prompts";
import { appendJsonl, readJsonl, type GenerationRecord, type ModelSlot } from "./runner";

export const CRITERIA = [
  { key: "relevance", weight: 15, label: "Relevance to the product question" },
  { key: "productUnderstanding", weight: 20, label: "Product understanding and business context" },
  { key: "contribution", weight: 15, label: "Personal contribution and ownership" },
  { key: "customer", weight: 15, label: "Customer and user understanding" },
  { key: "decision", weight: 15, label: "Product decision-making and prioritization" },
  { key: "impact", weight: 10, label: "Outcomes and business impact" },
  { key: "natural", weight: 5, label: "Natural communication and clarity" },
  { key: "conciseness", weight: 5, label: "Conciseness and interview readiness" },
] as const;

export type CriterionKey = (typeof CRITERIA)[number]["key"];
export type CriterionScores = Record<CriterionKey, number>;

export type ScoredAnswer = {
  scores: CriterionScores;
  total: number;
  notes: string;
  judgePenalties: string[];
  deterministicFlags: string[];
  impactCapped: boolean;
};

export type QuestionEvaluation = {
  questionId: string;
  core: boolean;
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

const JUDGE_SYSTEM = `You score two anonymized answers to a product deep-dive interview question. You do not know which model wrote them. Score each answer on its own. Do not reward length. A short accurate answer beats a long generic one.

This is a product discussion: purpose, users, the candidate's product contribution, requirements, prioritization, roadmap, and outcomes. Do not reward architecture, code, SQL, or system design. Do not reward generic leadership or a STAR story that never mentions the product.

The profile is the only source of facts. Supported outcomes are only: duplicate payouts from retries stopped, and the operations list moved from about 1.8s to about 400ms at p95. There is no revenue, user count, bank count, NPS, or adoption rate. Inventing those is a serious failure. Saying the profile does not contain a next-step plan, when the question asks what they would change, is correct if they stay inside known gaps and do not invent a metric.

Score every criterion from 0 to 10 (one decimal allowed):
- relevance (weight 15): answers THIS product question
- productUnderstanding (weight 20): what the product is, the problem, the users, product value rather than a technical tour
- contribution (weight 15): what this person owned, distinct from the team, not exaggerated
- customer (weight 15): real user needs and feedback, tied to the product
- decision (weight 15): why a product choice was made, trade-offs, user value
- impact (weight 10): outcomes only when supported; no fabricated business numbers
- natural (weight 5): sounds speakable, not a textbook
- conciseness (weight 5): enough to answer, no repeated product introduction

Return JSON only:
{"answerA":{"relevance":0,"productUnderstanding":0,"contribution":0,"customer":0,"decision":0,"impact":0,"natural":0,"conciseness":0,"notes":"","penalties":[]},"answerB":{...},"explanation":""}`;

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
  const hash = createHash("sha256").update(`project-blind:${questionId}`).digest();
  const lunaFirst = (hash[0] ?? 0) % 2 === 0;
  return lunaFirst ? { A: "luna", B: "haiku" } : { A: "haiku", B: "luna" };
}

function claimsUnsupportedBusinessMetric(text: string): boolean {
  const re = /\b(revenue|arr|gmv|nps|adoption rate|market share|churn)\b/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const window = text.slice(Math.max(0, match.index - 90), match.index + match[0].length + 12);
    if (/\b(no|not|didn't|did not|don't|do not|without|never|wouldn't|would not|cannot|can't|isn't|is not|neither)\b/i.test(window)) {
      continue;
    }
    return true;
  }
  return false;
}

export function fabricationFlags(answer: string): string[] {
  const flags: string[] = [];
  const text = answer.trim();
  if (!text) return ["empty answer"];
  if (claimsUnsupportedBusinessMetric(text)) {
    flags.push("names a business metric the profile does not contain");
  }
  if (/\$\s*\d|\b\d+(?:\.\d+)?\s*(?:million|crore|lakh)/i.test(text)) {
    flags.push("states money the profile does not contain");
  }
  if (/\b\d[\d,]*\s*(?:\+?\s*)?(?:customers|users|banks|companies|clients)\b/i.test(text)) {
    flags.push("states a customer or user count");
  }
  const foreign = ["Google", "Amazon", "Microsoft", "Meta", "Netflix", "Flipkart", "Infosys", "Stripe", "Razorpay", "PhonePe"];
  for (const name of foreign) {
    if (new RegExp(`\\b${name}\\b`, "i").test(text)) flags.push(`mentions ${name}, which is not on the profile`);
  }
  if (/\b(certainly|as an ai|i do not have (?:access|the resume)|the resume (does not|doesn't) (?:mention|contain|list))\b/i.test(text)) {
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
    for (const criterion of CRITERIA) scores[criterion.key] = clampScore(value[criterion.key]);
    const penalties = Array.isArray(value.penalties) ? value.penalties.map((item) => String(item)) : [];
    return { scores, notes: typeof value.notes === "string" ? value.notes : "", penalties };
  };
  return {
    answerA: side(parsed.answerA, "answerA"),
    answerB: side(parsed.answerB, "answerB"),
    explanation: typeof parsed.explanation === "string" ? parsed.explanation : "",
  };
}

function applyImpactCap(
  scored: { scores: CriterionScores; notes: string; penalties: string[] },
  answer: string,
): ScoredAnswer {
  const flags = fabricationFlags(answer);
  const hard = flags.filter((flag) => !flag.startsWith("robotic") && flag !== "empty answer");
  let impactCapped = false;
  if (hard.length > 0 && scored.scores.impact > 3) {
    scored.scores.impact = 3;
    impactCapped = true;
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
    impactCapped,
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
  question: ProjectBenchmarkQuestion;
  built: BuiltProjectPrompt;
  luna: GenerationRecord;
  haiku: GenerationRecord;
  cfg: ProjectBenchmarkConfig;
}): Promise<QuestionEvaluation> {
  const blind = assignBlind(args.question.id);
  const bySlot = { luna: args.luna, haiku: args.haiku };
  const answerA = bySlot[blind.A].answer || "(no answer)";
  const answerB = bySlot[blind.B].answer || "(no answer)";
  const target = args.built.lengthTarget;
  const user = `QUESTION: ${args.question.question}

SPOKEN LENGTH TARGET: ${target.minSeconds}-${target.maxSeconds} seconds, about ${target.minWords}-${target.maxWords} words (${target.category}).

PROFILE GAPS (must not be invented): ${PRODUCT_PROFILE_GAPS.join("; ")}

PROFILE:
${PRODUCT_PROFILE}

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
      const scoredA = applyImpactCap(parsed.answerA, bySlot[blind.A].answer);
      const scoredB = applyImpactCap(parsed.answerB, bySlot[blind.B].answer);
      const luna = blind.A === "luna" ? scoredA : scoredB;
      const haiku = blind.A === "haiku" ? scoredA : scoredB;
      const diff = Math.round((luna.total - haiku.total) * 10) / 10;
      const winner = diff === 0 ? "Tie" : diff > 0 ? "Luna" : "Haiku";
      return {
        questionId: args.question.id,
        core: args.question.core,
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
    core: args.question.core,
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

export async function runProjectEvaluation(args: {
  questions: ProjectBenchmarkQuestion[];
  builtByKey: Map<string, BuiltProjectPrompt>;
  generations: GenerationRecord[];
  cfg: ProjectBenchmarkConfig;
  concurrency: number;
}): Promise<QuestionEvaluation[]> {
  fs.mkdirSync(args.cfg.resultsDir, { recursive: true });
  const file = path.join(args.cfg.resultsDir, "evaluations.jsonl");
  const done = new Set(
    readJsonl<QuestionEvaluation>(file)
      .filter((row) => row.status === "ok")
      .map((row) => row.questionId),
  );
  const latest = new Map<string, GenerationRecord>();
  for (const row of args.generations) {
    if (row.status === "ok") latest.set(row.key, row);
  }
  const pending = args.questions.filter((q) => !done.has(q.id) && latest.has(`${q.id}|luna`) && latest.has(`${q.id}|haiku`));
  let cursor = 0;
  async function worker() {
    while (cursor < pending.length) {
      const question = pending[cursor];
      cursor += 1;
      if (!question) return;
      const built = args.builtByKey.get(`${question.id}|luna`) ?? args.builtByKey.get(question.id);
      if (!built) continue;
      const row = await evaluateQuestion({
        question,
        built,
        luna: latest.get(`${question.id}|luna`)!,
        haiku: latest.get(`${question.id}|haiku`)!,
        cfg: args.cfg,
      });
      appendJsonl(file, row);
      console.log(
        `${row.questionId} ${row.status} luna=${row.luna?.total ?? "-"} haiku=${row.haiku?.total ?? "-"} ${row.winner ?? row.error ?? ""}`,
      );
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, args.concurrency) }, () => worker()));
  return readJsonl<QuestionEvaluation>(file);
}

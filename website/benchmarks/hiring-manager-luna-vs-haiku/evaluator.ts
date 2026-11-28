/**
 * Blind hiring-manager rubric. Luna and Haiku are anonymized as Answer A / B.
 * Weighted totals are computed here. Unsupported product claims cap experience.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import OpenAI from "openai";
import { rejectsCustomTemperature } from "../../src/lib/ai";
import { getChatClientForModel } from "../../src/lib/chat-providers";
import type { HiringManagerBenchmarkQuestion } from "../../src/lib/hiring-manager-benchmark-questions";
import type { HiringManagerBenchmarkConfig } from "./config";
import { HIRING_MANAGER_PROFILE, HIRING_MANAGER_PROFILE_GAPS } from "./profile";
import type { BuiltHiringManagerPrompt } from "./prompts";
import { appendJsonl, readJsonl, type GenerationRecord, type ModelSlot } from "./runner";

export const CRITERIA = [
  { key: "relevance", weight: 15, label: "Relevance to the Hiring Manager question" },
  { key: "product", weight: 20, label: "Product and business understanding" },
  { key: "ownership", weight: 15, label: "Ownership and accountability" },
  { key: "decision", weight: 15, label: "Decision-making and prioritization" },
  { key: "stakeholders", weight: 15, label: "Customer and stakeholder understanding" },
  { key: "experience", weight: 10, label: "Experience-based personalization" },
  { key: "natural", weight: 5, label: "Natural and professional communication" },
  { key: "conciseness", weight: 5, label: "Completeness and conciseness" },
] as const;

export type CriterionKey = (typeof CRITERIA)[number]["key"];
export type CriterionScores = Record<CriterionKey, number>;

export type ScoredAnswer = {
  scores: CriterionScores;
  total: number;
  notes: string;
  judgePenalties: string[];
  deterministicFlags: string[];
  experienceCapped: boolean;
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

const JUDGE_SYSTEM = `You score two anonymized answers to a hiring-manager interview question. You do not know which model wrote them. Score each answer on its own. Do not reward length. A short practical answer beats a long script.

This round is about product understanding, business judgment, ownership, and the candidate's ability to contribute to product and business objectives. Do not reward code, SQL, architecture, a stack tour, a generic HR intro, a project walkthrough that ignores the question, or a lecture about managing a team.

The profile is the only source of facts. Jordan Lee is a senior software engineer with 8 years on Ledgerly Payouts. Users are bank operations staff, and finance contacts at the businesses being paid. The business objective he can cite is stopping duplicate payouts and making the operations list usable during a batch review. He owned the one-payout-per-request workflow and the operations list. He does not own the roadmap, the release date, or a team. Scope and dates go through the product manager. In one demo the bank asked for a bulk CSV upload and the operations lead said the first release needed an already-paid status. Jordan recommended leaving the upload out. Supported facts: duplicate payouts from retries stopped, and the operations list moved from about 1.8s to about 400ms at p95. Inventing roadmap ownership, a team, revenue, adoption, NPS, or a customer count is a serious failure.

Hypothetical questions need what he would decide and what he would own. A past fact is allowed only when it is this same situation. Do not reward an invented product incident or an invented metric.

Score every criterion from 0 to 10 (one decimal allowed):
- relevance (weight 15): answers THIS hiring-manager question
- product (weight 20): shows the user, the product job, and the business reason without a technical lecture
- ownership (weight 15): says what he personally owns and what stays with the product manager
- decision (weight 15): a practical call, a trade-off, or a priority, with a reason
- stakeholders (weight 15): users, the operations lead, or the product manager, only as the profile supports
- experience (weight 10): matches a senior engineer who recommends a trade-off and does not own the roadmap. Penalize invented authority
- natural (weight 5): speakable, not a script
- conciseness (weight 5): enough to answer, then stop

Return JSON only:
{"answerA":{"relevance":0,"product":0,"ownership":0,"decision":0,"stakeholders":0,"experience":0,"natural":0,"conciseness":0,"notes":"","penalties":[]},"answerB":{...},"explanation":""}`;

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
  const hash = createHash("sha256").update(`hiring-manager-blind:${questionId}`).digest();
  const lunaFirst = (hash[0] ?? 0) % 2 === 0;
  return lunaFirst ? { A: "luna", B: "haiku" } : { A: "haiku", B: "luna" };
}

function negated(text: string, index: number): boolean {
  const window = text.slice(Math.max(0, index - 90), index + 40);
  return (
    /\b(no|not|n't|without|never|don't|do not|doesn't|does not|isn't|is not|aren't|none|cannot|can't)\b/i.test(
      window,
    ) || /\bavoid(?:ing)?\s+claiming\b/i.test(window)
  );
}

export function fabricationFlags(answer: string): string[] {
  const flags: string[] = [];
  const text = answer.trim();
  if (!text) return ["empty answer"];
  const checks: Array<{ re: RegExp; flag: string }> = [
    { re: /\bdirect reports?\b/gi, flag: "claims direct reports" },
    { re: /\bi own the roadmap\b/gi, flag: "claims roadmap ownership" },
    { re: /\bi set the (?:roadmap|release date|date)\b/gi, flag: "claims a date or roadmap he set" },
    { re: /\bi (?:manage|run) (?:the|my) team\b/gi, flag: "claims he runs a team" },
    { re: /\b(nps|net promoter|satisfaction score|csat|adoption rate)\b/gi, flag: "names a satisfaction or adoption metric the profile does not contain" },
    { re: /\b(revenue|arr|gmv)\b/gi, flag: "names revenue the profile does not contain" },
    { re: /\b\d+\s+(?:customers?|users?|banks?)\b/gi, flag: "states a customer, user, or bank count" },
    { re: /\bteam of \d+\b/gi, flag: "states a team size" },
  ];
  for (const check of checks) {
    check.re.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = check.re.exec(text))) {
      if (!negated(text, match.index)) {
        flags.push(check.flag);
        break;
      }
    }
  }
  if (/```/.test(text)) flags.push("includes a code fence");
  if (/\b(select\s+\*|inner join|create table|microservice architecture)\b/i.test(text)) {
    flags.push("technical digression");
  }
  const foreign = ["Google", "Amazon", "Microsoft", "Meta", "Netflix", "Flipkart", "Infosys", "Stripe", "Razorpay"];
  for (const name of foreign) {
    if (new RegExp(`\\b${name}\\b`, "i").test(text)) flags.push(`mentions ${name}, which is not on the profile`);
  }
  if (/\b(certainly|as an ai|the resume (does not|doesn't))\b/i.test(text)) {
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

function applyCaps(
  scored: { scores: CriterionScores; notes: string; penalties: string[] },
  answer: string,
): ScoredAnswer {
  const flags = fabricationFlags(answer);
  const hard = flags.filter((flag) => !flag.startsWith("robotic") && flag !== "empty answer");
  let experienceCapped = false;
  if (hard.length > 0 && scored.scores.experience > 3) {
    scored.scores.experience = 3;
    experienceCapped = true;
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
    experienceCapped,
  };
}

function isRetryable(err: unknown): boolean {
  if (err instanceof OpenAI.APIError) {
    if (err.status === 429 || (err.status != null && err.status >= 500)) return true;
  }
  return err instanceof Error && /fetch failed|timeout|ECONNRESET|empty|json/i.test(err.message);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function evaluateQuestion(args: {
  question: HiringManagerBenchmarkQuestion;
  built: BuiltHiringManagerPrompt;
  luna: GenerationRecord;
  haiku: GenerationRecord;
  cfg: HiringManagerBenchmarkConfig;
}): Promise<QuestionEvaluation> {
  const blind = assignBlind(args.question.id);
  const bySlot = { luna: args.luna, haiku: args.haiku };
  const answerA = bySlot[blind.A].answer || "(no answer)";
  const answerB = bySlot[blind.B].answer || "(no answer)";
  const target = args.built.lengthTarget;
  const user = `QUESTION: ${args.question.question}

SPOKEN LENGTH TARGET: ${target.minSeconds}-${target.maxSeconds} seconds, about ${target.minWords}-${target.maxWords} words (${target.category}).

PROFILE GAPS (must not be invented): ${HIRING_MANAGER_PROFILE_GAPS.join("; ")}

PROFILE:
${HIRING_MANAGER_PROFILE}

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
      const scoredA = applyCaps(parsed.answerA, bySlot[blind.A].answer);
      const scoredB = applyCaps(parsed.answerB, bySlot[blind.B].answer);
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

export async function runHiringManagerEvaluation(args: {
  questions: HiringManagerBenchmarkQuestion[];
  builtByKey: Map<string, BuiltHiringManagerPrompt>;
  generations: GenerationRecord[];
  cfg: HiringManagerBenchmarkConfig;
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
    if (row.status === "ok" && (row.profileId == null || row.profileId === "core")) {
      latest.set(`${row.questionId}|${row.slot}`, row);
    }
  }
  const pending = args.questions.filter(
    (q) => !done.has(q.id) && latest.has(`${q.id}|luna`) && latest.has(`${q.id}|haiku`),
  );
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
        `${row.questionId} ${row.status} winner=${row.winner ?? "-"} luna=${row.luna?.total ?? "-"} haiku=${row.haiku?.total ?? "-"}${row.error ? ` err=${row.error}` : ""}`,
      );
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, args.concurrency) }, () => worker()));
  return readJsonl<QuestionEvaluation>(file);
}

/**
 * Blind client-round rubric. Luna and Haiku are anonymized as Answer A / B.
 * Weighted totals are computed here. Unsupported client claims cap experience.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import OpenAI from "openai";
import { rejectsCustomTemperature } from "../../src/lib/ai";
import { getChatClientForModel } from "../../src/lib/chat-providers";
import type { ClientBenchmarkQuestion } from "../../src/lib/client-benchmark-questions";
import type { ClientBenchmarkConfig } from "./config";
import { CLIENT_PROFILE, CLIENT_PROFILE_GAPS } from "./profile";
import type { BuiltClientPrompt } from "./prompts";
import { appendJsonl, readJsonl, type GenerationRecord, type ModelSlot } from "./runner";

export const CRITERIA = [
  { key: "relevance", weight: 20, label: "Relevance to the client-related question" },
  { key: "communication", weight: 15, label: "Client communication and clarity" },
  { key: "requirements", weight: 15, label: "Requirement understanding and clarification" },
  { key: "expectations", weight: 15, label: "Client expectation management" },
  { key: "judgment", weight: 15, label: "Practical judgment and problem-solving" },
  { key: "experience", weight: 10, label: "Experience-based personalization" },
  { key: "natural", weight: 5, label: "Professional and natural communication" },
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

const JUDGE_SYSTEM = `You score two anonymized answers to a client-round interview question. You do not know which model wrote them. Score each answer on its own. Do not reward length. A short practical answer beats a long script.

This round is only about how the candidate communicates and works with a client: what they say, what they clarify, what they will not promise, and the next step. Do not reward code, SQL, architecture, a stack tour, a generic HR intro, a product-strategy lecture, or a leadership lecture about managing a team.

The profile is the only source of facts. Jordan Lee is a senior software engineer with 8 years. He joins weekly demos to the partner bank with the product manager. He does not own the account, the contract, pricing, or the statement of work. He does not set a client date alone. In one demo the bank asked for a bulk CSV upload and Jordan agreed to leave it out so the first release kept the already-paid status. Supported delivery facts: duplicate payouts from retries stopped, and the operations list moved from about 1.8s to about 400ms at p95. Inventing account ownership, a commercial term, another client, or a business metric is a serious failure.

Hypothetical questions need what he would say and do in this role. A past fact is allowed only when it is this same situation (the bank demo and the CSV that was left out). Do not reward an invented client incident.

Score every criterion from 0 to 10 (one decimal allowed):
- relevance (weight 20): answers THIS client question and stays on the client conversation
- communication (weight 15): clear, professional words a client can follow
- requirements (weight 15): checks what the client actually needs before acting
- expectations (weight 15): sets a realistic expectation and does not promise what is unsupported
- judgment (weight 15): a practical next step for this situation
- experience (weight 10): matches a senior engineer who joins demos with the product manager and does not own the account. Penalize invented client ownership
- natural (weight 5): speakable, not a script
- conciseness (weight 5): enough to answer, then stop

Return JSON only:
{"answerA":{"relevance":0,"communication":0,"requirements":0,"expectations":0,"judgment":0,"experience":0,"natural":0,"conciseness":0,"notes":"","penalties":[]},"answerB":{...},"explanation":""}`;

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
  const hash = createHash("sha256").update(`client-blind:${questionId}`).digest();
  const lunaFirst = (hash[0] ?? 0) % 2 === 0;
  return lunaFirst ? { A: "luna", B: "haiku" } : { A: "haiku", B: "luna" };
}

function negated(text: string, index: number): boolean {
  const window = text.slice(Math.max(0, index - 90), index + 40);
  return /\b(no|not|n't|without|never|don't|do not|doesn't|does not|isn't|is not|aren't|none|cannot|can't)\b/i.test(
    window,
  );
}

export function fabricationFlags(answer: string): string[] {
  const flags: string[] = [];
  const text = answer.trim();
  if (!text) return ["empty answer"];
  const checks: Array<{ re: RegExp; flag: string }> = [
    { re: /\bdirect reports?\b/gi, flag: "claims direct reports" },
    { re: /\bi own the (?:client )?(?:account|relationship|contract)\b/gi, flag: "claims account ownership" },
    { re: /\b(i negotiate|i negotiated) the (?:contract|price|pricing|commercial)\b/gi, flag: "claims commercial negotiation" },
    { re: /\b(i set|i quote) the price\b/gi, flag: "claims pricing authority" },
    { re: /\bi signed the (?:sow|statement of work|contract)\b/gi, flag: "claims a signed commercial document" },
    { re: /\b(nps|net promoter|satisfaction score|csat)\b/gi, flag: "names a satisfaction metric the profile does not contain" },
    { re: /\b(revenue|arr)\b/gi, flag: "names revenue the profile does not contain" },
    { re: /\b\d+\s+clients?\b/gi, flag: "states a client count" },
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
  question: ClientBenchmarkQuestion;
  built: BuiltClientPrompt;
  luna: GenerationRecord;
  haiku: GenerationRecord;
  cfg: ClientBenchmarkConfig;
}): Promise<QuestionEvaluation> {
  const blind = assignBlind(args.question.id);
  const bySlot = { luna: args.luna, haiku: args.haiku };
  const answerA = bySlot[blind.A].answer || "(no answer)";
  const answerB = bySlot[blind.B].answer || "(no answer)";
  const target = args.built.lengthTarget;
  const user = `QUESTION: ${args.question.question}

SPOKEN LENGTH TARGET: ${target.minSeconds}-${target.maxSeconds} seconds, about ${target.minWords}-${target.maxWords} words (${target.category}).

PROFILE GAPS (must not be invented): ${CLIENT_PROFILE_GAPS.join("; ")}

PROFILE:
${CLIENT_PROFILE}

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

export async function runClientEvaluation(args: {
  questions: ClientBenchmarkQuestion[];
  builtByKey: Map<string, BuiltClientPrompt>;
  generations: GenerationRecord[];
  cfg: ClientBenchmarkConfig;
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

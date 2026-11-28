/**
 * Blind SQL & Database rubric evaluator (100-point scale).
 *
 * Weights (exact specification):
 *   Technical correctness                     : 25
 *   SQL query correctness                     : 25
 *   Selected dialect compatibility            : 15
 *   Explanation and reasoning                 : 10
 *   Query efficiency & performance awareness  : 10
 *   Handling edge cases                       : 10
 *   Clarity and interview readiness           :  5
 *   TOTAL                                     : 100
 *
 * Grounded with real deterministic dialect checks + isolated SQLite execution
 * validation from sql-validator.ts (never relies on an LLM alone to check SQL).
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import OpenAI from "openai";
import { rejectsCustomTemperature } from "../../src/lib/ai";
import { getChatClientForModel } from "../../src/lib/chat-providers";
import type { SqlBenchmarkConfig } from "./config";
import type { SqlBenchmarkQuestion, SqlDialect } from "./questions";
import { appendJsonl, readJsonl, type ModelSlot, type SqlGenerationRecord } from "./runner";
import type { SqlValidationResult } from "./sql-validator";

export const SQL_CRITERIA = [
  { key: "technical_correctness", weight: 25, label: "Technical correctness" },
  { key: "sql_query_correctness", weight: 25, label: "SQL query correctness" },
  { key: "dialect_compatibility", weight: 15, label: "Selected dialect compatibility" },
  { key: "explanation_reasoning", weight: 10, label: "Explanation and reasoning" },
  { key: "performance_awareness", weight: 10, label: "Query efficiency & performance awareness" },
  { key: "edge_cases", weight: 10, label: "Handling edge cases" },
  { key: "clarity_readiness", weight: 5, label: "Clarity and interview readiness" },
] as const;

export type SqlCriterionKey = (typeof SQL_CRITERIA)[number]["key"];
export type SqlCriterionScores = Record<SqlCriterionKey, number>; // each 0..10, weighted to 100

export type ScoredSqlAnswer = {
  scores: SqlCriterionScores;
  weightedPoints: Record<SqlCriterionKey, number>;
  total: number;
  notes: string;
  judgePenalties: string[];
  deterministicCaps: string[];
  validation: SqlValidationResult;
};

export type PairwiseSqlEvaluation = {
  itemKey: string; // SQL-01|PostgreSQL
  questionId: string;
  dialect: SqlDialect;
  judgeModel: string;
  mode: "luna_vs_haiku" | "before_vs_after";
  blind: { A: string; B: string };
  status: "ok" | "error";
  left?: ScoredSqlAnswer; // luna (in luna_vs_haiku) or before (in before_vs_after)
  right?: ScoredSqlAnswer; // haiku (in luna_vs_haiku) or after (in before_vs_after)
  leftLabel: string;
  rightLabel: string;
  winner?: string;
  scoreDifference?: number; // left - right (or after - before in before_vs_after: stored as left - right)
  explanation?: string;
  judgeInputTokens: number | null;
  judgeOutputTokens: number | null;
  judgeLatencyMs: number;
  error?: string;
  timestamp: string;
};

const SQL_JUDGE_SYSTEM = `You are a strict, unbiased Principal Database Engineer scoring two anonymized candidate answers (Answer A and Answer B) to the same SQL & Database interview question for a specific SQL dialect (PostgreSQL, Microsoft SQL Server, or MySQL).

You do NOT know which model or prompt version produced Answer A or Answer B. Score each answer strictly on technical merit. Do NOT reward verbosity or unnecessary filler.

You are ALSO given automated deterministic validation facts (extracted SQL fence, fence tag, dialect-violation scanner output, and isolated SQLite 3.50.4 execution result where applicable). Treat verified execution failures or cross-dialect violations as hard technical facts.

Score every criterion from 0.0 to 10.0 (one decimal allowed):
1. technical_correctness (weight 25): Accuracy of database concepts, engine internals, and terminology. Penalize fabricated database behavior.
2. sql_query_correctness (weight 25):
   - For query-writing questions (expectsSqlQuery=true): MUST include an accurate, complete, runnable SQL query with correct joins, filtering, grouping, aggregation, subqueries/CTEs, window functions, NULL handling, tie handling, and boundary conditions. Missing the actual SQL query on a query-writing question is a MAJOR penalty (score <= 3.0).
   - For conceptual/performance questions (expectsSqlQuery=false): Score how accurately SQL clauses, behavior, and any mentioned syntax/examples are described (do NOT penalize conceptual questions for not outputting a code fence unless the question explicitly asked for examples, e.g. "Explain with examples").
3. dialect_compatibility (weight 15): Strict adherence to the selected database dialect (PostgreSQL, Microsoft SQL Server, or MySQL) in both SQL syntax AND dialect-specific concepts (e.g. MySQL lacks native FULL OUTER JOIN and NULLS LAST; SQL Server uses TOP / OFFSET FETCH / GETDATE() / DATEADD / WITH without RECURSIVE / single NULL in UNIQUE; PostgreSQL uses LIMIT / CURRENT_DATE - INTERVAL '30 days' / heap tables rather than maintained clustered indexes / Read Committed default). Penalize wrong-dialect syntax heavily.
4. explanation_reasoning (weight 10): Logical, clear explanation of how the query or concept works and why the chosen approach works.
5. performance_awareness (weight 10): Appropriate index usage, execution plans, join efficiency, sargable predicates, avoiding inefficient correlated subqueries where relevant. Do NOT penalize simple conceptual questions for skipping unnecessary optimization lectures; DO reward accurate performance awareness where relevant.
6. edge_cases (weight 10): Handling NULL values, duplicates, ties (equal salaries), empty result sets, missing FK relationships, boundary dates (e.g. 30-day boundary, > 5 vs >= 5), or large datasets where relevant.
7. clarity_readiness (weight 5): Natural, direct, interview-ready delivery suitable for speaking aloud in a real technical interview (no robotic filler, no repeating the question, no unnecessary complexity).

Critical penalties to reflect in the scores:
- Incorrect SQL syntax or broken query results
- Wrong database dialect syntax or wrong engine behavior claim
- Wrong handling of ties (e.g., ROW_NUMBER or OFFSET 1 without DISTINCT for 2nd-highest salary)
- Incorrect NULL handling (e.g., NOT IN with nullable subquery)
- Non-sargable date filters (wrapping column in a function)
- Fabricated database behavior or unsupported performance claims
- Missing SQL query on a query-writing question
- Outputting Python/pandas/Java instead of SQL

Return JSON ONLY:
{"answerA":{"technical_correctness":0,"sql_query_correctness":0,"dialect_compatibility":0,"explanation_reasoning":0,"performance_awareness":0,"edge_cases":0,"clarity_readiness":0,"notes":"","penalties":[]},"answerB":{...},"explanation":""}`;

function clampScore(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(10, Math.round(n * 10) / 10));
}

export function computeWeightedPoints(scores: SqlCriterionScores): {
  weightedPoints: Record<SqlCriterionKey, number>;
  total: number;
} {
  const weightedPoints = {} as Record<SqlCriterionKey, number>;
  let total = 0;
  for (const c of SQL_CRITERIA) {
    const pts = Math.round(scores[c.key] * (c.weight / 10) * 10) / 10;
    weightedPoints[c.key] = pts;
    total += pts;
  }
  return { weightedPoints, total: Math.round(total * 10) / 10 };
}

function assignBlindPair(seed: string, leftLabel: string, rightLabel: string): { A: string; B: string } {
  const hash = createHash("sha256").update(seed).digest();
  const leftFirst = (hash[0] ?? 0) % 2 === 0;
  return leftFirst ? { A: leftLabel, B: rightLabel } : { A: rightLabel, B: leftLabel };
}

function applyDeterministicCaps(
  raw: { scores: SqlCriterionScores; notes: string; penalties: string[] },
  answer: string,
  validation: SqlValidationResult,
  question: SqlBenchmarkQuestion,
): ScoredSqlAnswer {
  const scores: SqlCriterionScores = { ...raw.scores };
  const caps: string[] = [];

  if (!answer.trim()) {
    for (const c of SQL_CRITERIA) scores[c.key] = 0;
    caps.push("empty answer → all scores 0");
  } else {
    if (validation.hasNonSqlFence) {
      if (scores.dialect_compatibility > 2) {
        scores.dialect_compatibility = 2;
        caps.push("non-SQL code fence in SQL answer → dialect_compatibility capped at 2.0");
      }
      if (scores.sql_query_correctness > 3) {
        scores.sql_query_correctness = 3;
        caps.push("non-SQL code fence → sql_query_correctness capped at 3.0");
      }
    }
    if (validation.dialectViolations.length > 0) {
      if (scores.dialect_compatibility > 3.5) {
        scores.dialect_compatibility = 3.5;
        caps.push(
          `dialect violation (${validation.dialectViolations[0]}) → dialect_compatibility capped at 3.5`,
        );
      }
    }
    if (validation.executionStatus === "executed_sqlite_error") {
      if (scores.sql_query_correctness > 3.0) {
        scores.sql_query_correctness = 3.0;
        caps.push(`SQL execution syntax error → sql_query_correctness capped at 3.0`);
      }
    }
    if (validation.executionStatus === "executed_sqlite_mismatch") {
      if (scores.sql_query_correctness > 5.5) {
        scores.sql_query_correctness = 5.5;
        caps.push(`SQL execution result mismatch on edge-case dataset → sql_query_correctness capped at 5.5`);
      }
      if (scores.edge_cases > 4.0) {
        scores.edge_cases = 4.0;
        caps.push(`SQL execution failed edge-case result check → edge_cases capped at 4.0`);
      }
    }
    if (question.expectsSqlQuery && !validation.extractedSql) {
      // Check whether answer contains at least an inline SELECT ... FROM
      const hasInlineSelect = /\bselect\b[\s\S]{0,200}\bfrom\b/i.test(answer);
      const cap = hasInlineSelect ? 6.0 : 2.5;
      if (scores.sql_query_correctness > cap) {
        scores.sql_query_correctness = cap;
        caps.push(
          hasInlineSelect
            ? "no fenced SQL query on query-writing question (inline SQL only) → sql_query_correctness capped at 6.0"
            : "missing SQL query on query-writing question → sql_query_correctness capped at 2.5",
        );
      }
    }
  }

  const { weightedPoints, total } = computeWeightedPoints(scores);
  return {
    scores,
    weightedPoints,
    total,
    notes: raw.notes,
    judgePenalties: raw.penalties,
    deterministicCaps: caps,
    validation,
  };
}

function parseJudgeJson(raw: string): {
  answerA: { scores: SqlCriterionScores; notes: string; penalties: string[] };
  answerB: { scores: SqlCriterionScores; notes: string; penalties: string[] };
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
    const scores = {} as SqlCriterionScores;
    for (const c of SQL_CRITERIA) {
      scores[c.key] = clampScore(value[c.key]);
    }
    const penalties = Array.isArray(value.penalties)
      ? value.penalties.map((item) => String(item))
      : [];
    return {
      scores,
      notes: typeof value.notes === "string" ? value.notes : "",
      penalties,
    };
  };
  return {
    answerA: side(parsed.answerA, "answerA"),
    answerB: side(parsed.answerB, "answerB"),
    explanation: typeof parsed.explanation === "string" ? parsed.explanation : "",
  };
}

function formatValidationSummary(v: SqlValidationResult): string {
  const lines = [
    `- Extracted SQL fence count: ${v.fenceCount} (tags: ${v.fenceTags.length ? v.fenceTags.join(", ") : "none"})`,
    `- Fence tag matches ${v.dialect}: ${v.fenceTagMatchesDialect === null ? "n/a" : String(v.fenceTagMatchesDialect)}`,
    `- Dialect violations detected: ${v.dialectViolations.length ? v.dialectViolations.join("; ") : "none"}`,
    `- Execution validation: ${v.executionStatus}${v.executedOn ? ` (${v.executedOn})` : ""} — ${v.executionNote}`,
  ];
  return lines.join("\n");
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

export async function evaluateSqlPair(args: {
  question: SqlBenchmarkQuestion;
  dialect: SqlDialect;
  mode: "luna_vs_haiku" | "before_vs_after";
  leftLabel: string;
  rightLabel: string;
  leftAnswer: string;
  rightAnswer: string;
  leftValidation: SqlValidationResult;
  rightValidation: SqlValidationResult;
  cfg: SqlBenchmarkConfig;
}): Promise<PairwiseSqlEvaluation> {
  const itemKey = `${args.question.id}|${args.dialect}`;
  const blind = assignBlindPair(
    `sql-blind:${args.mode}:${itemKey}`,
    args.leftLabel,
    args.rightLabel,
  );
  const aIsLeft = blind.A === args.leftLabel;
  const answerA = aIsLeft ? args.leftAnswer : args.rightAnswer;
  const answerB = aIsLeft ? args.rightAnswer : args.leftAnswer;
  const valA = aIsLeft ? args.leftValidation : args.rightValidation;
  const valB = aIsLeft ? args.rightValidation : args.leftValidation;

  const user = `QUESTION (${args.question.id} — ${args.question.category}): ${args.question.question}
SELECTED DATABASE DIALECT (from Settings): ${args.dialect}
EXPECTS EXECUTABLE SQL QUERY: ${args.question.expectsSqlQuery ? "YES" : "NO (conceptual/explanation; SQL example helpful: " + String(args.question.sqlExampleHelpful) + ")"}
TECHNICAL RUBRIC REFERENCE: ${args.question.rubricNotes}

=== ANSWER A ===
${answerA || "(no answer)"}

AUTOMATED VALIDATION FOR ANSWER A:
${formatValidationSummary(valA)}

=== ANSWER B ===
${answerB || "(no answer)"}

AUTOMATED VALIDATION FOR ANSWER B:
${formatValidationSummary(valB)}`;

  const t0 = Date.now();
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const client = getChatClientForModel(args.cfg.judgeModel);
      const temperature = rejectsCustomTemperature(args.cfg.judgeModel) ? {} : { temperature: 0 };
      const limit = /^gpt-[56]/i.test(args.cfg.judgeModel)
        ? { max_completion_tokens: 2800 }
        : { max_tokens: 2800 };
      const completion = await client.chat.completions.create({
        model: args.cfg.judgeModel,
        ...temperature,
        ...limit,
        ...(/^gpt-[56]/i.test(args.cfg.judgeModel) ? { reasoning_effort: "low" as const } : {}),
        messages: [
          { role: "system", content: SQL_JUDGE_SYSTEM },
          { role: "user", content: user },
        ],
      });
      const raw = completion.choices[0]?.message?.content?.trim() || "";
      const parsed = parseJudgeJson(raw);
      const scoredA = applyDeterministicCaps(parsed.answerA, answerA, valA, args.question);
      const scoredB = applyDeterministicCaps(parsed.answerB, answerB, valB, args.question);
      const left = aIsLeft ? scoredA : scoredB;
      const right = aIsLeft ? scoredB : scoredA;
      const diff = Math.round((left.total - right.total) * 10) / 10;
      const winner =
        Math.abs(diff) < 0.05 ? "Tie" : diff > 0 ? args.leftLabel : args.rightLabel;
      return {
        itemKey,
        questionId: args.question.id,
        dialect: args.dialect,
        judgeModel: args.cfg.judgeModel,
        mode: args.mode,
        blind,
        status: "ok",
        left,
        right,
        leftLabel: args.leftLabel,
        rightLabel: args.rightLabel,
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
    itemKey,
    questionId: args.question.id,
    dialect: args.dialect,
    judgeModel: args.cfg.judgeModel,
    mode: args.mode,
    blind,
    status: "error",
    leftLabel: args.leftLabel,
    rightLabel: args.rightLabel,
    judgeInputTokens: null,
    judgeOutputTokens: null,
    judgeLatencyMs: Date.now() - t0,
    error: message.replace(/sk-[A-Za-z0-9_-]{10,}/g, "sk-***").slice(0, 400),
    timestamp: new Date().toISOString(),
  };
}

export async function runSqlPairwiseEvaluation(args: {
  items: Array<{ question: SqlBenchmarkQuestion; dialect: SqlDialect }>;
  leftByItem: Map<string, SqlGenerationRecord>;
  rightByItem: Map<string, SqlGenerationRecord>;
  validations: Map<string, SqlValidationResult>;
  mode: "luna_vs_haiku" | "before_vs_after";
  leftLabel: string;
  rightLabel: string;
  leftKeySuffix: string;
  rightKeySuffix: string;
  outFile: string;
  cfg: SqlBenchmarkConfig;
  concurrency: number;
}): Promise<PairwiseSqlEvaluation[]> {
  fs.mkdirSync(path.dirname(args.outFile), { recursive: true });
  const done = new Set(
    readJsonl<PairwiseSqlEvaluation>(args.outFile)
      .filter((row) => row.status === "ok")
      .map((row) => row.itemKey),
  );
  const pending = args.items.filter((it) => !done.has(`${it.question.id}|${it.dialect}`));
  console.log(
    `[sql-eval:${args.mode}] pending=${pending.length} alreadyDone=${done.size} judge=${args.cfg.judgeModel} concurrency=${args.concurrency}`,
  );
  let cursor = 0;
  let completed = 0;
  async function worker() {
    while (cursor < pending.length) {
      const it = pending[cursor];
      cursor += 1;
      if (!it) return;
      const itemKey = `${it.question.id}|${it.dialect}`;
      const leftRec = args.leftByItem.get(itemKey);
      const rightRec = args.rightByItem.get(itemKey);
      const leftVal = args.validations.get(`${itemKey}|${args.leftKeySuffix}`);
      const rightVal = args.validations.get(`${itemKey}|${args.rightKeySuffix}`);
      if (!leftRec || !rightRec || !leftVal || !rightVal) {
        appendJsonl(args.outFile, {
          itemKey,
          questionId: it.question.id,
          dialect: it.dialect,
          judgeModel: args.cfg.judgeModel,
          mode: args.mode,
          blind: assignBlindPair(`sql-blind:${args.mode}:${itemKey}`, args.leftLabel, args.rightLabel),
          status: "error",
          leftLabel: args.leftLabel,
          rightLabel: args.rightLabel,
          judgeInputTokens: null,
          judgeOutputTokens: null,
          judgeLatencyMs: 0,
          error: "missing generation or validation record",
          timestamp: new Date().toISOString(),
        } satisfies PairwiseSqlEvaluation);
        continue;
      }
      const ev = await evaluateSqlPair({
        question: it.question,
        dialect: it.dialect,
        mode: args.mode,
        leftLabel: args.leftLabel,
        rightLabel: args.rightLabel,
        leftAnswer: leftRec.answer,
        rightAnswer: rightRec.answer,
        leftValidation: leftVal,
        rightValidation: rightVal,
        cfg: args.cfg,
      });
      appendJsonl(args.outFile, ev);
      completed += 1;
      console.log(
        `[${completed}/${pending.length}] ${it.question.id} ${it.dialect.padEnd(20)} ${args.leftLabel}=${ev.left?.total ?? "-"} ${args.rightLabel}=${ev.right?.total ?? "-"} winner=${ev.winner ?? ev.error ?? "-"}`,
      );
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, args.concurrency) }, () => worker()));
  return readJsonl<PairwiseSqlEvaluation>(args.outFile).filter((row) => row.status === "ok");
}

/**
 * Comprehensive SQL & Database benchmark report generator (Phase 6 & Phase 8).
 * Computes exact statistics from real generation, validation, and evaluation logs.
 * Never fabricates missing token counts or API costs.
 */
import fs from "node:fs";
import path from "node:path";
import type { SqlBenchmarkConfig } from "./config";
import {
  SQL_CRITERIA,
  type PairwiseSqlEvaluation,
  type ScoredSqlAnswer,
  type SqlCriterionKey,
} from "./evaluator";
import {
  SQL_BENCHMARK_QUESTIONS,
  SQL_CATEGORY_LABEL,
  SQL_DIALECTS,
  type SqlBenchmarkCategory,
  type SqlDialect,
} from "./questions";
import { readJsonl, type ModelSlot, type SqlGenerationRecord } from "./runner";

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 100) / 100;
}

function fmt(val: number | null, digits = 1): string {
  if (val == null) return "n/a";
  return val.toFixed(digits);
}

function pct(num: number, den: number): string {
  if (den === 0) return "n/a";
  return `${((num / den) * 100).toFixed(1)}% (${num}/${den})`;
}

function latestOkByItem(
  rows: SqlGenerationRecord[],
  slot: ModelSlot,
): Map<string, SqlGenerationRecord> {
  const m = new Map<string, SqlGenerationRecord>();
  for (const r of rows) {
    if (r.status === "ok" && r.slot === slot) m.set(r.itemKey, r);
  }
  return m;
}

type SideMetrics = {
  count: number;
  avgScore: number | null;
  byDialect: Record<SqlDialect, number | null>;
  byCategory: Record<SqlBenchmarkCategory, number | null>;
  byCriterionWeighted: Record<SqlCriterionKey, number | null>;
  byCriterionRaw10: Record<SqlCriterionKey, number | null>;
  queryExpectedCount: number;
  queryGeneratedCount: number;
  sqliteExecutedCount: number;
  sqlitePassCount: number;
  sqliteMismatchCount: number;
  sqliteErrorCount: number;
  dialectSpecificNotExecCount: number;
  customSchemaNotExecCount: number;
  dialectCompatibleCount: number;
  dialectTotalChecked: number;
  fenceTagMatchCount: number;
  fenceTagChecked: number;
  avgLatencyMs: number | null;
  avgTtftMs: number | null;
  avgInputTokens: number | null;
  avgOutputTokens: number | null;
  avgTotalTokens: number | null;
  avgCostUsd: number | null;
  avgSpokenWords: number | null;
  wins: number;
};

function computeSideMetrics(
  evals: PairwiseSqlEvaluation[],
  side: "left" | "right",
  sideLabel: string,
  gensByItem: Map<string, SqlGenerationRecord>,
): SideMetrics {
  const qById = new Map(SQL_BENCHMARK_QUESTIONS.map((q) => [q.id, q]));
  const totals: number[] = [];
  const dialectBuckets: Record<SqlDialect, number[]> = {
    PostgreSQL: [],
    "Microsoft SQL Server": [],
    MySQL: [],
  };
  const catBuckets: Record<SqlBenchmarkCategory, number[]> = {
    fundamentals: [],
    query_writing: [],
    advanced_sql: [],
    concepts_performance: [],
  };
  const critWeighted = {} as Record<SqlCriterionKey, number[]>;
  const critRaw = {} as Record<SqlCriterionKey, number[]>;
  for (const c of SQL_CRITERIA) {
    critWeighted[c.key] = [];
    critRaw[c.key] = [];
  }

  let queryExpectedCount = 0;
  let queryGeneratedCount = 0;
  let sqliteExecutedCount = 0;
  let sqlitePassCount = 0;
  let sqliteMismatchCount = 0;
  let sqliteErrorCount = 0;
  let dialectSpecificNotExecCount = 0;
  let customSchemaNotExecCount = 0;
  let dialectCompatibleCount = 0;
  let dialectTotalChecked = 0;
  let fenceTagMatchCount = 0;
  let fenceTagChecked = 0;
  const latencies: number[] = [];
  const ttfts: number[] = [];
  const inToks: number[] = [];
  const outToks: number[] = [];
  const totToks: number[] = [];
  const costs: number[] = [];
  const spokenWords: number[] = [];
  let wins = 0;

  for (const ev of evals) {
    const scored: ScoredSqlAnswer | undefined = side === "left" ? ev.left : ev.right;
    if (!scored) continue;
    const q = qById.get(ev.questionId);
    totals.push(scored.total);
    dialectBuckets[ev.dialect].push(scored.total);
    if (q) catBuckets[q.category].push(scored.total);
    for (const c of SQL_CRITERIA) {
      critWeighted[c.key].push(scored.weightedPoints[c.key]);
      critRaw[c.key].push(scored.scores[c.key]);
    }
    if (ev.winner === sideLabel) wins += 1;

    const v = scored.validation;
    dialectTotalChecked += 1;
    if (v.dialectCompatible) dialectCompatibleCount += 1;
    if (v.fenceTagMatchesDialect !== null) {
      fenceTagChecked += 1;
      if (v.fenceTagMatchesDialect) fenceTagMatchCount += 1;
    }
    if (q?.expectsSqlQuery) {
      queryExpectedCount += 1;
      if (v.extractedSql) queryGeneratedCount += 1;
    }
    if (v.extractedSql) {
      if (v.executionStatus === "executed_sqlite_pass") {
        sqliteExecutedCount += 1;
        sqlitePassCount += 1;
      } else if (v.executionStatus === "executed_sqlite_mismatch") {
        sqliteExecutedCount += 1;
        sqliteMismatchCount += 1;
      } else if (v.executionStatus === "executed_sqlite_error") {
        sqliteExecutedCount += 1;
        sqliteErrorCount += 1;
      } else if (v.executionStatus === "not_execution_verified_dialect_specific") {
        dialectSpecificNotExecCount += 1;
      } else if (v.executionStatus === "not_execution_verified_custom_schema") {
        customSchemaNotExecCount += 1;
      }
    }

    const gen = gensByItem.get(ev.itemKey);
    if (gen) {
      latencies.push(gen.latencyMs);
      if (gen.ttftMs != null) ttfts.push(gen.ttftMs);
      if (gen.inputTokens != null) inToks.push(gen.inputTokens);
      if (gen.outputTokens != null) outToks.push(gen.outputTokens);
      if (gen.totalTokens != null) totToks.push(gen.totalTokens);
      if (gen.estimatedCostUsd != null) costs.push(gen.estimatedCostUsd);
      spokenWords.push(gen.spokenWordCount);
    }
  }

  const byDialect = {} as Record<SqlDialect, number | null>;
  for (const d of SQL_DIALECTS) byDialect[d] = mean(dialectBuckets[d]);
  const byCategory = {} as Record<SqlBenchmarkCategory, number | null>;
  for (const c of Object.keys(SQL_CATEGORY_LABEL) as SqlBenchmarkCategory[]) {
    byCategory[c] = mean(catBuckets[c]);
  }
  const byCriterionWeighted = {} as Record<SqlCriterionKey, number | null>;
  const byCriterionRaw10 = {} as Record<SqlCriterionKey, number | null>;
  for (const c of SQL_CRITERIA) {
    byCriterionWeighted[c.key] = mean(critWeighted[c.key]);
    byCriterionRaw10[c.key] = mean(critRaw[c.key]);
  }

  return {
    count: totals.length,
    avgScore: mean(totals),
    byDialect,
    byCategory,
    byCriterionWeighted,
    byCriterionRaw10,
    queryExpectedCount,
    queryGeneratedCount,
    sqliteExecutedCount,
    sqlitePassCount,
    sqliteMismatchCount,
    sqliteErrorCount,
    dialectSpecificNotExecCount,
    customSchemaNotExecCount,
    dialectCompatibleCount,
    dialectTotalChecked,
    fenceTagMatchCount,
    fenceTagChecked,
    avgLatencyMs: mean(latencies),
    avgTtftMs: mean(ttfts),
    avgInputTokens: mean(inToks),
    avgOutputTokens: mean(outToks),
    avgTotalTokens: mean(totToks),
    avgCostUsd: costs.length ? mean(costs) : null,
    avgSpokenWords: mean(spokenWords),
    wins,
  };
}

export function generateLunaVsHaikuReport(cfg: SqlBenchmarkConfig): string {
  const gens = readJsonl<SqlGenerationRecord>(path.join(cfg.resultsDir, "responses.jsonl"));
  const evals = readJsonl<PairwiseSqlEvaluation>(
    path.join(cfg.resultsDir, "evaluations.jsonl"),
  ).filter((e) => e.status === "ok" && e.left && e.right);

  const latestEvalByKey = new Map<string, PairwiseSqlEvaluation>();
  for (const e of evals) latestEvalByKey.set(e.itemKey, e);
  const uniqueEvals = [...latestEvalByKey.values()];

  const lunaGens = latestOkByItem(gens, "luna");
  const haikuGens = latestOkByItem(gens, "haiku");
  const luna = computeSideMetrics(uniqueEvals, "left", "Luna", lunaGens);
  const haiku = computeSideMetrics(uniqueEvals, "right", "Haiku", haikuGens);
  const ties = uniqueEvals.filter((e) => e.winner === "Tie").length;
  const errors = gens.filter((g) => g.status === "error");

  const summary = {
    runName: cfg.runName,
    lunaModel: cfg.lunaModel,
    haikuModel: cfg.haikuModel,
    judgeModel: cfg.judgeModel,
    evaluatedPairs: uniqueEvals.length,
    generationErrors: errors.length,
    ties,
    luna,
    haiku,
  };
  fs.writeFileSync(
    path.join(cfg.resultsDir, "benchmark-summary.json"),
    JSON.stringify(summary, null, 2),
    "utf8",
  );

  // Full 75-row comparison table
  const tableRows: string[] = [];
  for (const d of SQL_DIALECTS) {
    for (const q of SQL_BENCHMARK_QUESTIONS) {
      const ev = latestEvalByKey.get(`${q.id}|${d}`);
      tableRows.push(
        `| ${q.id}: ${q.shortLabel} | ${d} | ${fmt(ev?.left?.total ?? null)} | ${fmt(ev?.right?.total ?? null)} | ${ev?.winner ?? "n/a"} |`,
      );
    }
  }

  const md = `# SQL & Database Benchmark Report — Luna 6 vs Haiku (${cfg.runName})

- **Luna 6 model:** \`${cfg.lunaModel}\`
- **Haiku model:** \`${cfg.haikuModel}\`
- **Independent Judge:** \`${cfg.judgeModel}\` (blind A/B + deterministic SQLite & dialect checks)
- **Evaluated pairs:** ${uniqueEvals.length} / ${SQL_BENCHMARK_QUESTIONS.length * SQL_DIALECTS.length} (${uniqueEvals.length * 2} answers)
- **Generation errors:** ${errors.length}

## 1. Overall Score & Win-Rate Summary

| Metric | Luna 6 (\`${cfg.lunaModel}\`) | Haiku (\`${cfg.haikuModel}\`) |
|---|---:|---:|
| **Overall Score ( / 100)** | **${fmt(luna.avgScore, 2)}** | **${fmt(haiku.avgScore, 2)}** |
| Head-to-Head Wins | ${luna.wins} | ${haiku.wins} |
| Ties | ${ties} | ${ties} |
| Query Generated (on query asks) | ${pct(luna.queryGeneratedCount, luna.queryExpectedCount)} | ${pct(haiku.queryGeneratedCount, haiku.queryExpectedCount)} |
| SQLite 3.50.4 Execution Pass (ANSI-runnable queries) | ${pct(luna.sqlitePassCount, luna.sqliteExecutedCount)} | ${pct(haiku.sqlitePassCount, haiku.sqliteExecutedCount)} |
| SQLite Mismatch / Syntax Error | ${luna.sqliteMismatchCount} mismatch / ${luna.sqliteErrorCount} err | ${haiku.sqliteMismatchCount} mismatch / ${haiku.sqliteErrorCount} err |
| Dialect-Specific (not native-engine exec-verified) | ${luna.dialectSpecificNotExecCount} | ${haiku.dialectSpecificNotExecCount} |
| Dialect Compatibility Rate (0 cross-dialect violations) | ${pct(luna.dialectCompatibleCount, luna.dialectTotalChecked)} | ${pct(haiku.dialectCompatibleCount, haiku.dialectTotalChecked)} |
| Fence Tag Matches Dialect | ${pct(luna.fenceTagMatchCount, luna.fenceTagChecked)} | ${pct(haiku.fenceTagMatchCount, haiku.fenceTagChecked)} |
| Avg Latency (ms) | ${fmt(luna.avgLatencyMs, 0)} | ${fmt(haiku.avgLatencyMs, 0)} |
| Avg TTFT (ms) | ${fmt(luna.avgTtftMs, 0)} | ${fmt(haiku.avgTtftMs, 0)} |
| Avg Input Tokens | ${fmt(luna.avgInputTokens, 1)} | ${fmt(haiku.avgInputTokens, 1)} |
| Avg Output Tokens | ${fmt(luna.avgOutputTokens, 1)} | ${fmt(haiku.avgOutputTokens, 1)} |
| Avg API Cost (USD) | ${luna.avgCostUsd == null ? "n/a (pricing env unset)" : `$${luna.avgCostUsd.toFixed(6)}`} | ${haiku.avgCostUsd == null ? "n/a (pricing env unset)" : `$${haiku.avgCostUsd.toFixed(6)}`} |
| Avg Spoken Words | ${fmt(luna.avgSpokenWords, 1)} | ${fmt(haiku.avgSpokenWords, 1)} |

## 2. Dialect-Wise Score Comparison

| Database Dialect | Luna 6 | Haiku | Diff (Luna − Haiku) |
|---|---:|---:|---:|
${SQL_DIALECTS.map((d) => {
  const l = luna.byDialect[d];
  const h = haiku.byDialect[d];
  const diff = l != null && h != null ? (l - h).toFixed(2) : "n/a";
  return `| ${d} | ${fmt(l, 2)} | ${fmt(h, 2)} | ${diff} |`;
}).join("\n")}

## 3. Category-Wise Score Comparison

| Category | Luna 6 | Haiku | Diff (Luna − Haiku) |
|---|---:|---:|---:|
${(Object.keys(SQL_CATEGORY_LABEL) as SqlBenchmarkCategory[])
  .map((c) => {
    const l = luna.byCategory[c];
    const h = haiku.byCategory[c];
    const diff = l != null && h != null ? (l - h).toFixed(2) : "n/a";
    return `| ${SQL_CATEGORY_LABEL[c]} | ${fmt(l, 2)} | ${fmt(h, 2)} | ${diff} |`;
  })
  .join("\n")}

## 4. Rubric Criterion Breakdown (Weighted Points)

| Criterion | Weight | Luna 6 | Haiku |
|---|---:|---:|---:|
${SQL_CRITERIA.map(
  (c) =>
    `| ${c.label} | ${c.weight} | ${fmt(luna.byCriterionWeighted[c.key], 2)} | ${fmt(haiku.byCriterionWeighted[c.key], 2)} |`,
).join("\n")}

## 5. Full Question × Dialect Comparison (75 Pairs)

| Question | Database | Luna 6 | Haiku | Winner |
|---|---|---:|---:|---|
${tableRows.join("\n")}
`;

  fs.writeFileSync(path.join(cfg.resultsDir, "benchmark-report.md"), md, "utf8");
  return md;
}

export function generateBeforeAfterReport(args: {
  beforeCfg: SqlBenchmarkConfig;
  afterCfg: SqlBenchmarkConfig;
  slot: ModelSlot;
  evalFile: string;
}): string {
  const beforeGens = latestOkByItem(
    readJsonl<SqlGenerationRecord>(path.join(args.beforeCfg.resultsDir, "responses.jsonl")),
    args.slot,
  );
  const afterGens = latestOkByItem(
    readJsonl<SqlGenerationRecord>(path.join(args.afterCfg.resultsDir, "responses.jsonl")),
    args.slot,
  );
  const evals = readJsonl<PairwiseSqlEvaluation>(args.evalFile).filter(
    (e) => e.status === "ok" && e.left && e.right,
  );
  const latestByKey = new Map<string, PairwiseSqlEvaluation>();
  for (const e of evals) latestByKey.set(e.itemKey, e);
  const uniqueEvals = [...latestByKey.values()];

  const before = computeSideMetrics(uniqueEvals, "left", "Before", beforeGens);
  const after = computeSideMetrics(uniqueEvals, "right", "After", afterGens);
  const ties = uniqueEvals.filter((e) => e.winner === "Tie").length;
  const delta = (a: number | null, b: number | null) =>
    a != null && b != null ? `${a - b >= 0 ? "+" : ""}${(a - b).toFixed(2)}` : "n/a";

  // Query optimization questions: SQL-20 & SQL-25
  const optIds = new Set(["SQL-20", "SQL-25"]);
  const optBefore = mean(
    uniqueEvals
      .filter((e) => optIds.has(e.questionId) && e.left)
      .map((e) => e.left!.total),
  );
  const optAfter = mean(
    uniqueEvals
      .filter((e) => optIds.has(e.questionId) && e.right)
      .map((e) => e.right!.total),
  );

  const summary = {
    slot: args.slot,
    model: args.slot === "luna" ? args.afterCfg.lunaModel : args.afterCfg.haikuModel,
    judgeModel: args.afterCfg.judgeModel,
    evaluatedPairs: uniqueEvals.length,
    ties,
    before,
    after,
    queryOptimizationScore: { before: optBefore, after: optAfter },
  };
  fs.writeFileSync(
    path.join(args.afterCfg.resultsDir, "before-after-summary.json"),
    JSON.stringify(summary, null, 2),
    "utf8",
  );

  const md = `# Before vs After Optimization Report — ${args.slot === "luna" ? "Luna 6" : "Haiku"} (\`${summary.model}\`)

- **Evaluated pairs:** ${uniqueEvals.length} / 75 (25 questions × 3 dialects)
- **Independent blind judge:** \`${args.afterCfg.judgeModel}\`
- **Head-to-head:** After wins **${after.wins}**, Before wins **${before.wins}**, Ties **${ties}**

## Key Metrics — Before vs After

| Metric | Before Optimization | After Optimization | Delta |
|---|---:|---:|---:|
| Overall answer score ( / 100) | ${fmt(before.avgScore, 2)} | ${fmt(after.avgScore, 2)} | ${delta(after.avgScore, before.avgScore)} |
| SQL correctness ( / 25) | ${fmt(before.byCriterionWeighted.sql_query_correctness, 2)} | ${fmt(after.byCriterionWeighted.sql_query_correctness, 2)} | ${delta(after.byCriterionWeighted.sql_query_correctness, before.byCriterionWeighted.sql_query_correctness)} |
| Dialect compatibility score ( / 15) | ${fmt(before.byCriterionWeighted.dialect_compatibility, 2)} | ${fmt(after.byCriterionWeighted.dialect_compatibility, 2)} | ${delta(after.byCriterionWeighted.dialect_compatibility, before.byCriterionWeighted.dialect_compatibility)} |
| Dialect compatibility rate (0 violations) | ${pct(before.dialectCompatibleCount, before.dialectTotalChecked)} | ${pct(after.dialectCompatibleCount, after.dialectTotalChecked)} | — |
| Query generated on query-writing asks | ${pct(before.queryGeneratedCount, before.queryExpectedCount)} | ${pct(after.queryGeneratedCount, after.queryExpectedCount)} | — |
| SQLite 3.50.4 execution success rate | ${pct(before.sqlitePassCount, before.sqliteExecutedCount)} | ${pct(after.sqlitePassCount, after.sqliteExecutedCount)} | — |
| Advanced SQL score ( / 100) | ${fmt(before.byCategory.advanced_sql, 2)} | ${fmt(after.byCategory.advanced_sql, 2)} | ${delta(after.byCategory.advanced_sql, before.byCategory.advanced_sql)} |
| Query optimization score (Q20 & Q25 / 100) | ${fmt(optBefore, 2)} | ${fmt(optAfter, 2)} | ${delta(optAfter, optBefore)} |
| Edge-case handling ( / 10) | ${fmt(before.byCriterionWeighted.edge_cases, 2)} | ${fmt(after.byCriterionWeighted.edge_cases, 2)} | ${delta(after.byCriterionWeighted.edge_cases, before.byCriterionWeighted.edge_cases)} |
| Average latency (ms) | ${fmt(before.avgLatencyMs, 0)} | ${fmt(after.avgLatencyMs, 0)} | ${delta(after.avgLatencyMs, before.avgLatencyMs)} |
| Average input / output tokens | ${fmt(before.avgInputTokens, 1)} / ${fmt(before.avgOutputTokens, 1)} | ${fmt(after.avgInputTokens, 1)} / ${fmt(after.avgOutputTokens, 1)} | — |
| Average API cost | ${before.avgCostUsd == null ? "n/a (pricing env unset)" : `$${before.avgCostUsd.toFixed(6)}`} | ${after.avgCostUsd == null ? "n/a (pricing env unset)" : `$${after.avgCostUsd.toFixed(6)}`} | — |

## Dialect-Wise Improvement

| Database Dialect | Before | After | Delta |
|---|---:|---:|---:|
${SQL_DIALECTS.map((d) => `| ${d} | ${fmt(before.byDialect[d], 2)} | ${fmt(after.byDialect[d], 2)} | ${delta(after.byDialect[d], before.byDialect[d])} |`).join("\n")}

## Category-Wise Improvement

| Category | Before | After | Delta |
|---|---:|---:|---:|
${(Object.keys(SQL_CATEGORY_LABEL) as SqlBenchmarkCategory[])
  .map(
    (c) =>
      `| ${SQL_CATEGORY_LABEL[c]} | ${fmt(before.byCategory[c], 2)} | ${fmt(after.byCategory[c], 2)} | ${delta(after.byCategory[c], before.byCategory[c])} |`,
  )
  .join("\n")}
`;

  fs.writeFileSync(path.join(args.afterCfg.resultsDir, "before-after-report.md"), md, "utf8");
  return md;
}

/**
 * SQL & Database Luna 6 vs Haiku Benchmark CLI.
 *
 *   npx tsx benchmarks/sql-luna-vs-haiku/cli.ts check
 *   npx tsx benchmarks/sql-luna-vs-haiku/cli.ts dry --run baseline
 *   npx tsx benchmarks/sql-luna-vs-haiku/cli.ts run --run baseline --concurrency 4
 *   npx tsx benchmarks/sql-luna-vs-haiku/cli.ts validate --run baseline
 *   npx tsx benchmarks/sql-luna-vs-haiku/cli.ts eval --run baseline --concurrency 4
 *   npx tsx benchmarks/sql-luna-vs-haiku/cli.ts report --run baseline
 *   npx tsx benchmarks/sql-luna-vs-haiku/cli.ts all --run baseline --concurrency 4
 *   npx tsx benchmarks/sql-luna-vs-haiku/cli.ts compare --before baseline --after optimized --slot luna --concurrency 4
 */
import fs from "node:fs";
import path from "node:path";
import { describeProviderReadiness, loadSqlBenchmarkConfig } from "./config";
import { runSqlPairwiseEvaluation } from "./evaluator";
import { buildSharedSqlPrompt, type BuiltSqlPrompt } from "./prompts";
import {
  SQL_BENCHMARK_QUESTIONS,
  SQL_DIALECTS,
  type SqlBenchmarkQuestion,
  type SqlDialect,
} from "./questions";
import { generateBeforeAfterReport, generateLunaVsHaikuReport } from "./report";
import {
  callSqlModelOnce,
  readJsonl,
  runSqlGeneration,
  type ModelSlot,
  type SqlGenerationRecord,
} from "./runner";
import { validateSqlAnswersBatch, type SqlValidationResult } from "./sql-validator";

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index > -1 ? process.argv[index + 1] : undefined;
}

function slotsFromArg(): ModelSlot[] {
  const raw = arg("slot") || "both";
  if (raw === "luna" || raw === "haiku") return [raw];
  return ["luna", "haiku"];
}

function selectedQuestions(): SqlBenchmarkQuestion[] {
  const ids = arg("ids");
  if (!ids) return [...SQL_BENCHMARK_QUESTIONS];
  const set = new Set(ids.split(",").map((s) => s.trim()));
  return SQL_BENCHMARK_QUESTIONS.filter((q) => set.has(q.id));
}

function selectedDialects(): SqlDialect[] {
  const raw = arg("dialects");
  if (!raw) return [...SQL_DIALECTS];
  const set = new Set(raw.split(",").map((s) => s.trim().toLowerCase()));
  return SQL_DIALECTS.filter((d) => set.has(d.toLowerCase()));
}

function buildAllPrompts(runName: string): {
  items: Array<{ question: SqlBenchmarkQuestion; dialect: SqlDialect }>;
  prompts: BuiltSqlPrompt[];
} {
  const retargetToSqlRound =
    !process.argv.includes("--no-retarget") && runName === "baseline";
  const qs = selectedQuestions();
  const ds = selectedDialects();
  const items: Array<{ question: SqlBenchmarkQuestion; dialect: SqlDialect }> = [];
  const prompts: BuiltSqlPrompt[] = [];
  for (const dialect of ds) {
    for (const question of qs) {
      items.push({ question, dialect });
      prompts.push(buildSharedSqlPrompt(question, dialect, { retargetToSqlRound }));
    }
  }
  return { items, prompts };
}

function latestOkByItem(
  rows: SqlGenerationRecord[],
  slot: ModelSlot,
): Map<string, SqlGenerationRecord> {
  const map = new Map<string, SqlGenerationRecord>();
  for (const r of rows) {
    if (r.status === "ok" && r.slot === slot) map.set(r.itemKey, r);
  }
  return map;
}

async function cmdCheck(runName: string) {
  const cfg = loadSqlBenchmarkConfig(runName);
  console.log(JSON.stringify(describeProviderReadiness(cfg), null, 2));
  if (!process.argv.includes("--live")) return;
  const built = buildSharedSqlPrompt(SQL_BENCHMARK_QUESTIONS[5]!, "PostgreSQL", {
    retargetToSqlRound: runName === "baseline",
  });
  console.log(`Live probe ${built.itemKey} maxTokens=${built.maxOutputTokens}`);
  const [luna, haiku] = await Promise.all([
    callSqlModelOnce({ slot: "luna", modelId: cfg.lunaModel, built, cfg, maxRetries: 1 }),
    callSqlModelOnce({ slot: "haiku", modelId: cfg.haikuModel, built, cfg, maxRetries: 1 }),
  ]);
  console.log(
    `Luna  ${luna.status} ${luna.latencyMs}ms words=${luna.spokenWordCount} in=${luna.inputTokens} out=${luna.outputTokens} fence=[${luna.fenceTags}] ${luna.error ?? ""}`,
  );
  console.log(
    `Haiku ${haiku.status} ${haiku.latencyMs}ms words=${haiku.spokenWordCount} in=${haiku.inputTokens} out=${haiku.outputTokens} fence=[${haiku.fenceTags}] ${haiku.error ?? ""}`,
  );
}

function cmdDry(runName: string) {
  const cfg = loadSqlBenchmarkConfig(runName);
  const { prompts } = buildAllPrompts(runName);
  const rows = prompts.map((p) => {
    const q = SQL_BENCHMARK_QUESTIONS.find((x) => x.id === p.questionId)!;
    return {
      itemKey: p.itemKey,
      questionId: p.questionId,
      dialect: p.dialect,
      expectsSqlQuery: q.expectsSqlQuery,
      productionRound: p.productionRound,
      productionNeedsFence: p.productionNeedsFence,
      productionExampleKind: p.productionExampleKind,
      productionAppliesDbContext: p.productionAppliesDbContext,
      lengthCategory: p.lengthTarget.category,
      words: `${p.lengthTarget.minWords}-${p.lengthTarget.maxWords}`,
      promptSha256: p.promptSha256.slice(0, 12),
    };
  });
  fs.mkdirSync(cfg.resultsDir, { recursive: true });
  fs.writeFileSync(path.join(cfg.resultsDir, "dry-run.json"), JSON.stringify(rows, null, 2), "utf8");

  // Print one clean table for PostgreSQL (routing is dialect-independent)
  const pgRows = rows.filter((r) => r.dialect === "PostgreSQL");
  console.log("ID     | prodRound           | expSQL | fence | dbCtx | exKind | length");
  console.log("-------+---------------------+--------+-------+-------+--------+----------------------------");
  for (const r of pgRows) {
    console.log(
      `${r.questionId} | ${r.productionRound.padEnd(19)} | ${String(r.expectsSqlQuery).padEnd(6)} | ${String(r.productionNeedsFence).padEnd(5)} | ${String(r.productionAppliesDbContext).padEnd(5)} | ${r.productionExampleKind.padEnd(6)} | ${r.lengthCategory} (${r.words}w)`,
    );
  }
  const misrouted = pgRows.filter((r) => r.productionRound !== "sql_database");
  const missingFence = pgRows.filter((r) => r.expectsSqlQuery && !r.productionNeedsFence);
  const missingDbCtx = pgRows.filter((r) => !r.productionAppliesDbContext);
  console.log(
    `\nAudit summary (${pgRows.length} Qs × ${SQL_DIALECTS.length} dialects = ${rows.length} pairs): misrouted=${misrouted.length}, queryAsksMissingFence=${missingFence.length}, missingDbContext=${missingDbCtx.length}`,
  );
}

function runValidationForRecords(
  records: SqlGenerationRecord[],
  suffixOverride?: string,
): Map<string, SqlValidationResult> {
  const qById = new Map(SQL_BENCHMARK_QUESTIONS.map((q) => [q.id, q]));
  const items = records
    .filter((r) => r.status === "ok" && qById.has(r.questionId))
    .map((r) => ({
      key: `${r.itemKey}|${suffixOverride ?? r.slot}`,
      question: qById.get(r.questionId)!,
      dialect: r.dialect,
      slot: suffixOverride ?? r.slot,
      answer: r.answer,
    }));
  return validateSqlAnswersBatch(items);
}

async function main() {
  const command = process.argv[2] || "check";
  const runName = arg("run") || "baseline";

  if (command === "check") {
    await cmdCheck(runName);
    return;
  }
  if (command === "dry") {
    cmdDry(runName);
    return;
  }

  const concurrency = Math.max(1, Number(arg("concurrency") || 4));

  if (command === "compare") {
    const beforeName = arg("before") || "baseline";
    const afterName = arg("after") || "optimized";
    const slot = (arg("slot") as ModelSlot) || "luna";
    const beforeCfg = loadSqlBenchmarkConfig(beforeName);
    const afterCfg = loadSqlBenchmarkConfig(afterName);
    const { items } = buildAllPrompts(afterName);

    const beforeGens = latestOkByItem(
      readJsonl<SqlGenerationRecord>(path.join(beforeCfg.resultsDir, "responses.jsonl")),
      slot,
    );
    const afterGens = latestOkByItem(
      readJsonl<SqlGenerationRecord>(path.join(afterCfg.resultsDir, "responses.jsonl")),
      slot,
    );
    const valBefore = runValidationForRecords([...beforeGens.values()], "before");
    const valAfter = runValidationForRecords([...afterGens.values()], "after");
    const validations = new Map<string, SqlValidationResult>([...valBefore, ...valAfter]);
    fs.writeFileSync(
      path.join(afterCfg.resultsDir, "validations-before-after.json"),
      JSON.stringify([...validations.values()], null, 2),
      "utf8",
    );

    const evalFile = path.join(afterCfg.resultsDir, "evaluations-before-after.jsonl");
    await runSqlPairwiseEvaluation({
      items,
      leftByItem: beforeGens,
      rightByItem: afterGens,
      validations,
      mode: "before_vs_after",
      leftLabel: "Before",
      rightLabel: "After",
      leftKeySuffix: "before",
      rightKeySuffix: "after",
      outFile: evalFile,
      cfg: afterCfg,
      concurrency,
    });
    console.log(
      generateBeforeAfterReport({ beforeCfg, afterCfg, slot, evalFile }),
    );
    return;
  }

  const cfg = loadSqlBenchmarkConfig(runName);
  const { items, prompts } = buildAllPrompts(runName);

  if (command === "run" || command === "all") {
    await runSqlGeneration({
      prompts,
      cfg,
      slots: slotsFromArg(),
      concurrency,
    });
  }

  if (command === "validate" || command === "eval" || command === "all") {
    const gens = readJsonl<SqlGenerationRecord>(path.join(cfg.resultsDir, "responses.jsonl"));
    const lunaByItem = latestOkByItem(gens, "luna");
    const haikuByItem = latestOkByItem(gens, "haiku");
    const validations = runValidationForRecords([
      ...lunaByItem.values(),
      ...haikuByItem.values(),
    ]);
    fs.writeFileSync(
      path.join(cfg.resultsDir, "validations.json"),
      JSON.stringify([...validations.values()], null, 2),
      "utf8",
    );
    console.log(`[sql-validate] validated ${validations.size} answers`);

    if (command === "eval" || command === "all") {
      await runSqlPairwiseEvaluation({
        items,
        leftByItem: lunaByItem,
        rightByItem: haikuByItem,
        validations,
        mode: "luna_vs_haiku",
        leftLabel: "Luna",
        rightLabel: "Haiku",
        leftKeySuffix: "luna",
        rightKeySuffix: "haiku",
        outFile: path.join(cfg.resultsDir, "evaluations.jsonl"),
        cfg,
        concurrency,
      });
    }
  }

  if (command === "report" || command === "all") {
    console.log(generateLunaVsHaikuReport(cfg));
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.stack || err.message : err);
  process.exit(1);
});

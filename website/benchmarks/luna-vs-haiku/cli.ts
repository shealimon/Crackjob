/**
 * CLI entry point for the isolated Luna vs Haiku 100-question technical benchmark.
 *
 * Commands:
 *   npx --yes tsx benchmarks/luna-vs-haiku/cli.ts check
 *   npx --yes tsx benchmarks/luna-vs-haiku/cli.ts dry    --run <name>
 *   npx --yes tsx benchmarks/luna-vs-haiku/cli.ts run    --run <name> [--concurrency N] [--ids Q001,Q002] [--limit N]
 *   npx --yes tsx benchmarks/luna-vs-haiku/cli.ts eval   --run <name> [--concurrency N] [--ids Q001,Q002] [--limit N]
 *   npx --yes tsx benchmarks/luna-vs-haiku/cli.ts report --run <name>
 *   npx --yes tsx benchmarks/luna-vs-haiku/cli.ts all    --run <name> [--concurrency N]
 */
import fs from "node:fs";
import path from "node:path";
import { describeProviderReadiness, loadBenchmarkConfig } from "./config";
import {
  BENCHMARK_QUESTIONS,
  EXPECTED_CATEGORY_COUNTS,
  type BenchmarkQuestion,
  type TopCategory,
} from "./dataset";
import { assignBlindOrder, runBlindEvaluation } from "./evaluator";
import { buildSharedBenchmarkPrompt } from "./prompts";
import { generateBenchmarkReport } from "./report";
import { callBenchmarkModelOnce, runGenerationBenchmark } from "./runner";

function getArg(name: string): string | undefined {
  const idx = process.argv.indexOf(`--${name}`);
  return idx > -1 ? process.argv[idx + 1] : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function selectQuestions(): BenchmarkQuestion[] {
  let qs = BENCHMARK_QUESTIONS;
  const ids = getArg("ids");
  if (ids) {
    const set = new Set(ids.split(",").map((s) => s.trim()));
    qs = qs.filter((q) => set.has(q.id));
  }
  const limit = Number(getArg("limit") || 0);
  if (limit > 0) qs = qs.slice(0, limit);
  return qs;
}

function validateDatasetIntegrity() {
  if (BENCHMARK_QUESTIONS.length !== 100) {
    throw new Error(`Expected exactly 100 questions, found ${BENCHMARK_QUESTIONS.length}`);
  }
  const ids = new Set<string>();
  const counts = new Map<TopCategory, number>();
  for (const q of BENCHMARK_QUESTIONS) {
    if (ids.has(q.id)) throw new Error(`Duplicate question ID: ${q.id}`);
    ids.add(q.id);
    counts.set(q.category, (counts.get(q.category) ?? 0) + 1);
  }
  for (const [cat, expected] of Object.entries(EXPECTED_CATEGORY_COUNTS) as Array<
    [TopCategory, number]
  >) {
    const got = counts.get(cat) ?? 0;
    if (got !== expected) {
      throw new Error(`Category "${cat}" has ${got} questions, expected ${expected}`);
    }
  }
}

async function cmdCheck(runName: string) {
  const cfg = loadBenchmarkConfig(runName);
  const readiness = describeProviderReadiness(cfg);
  console.log("Benchmark Provider Readiness:");
  console.log(JSON.stringify(readiness, null, 2));

  if (hasFlag("live")) {
    const probeQ = BENCHMARK_QUESTIONS[0]!;
    const built = buildSharedBenchmarkPrompt(probeQ, cfg);
    console.log(`\nLive probe on ${probeQ.id} (${cfg.lunaModel} & ${cfg.haikuModel})...`);
    const [l, h] = await Promise.all([
      callBenchmarkModelOnce({ slot: "luna", modelId: cfg.lunaModel, built, cfg, maxRetries: 1 }),
      callBenchmarkModelOnce({ slot: "haiku", modelId: cfg.haikuModel, built, cfg, maxRetries: 1 }),
    ]);
    console.log(
      `  Luna : status=${l.status} latency=${l.latencyMs}ms ttft=${l.ttftMs}ms in=${l.inputTokens} out=${l.outputTokens}${l.error ? ` err=${l.error}` : ""}`,
    );
    console.log(
      `  Haiku: status=${h.status} latency=${h.latencyMs}ms ttft=${h.ttftMs}ms in=${h.inputTokens} out=${h.outputTokens}${h.error ? ` err=${h.error}` : ""}`,
    );
  }
}

async function cmdDry(runName: string) {
  validateDatasetIntegrity();
  const cfg = loadBenchmarkConfig(runName);
  const qs = selectQuestions();

  const roundCounts = new Map<string, number>();
  const nonTech: Array<{ id: string; round: string; q: string }> = [];
  let lunaFirst = 0;
  let haikuFirst = 0;

  const preview = qs.map((q) => {
    const built = buildSharedBenchmarkPrompt(q, cfg);
    const blind = assignBlindOrder(q.id);
    if (blind.A === "luna") lunaFirst += 1;
    else haikuFirst += 1;

    roundCounts.set(built.detectedRound, (roundCounts.get(built.detectedRound) ?? 0) + 1);
    if (built.detectedRound !== "technical_screening" && built.detectedRound !== "sql_database") {
      nonTech.push({ id: q.id, round: built.detectedRound, q: q.question });
    }
    return {
      id: q.id,
      category: q.category,
      subCategory: q.subCategory,
      language: q.language,
      codeLanguageSetting: built.codeLanguage,
      questionType: q.questionType,
      detectedRound: built.detectedRound,
      maxOutputTokens: built.maxOutputTokens,
      exampleFenceRequired: built.exampleFenceRequired,
      targetWords: `${built.lengthTarget.minWords}-${built.lengthTarget.maxWords}`,
      lengthCategory: built.lengthTarget.category,
      blindOrder: blind,
    };
  });

  fs.mkdirSync(cfg.resultsDir, { recursive: true });
  fs.writeFileSync(
    path.join(cfg.resultsDir, "dry-run-routing.json"),
    JSON.stringify(preview, null, 2),
    "utf8",
  );

  console.log(`Dataset integrity: OK (${BENCHMARK_QUESTIONS.length} questions, all 15 categories match target distribution)`);
  console.log(`Blind 50/50 split: Answer A = Luna (${lunaFirst}) / Haiku (${haikuFirst})`);
  console.log("Production round routing:");
  for (const [rd, count] of [...roundCounts.entries()].sort()) {
    console.log(`  ${rd.padEnd(22)} ${count}`);
  }
  if (nonTech.length > 0) {
    console.log(`\nWARNING: ${nonTech.length} question(s) routed outside technical_screening/sql_database:`);
    for (const item of nonTech) {
      console.log(`  ${item.id} -> ${item.round}: ${item.q}`);
    }
  } else {
    console.log("\nAll 100 questions route cleanly to technical_screening or sql_database!");
  }
}

async function main() {
  const cmd = process.argv[2];
  const runName = getArg("run") || "v1";
  const concurrency = Math.max(1, Number(getArg("concurrency") || 4));

  if (!cmd || !["check", "dry", "run", "eval", "report", "all"].includes(cmd)) {
    console.log(
      "Usage: npx --yes tsx benchmarks/luna-vs-haiku/cli.ts <check|dry|run|eval|report|all> --run <name> [--concurrency N] [--ids ...] [--limit N] [--live]",
    );
    process.exit(1);
  }

  if (cmd === "check") {
    await cmdCheck(runName);
    return;
  }

  if (cmd === "dry") {
    await cmdDry(runName);
    return;
  }

  validateDatasetIntegrity();
  const cfg = loadBenchmarkConfig(runName);
  const qs = selectQuestions();

  if (cmd === "run" || cmd === "all") {
    const genRes = await runGenerationBenchmark({
      questions: qs,
      cfg,
      concurrency,
      retryErrors: !hasFlag("no-retry-errors"),
    });
    if (cmd === "all" && genRes.okCount < qs.length * 2) {
      console.error(
        `\n[benchmark] Only ${genRes.okCount}/${qs.length * 2} answers succeeded. Re-run to retry failed items before finalizing.`,
      );
    }
  }

  if (cmd === "eval" || cmd === "all") {
    await runBlindEvaluation({
      questions: qs,
      cfg,
      concurrency,
      retryErrors: !hasFlag("no-retry-errors"),
    });
  }

  if (cmd === "report" || cmd === "all") {
    const out = generateBenchmarkReport({ questions: qs, cfg, runName });
    console.log(
      `\n[report] Complete paired evaluations: ${out.completeCount}/${out.totalQuestions}\n` +
        `  JSON  : ${path.relative(process.cwd(), out.jsonPath)}\n` +
        `  CSV   : ${path.relative(process.cwd(), out.csvPath)}\n` +
        `  Report: ${path.relative(process.cwd(), out.reportPath)}`,
    );
  }
}

main().catch((err) => {
  console.error("FATAL:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});

/**
 * HR screening Luna vs Haiku benchmark.
 *
 *   npx tsx benchmarks/hr-luna-vs-haiku/cli.ts check
 *   npx tsx benchmarks/hr-luna-vs-haiku/cli.ts dry --run baseline
 *   npx tsx benchmarks/hr-luna-vs-haiku/cli.ts run --run baseline --concurrency 3
 *   npx tsx benchmarks/hr-luna-vs-haiku/cli.ts eval --run baseline --concurrency 2
 *   npx tsx benchmarks/hr-luna-vs-haiku/cli.ts report --run baseline
 *   npx tsx benchmarks/hr-luna-vs-haiku/cli.ts all --run baseline --concurrency 3
 */
import fs from "node:fs";
import path from "node:path";
import { describeProviderReadiness, loadHrBenchmarkConfig } from "./config";
import { runHrEvaluation } from "./evaluator";
import { buildSharedHrPrompt } from "./prompts";
import { HR_BENCHMARK_QUESTIONS } from "./questions";
import { generateHrReport } from "./report";
import { callHrModelOnce, runHrGeneration, type ModelSlot } from "./runner";

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index > -1 ? process.argv[index + 1] : undefined;
}

function slotsFromArg(): ModelSlot[] {
  const raw = arg("slot") || "both";
  if (raw === "luna" || raw === "haiku") return [raw];
  return ["luna", "haiku"];
}

function selectedQuestions() {
  const ids = arg("ids");
  if (!ids) return HR_BENCHMARK_QUESTIONS;
  const set = new Set(ids.split(",").map((id) => id.trim()));
  return HR_BENCHMARK_QUESTIONS.filter((q) => set.has(q.id));
}

async function cmdCheck(runName: string) {
  const cfg = loadHrBenchmarkConfig(runName);
  console.log(JSON.stringify(describeProviderReadiness(cfg), null, 2));
  if (!process.argv.includes("--live")) return;
  const built = buildSharedHrPrompt(HR_BENCHMARK_QUESTIONS[0]!);
  console.log(`Live probe ${built.questionId} maxTokens=${built.maxOutputTokens}`);
  const [luna, haiku] = await Promise.all([
    callHrModelOnce({ slot: "luna", modelId: cfg.lunaModel, built, cfg, maxRetries: 1 }),
    callHrModelOnce({ slot: "haiku", modelId: cfg.haikuModel, built, cfg, maxRetries: 1 }),
  ]);
  console.log(`Luna ${luna.status} ${luna.latencyMs}ms words=${luna.wordCount} in=${luna.inputTokens} out=${luna.outputTokens} ${luna.error ?? ""}`);
  console.log(`Haiku ${haiku.status} ${haiku.latencyMs}ms words=${haiku.wordCount} in=${haiku.inputTokens} out=${haiku.outputTokens} ${haiku.error ?? ""}`);
  console.log(`Same prompt: ${luna.promptSha256 === haiku.promptSha256}`);
}

function cmdDry(runName: string) {
  const cfg = loadHrBenchmarkConfig(runName);
  const rows = selectedQuestions().map((q) => {
    const built = buildSharedHrPrompt(q);
    const lunaMessages = JSON.stringify(built.messages);
    return {
      id: q.id,
      question: q.question,
      productionRound: built.productionRound,
      promptRound: built.promptRound,
      retargetedToHr: built.retargetedToHr,
      maxOutputTokens: built.maxOutputTokens,
      lengthCategory: built.lengthTarget.category,
      words: `${built.lengthTarget.minWords}-${built.lengthTarget.maxWords}`,
      seconds: `${built.lengthTarget.minSeconds}-${built.lengthTarget.maxSeconds}`,
      hasHrBlock: built.userPrompt.includes("HR / RECRUITER SCREENING — FULL ANSWER TURN"),
      hasResume: built.userPrompt.includes("Ledgerly Payments"),
      promptSha256: built.promptSha256.slice(0, 12),
      identicalMessages: lunaMessages === JSON.stringify(built.messages),
    };
  });
  fs.mkdirSync(cfg.resultsDir, { recursive: true });
  fs.writeFileSync(path.join(cfg.resultsDir, "dry-run.json"), JSON.stringify(rows, null, 2), "utf8");
  const sample = buildSharedHrPrompt(HR_BENCHMARK_QUESTIONS[0]!);
  fs.writeFileSync(path.join(cfg.resultsDir, "prompt-snapshot-hr01.txt"), `${sample.systemPrompt}\n\n===== USER =====\n\n${sample.userPrompt}`, "utf8");
  for (const row of rows) {
    console.log(
      `${row.id} prod=${row.productionRound.padEnd(20)} hrBlock=${row.hasHrBlock} resume=${row.hasResume} ${row.lengthCategory} ${row.seconds}s tokens=${row.maxOutputTokens}${row.retargetedToHr ? " retargeted" : ""}`,
    );
  }
  const bad = rows.filter((row) => !row.hasHrBlock || !row.hasResume);
  if (bad.length) throw new Error(`${bad.length} questions missing HR block or resume`);
  console.log(`Dry run ok: ${rows.length} questions, shared max tokens ${rows[0]?.maxOutputTokens}`);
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
  const cfg = loadHrBenchmarkConfig(runName);
  const questions = selectedQuestions();
  const built = questions.map((q) => buildSharedHrPrompt(q));
  const concurrency = Math.max(1, Number(arg("concurrency") || 3));
  if (command === "run" || command === "all") {
    await runHrGeneration({ questions: built, cfg, slots: slotsFromArg(), concurrency });
  }
  if (command === "eval" || command === "all") {
    if (slotsFromArg().length < 2 && command === "eval") {
      console.log("Eval compares both models. Ignoring --slot and scoring stored pairs.");
    }
    await runHrEvaluation({
      questions,
      builtById: new Map(built.map((row) => [row.questionId, row])),
      generations: (await import("./runner")).readJsonl(path.join(cfg.resultsDir, "responses.jsonl")),
      cfg,
      concurrency: Math.max(1, Number(arg("concurrency") || 2)),
    });
  }
  if (command === "report" || command === "all") {
    console.log(generateHrReport(cfg));
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

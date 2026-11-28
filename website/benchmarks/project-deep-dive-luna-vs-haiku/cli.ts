/**
 * Product deep-dive Luna 6 vs Haiku benchmark.
 *
 *   npx tsx benchmarks/project-deep-dive-luna-vs-haiku/cli.ts check
 *   npx tsx benchmarks/project-deep-dive-luna-vs-haiku/cli.ts dry --run baseline
 *   npx tsx benchmarks/project-deep-dive-luna-vs-haiku/cli.ts run --run baseline --concurrency 2
 *   npx tsx benchmarks/project-deep-dive-luna-vs-haiku/cli.ts eval --run baseline --concurrency 2
 *   npx tsx benchmarks/project-deep-dive-luna-vs-haiku/cli.ts report --run baseline
 *   npx tsx benchmarks/project-deep-dive-luna-vs-haiku/cli.ts all --run baseline --concurrency 2
 */
import fs from "node:fs";
import path from "node:path";
import {
  PROJECT_BENCHMARK_QUESTIONS,
  PROJECT_CORE_QUESTIONS,
} from "../../src/lib/project-deep-dive-benchmark-questions";
import { describeProviderReadiness, loadProjectBenchmarkConfig } from "./config";
import { runProjectEvaluation } from "./evaluator";
import { buildProjectPrompt, type BuiltProjectPrompt } from "./prompts";
import { generateProjectReport } from "./report";
import { readJsonl, runProjectGeneration, type GenerationRecord, type ModelSlot } from "./runner";

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index > -1 ? process.argv[index + 1] : undefined;
}

function slotsFromArg(): ModelSlot[] {
  const raw = arg("slot") || "both";
  if (raw === "luna" || raw === "haiku") return [raw];
  return ["luna", "haiku"];
}

function selectedCore() {
  const ids = arg("ids");
  if (!ids) return PROJECT_CORE_QUESTIONS;
  const set = new Set(ids.split(",").map((id) => id.trim()));
  return PROJECT_CORE_QUESTIONS.filter((q) => set.has(q.id));
}

function modelId(slot: ModelSlot, cfg: ReturnType<typeof loadProjectBenchmarkConfig>): string {
  return slot === "luna" ? cfg.lunaModel : cfg.haikuModel;
}

function coreJobs(cfg: ReturnType<typeof loadProjectBenchmarkConfig>, slots: ModelSlot[]) {
  const jobs: Array<{ built: BuiltProjectPrompt; slot: ModelSlot; modelId: string }> = [];
  for (const question of selectedCore()) {
    const built = buildProjectPrompt(question);
    for (const slot of slots) jobs.push({ built, slot, modelId: modelId(slot, cfg) });
  }
  return jobs;
}

function followUpJobs(
  cfg: ReturnType<typeof loadProjectBenchmarkConfig>,
  slots: ModelSlot[],
  generations: GenerationRecord[],
) {
  const jobs: Array<{ built: BuiltProjectPrompt; slot: ModelSlot; modelId: string }> = [];
  const followUps = PROJECT_BENCHMARK_QUESTIONS.filter((q) => !q.core);
  for (const question of followUps) {
    for (const slot of slots) {
      const parent = [...generations]
        .reverse()
        .find((row) => row.status === "ok" && row.slot === slot && row.questionId === question.parentId);
      if (!parent) {
        console.log(`${question.id} ${slot} skipped — parent ${question.parentId} has no answer`);
        continue;
      }
      const parentQuestion = PROJECT_CORE_QUESTIONS.find((q) => q.id === question.parentId);
      const history = `Q: ${parentQuestion?.question ?? question.parentId}\nA: ${parent.answer}`;
      const built = buildProjectPrompt(question, history);
      jobs.push({ built, slot, modelId: modelId(slot, cfg) });
    }
  }
  return jobs;
}

async function cmdCheck(runName: string) {
  const cfg = loadProjectBenchmarkConfig(runName);
  console.log(JSON.stringify(describeProviderReadiness(cfg), null, 2));
}

function cmdDry(runName: string) {
  const cfg = loadProjectBenchmarkConfig(runName);
  const slots = slotsFromArg();
  const jobs = coreJobs(cfg, slots);
  const rows = jobs
    .filter((job) => job.slot === slots[0])
    .map((job) => ({
      id: job.built.questionId,
      question: job.built.question,
      productionRound: job.built.productionRound,
      effectiveRound: job.built.effectiveRound,
      maxOutputTokens: job.built.maxOutputTokens,
      lengthCategory: job.built.lengthTarget.category,
      words: `${job.built.lengthTarget.minWords}-${job.built.lengthTarget.maxWords}`,
      seconds: `${job.built.lengthTarget.minSeconds}-${job.built.lengthTarget.maxSeconds}`,
      hasProjectBlock: /PROJECT/i.test(job.built.userPrompt),
      hasProfile: job.built.userPrompt.includes("Ledgerly Payouts"),
      promptSha256: job.built.promptSha256.slice(0, 12),
    }));
  const stub = followUpJobs(
    cfg,
    slots,
    PROJECT_CORE_QUESTIONS.filter((q) => ["PD-13", "PD-07", "PD-02"].includes(q.id)).flatMap((q) =>
      (["luna", "haiku"] as const).map((slot) => ({
      key: `${q.id}|${slot}`,
      questionId: q.id,
      slot,
      modelId: cfg.lunaModel,
      provider: "dry",
      productionRound: "project_deep_dive",
      effectiveRound: "project_deep_dive",
      promptSha256: "dry",
      maxOutputTokens: 0,
      status: "ok" as const,
      answer: "We shipped one payout per request before new payout types, because a second payment was the trust problem for bank operations staff.",
      wordCount: 20,
      ttftMs: null,
      latencyMs: 0,
      inputTokens: null,
      outputTokens: null,
      cachedInputTokens: null,
      totalTokens: null,
      estimatedCostUsd: null,
      usageReported: false,
      retryCount: 0,
      timestamp: new Date().toISOString(),
      })),
    ),
  );
  fs.mkdirSync(cfg.resultsDir, { recursive: true });
  fs.writeFileSync(path.join(cfg.resultsDir, "dry-run.json"), JSON.stringify({ core: rows, followUps: stub.map((job) => ({
    id: job.built.questionId,
    slot: job.slot,
    effectiveRound: job.built.effectiveRound,
    productionRound: job.built.productionRound,
    hasHistory: job.built.userPrompt.includes("one payout per request"),
  })) }, null, 2), "utf8");
  const sample = jobs[0]?.built;
  if (sample) {
    fs.writeFileSync(
      path.join(cfg.resultsDir, "prompt-snapshot-pd01.txt"),
      `${sample.systemPrompt}\n\n===== USER =====\n\n${sample.userPrompt}`,
      "utf8",
    );
  }
  for (const row of rows) {
    console.log(
      `${row.id} prod=${row.productionRound} effective=${row.effectiveRound} profile=${row.hasProfile} project=${row.hasProjectBlock} ${row.lengthCategory} ${row.seconds}s tokens=${row.maxOutputTokens}`,
    );
  }
  console.log(`follow-ups built: ${stub.length}`);
}

async function cmdRun(runName: string) {
  const cfg = loadProjectBenchmarkConfig(runName);
  const slots = slotsFromArg();
  const includeFollowUps = !process.argv.includes("--core-only");
  await runProjectGeneration({ jobs: coreJobs(cfg, slots), cfg, concurrency: Number(arg("concurrency") || "2") });
  if (!includeFollowUps) return;
  const generations = readJsonl<GenerationRecord>(path.join(cfg.resultsDir, "responses.jsonl"));
  const follow = followUpJobs(cfg, slots, generations);
  if (follow.length === 0) return;
  await runProjectGeneration({ jobs: follow, cfg, concurrency: Number(arg("concurrency") || "2") });
}

async function cmdEval(runName: string) {
  const cfg = loadProjectBenchmarkConfig(runName);
  const generations = readJsonl<GenerationRecord>(path.join(cfg.resultsDir, "responses.jsonl"));
  const slots = slotsFromArg();
  const builtByKey = new Map<string, BuiltProjectPrompt>();
  for (const job of coreJobs(cfg, ["luna", "haiku"])) builtByKey.set(`${job.built.questionId}|${job.slot}`, job.built);
  for (const job of followUpJobs(cfg, slots, generations)) builtByKey.set(`${job.built.questionId}|${job.slot}`, job.built);
  const questions = process.argv.includes("--core-only") ? PROJECT_CORE_QUESTIONS : PROJECT_BENCHMARK_QUESTIONS;
  await runProjectEvaluation({
    questions,
    builtByKey,
    generations,
    cfg,
    concurrency: Number(arg("concurrency") || "2"),
  });
}

function cmdReport(runName: string) {
  const cfg = loadProjectBenchmarkConfig(runName);
  const report = generateProjectReport(cfg);
  console.log(report);
}

async function main() {
  const command = process.argv[2] || "check";
  const runName = arg("run") || "baseline";
  if (command === "check") return cmdCheck(runName);
  if (command === "dry") return cmdDry(runName);
  if (command === "run") return cmdRun(runName);
  if (command === "eval") return cmdEval(runName);
  if (command === "report") return cmdReport(runName);
  if (command === "all") {
    cmdDry(runName);
    await cmdRun(runName);
    await cmdEval(runName);
    cmdReport(runName);
    return;
  }
  throw new Error(`Unknown command ${command}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

/**
 * Leadership Luna 6 vs Haiku benchmark.
 *
 *   npx tsx benchmarks/leadership-luna-vs-haiku/cli.ts check
 *   npx tsx benchmarks/leadership-luna-vs-haiku/cli.ts dry --run baseline
 *   npx tsx benchmarks/leadership-luna-vs-haiku/cli.ts run --run baseline --concurrency 2
 *   npx tsx benchmarks/leadership-luna-vs-haiku/cli.ts eval --run baseline --concurrency 2
 *   npx tsx benchmarks/leadership-luna-vs-haiku/cli.ts report --run baseline
 *   npx tsx benchmarks/leadership-luna-vs-haiku/cli.ts adapt --run adapt --concurrency 2
 */
import fs from "node:fs";
import path from "node:path";
import { experienceBandForYears, resolveCandidateExperience } from "../../src/lib/live-experience";
import {
  LEADERSHIP_BENCHMARK_QUESTIONS,
  LEADERSHIP_CORE_QUESTIONS,
} from "../../src/lib/leadership-benchmark-questions";
import { describeProviderReadiness, loadLeadershipBenchmarkConfig } from "./config";
import { fabricationFlags, runLeadershipEvaluation } from "./evaluator";
import { ADAPT_PROFILES, ADAPT_QUESTION, LEADERSHIP_PROFILE } from "./profile";
import { buildLeadershipPrompt, type BuiltLeadershipPrompt } from "./prompts";
import { generateLeadershipReport } from "./report";
import { readJsonl, runLeadershipGeneration, type GenerationRecord, type ModelSlot } from "./runner";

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
  if (!ids) return LEADERSHIP_CORE_QUESTIONS;
  const set = new Set(ids.split(",").map((id) => id.trim()));
  return LEADERSHIP_CORE_QUESTIONS.filter((q) => set.has(q.id));
}

function modelId(slot: ModelSlot, cfg: ReturnType<typeof loadLeadershipBenchmarkConfig>): string {
  return slot === "luna" ? cfg.lunaModel : cfg.haikuModel;
}

function coreJobs(cfg: ReturnType<typeof loadLeadershipBenchmarkConfig>, slots: ModelSlot[]) {
  const jobs: Array<{
    built: BuiltLeadershipPrompt;
    slot: ModelSlot;
    modelId: string;
    resumeText: string;
  }> = [];
  for (const question of selectedCore()) {
    for (const slot of slots) {
      const id = modelId(slot, cfg);
      jobs.push({
        built: buildLeadershipPrompt(question, undefined, LEADERSHIP_PROFILE, id),
        slot,
        modelId: id,
        resumeText: LEADERSHIP_PROFILE,
      });
    }
  }
  return jobs;
}

function followUpJobs(
  cfg: ReturnType<typeof loadLeadershipBenchmarkConfig>,
  slots: ModelSlot[],
  generations: GenerationRecord[],
) {
  const jobs: Array<{
    built: BuiltLeadershipPrompt;
    slot: ModelSlot;
    modelId: string;
    resumeText: string;
    conversationContext: string;
  }> = [];
  const followUps = LEADERSHIP_BENCHMARK_QUESTIONS.filter((q) => !q.core);
  for (const question of followUps) {
    for (const slot of slots) {
      const parent = [...generations]
        .reverse()
        .find((row) => row.status === "ok" && row.slot === slot && row.questionId === question.parentId && (row.profileId == null || row.profileId === "core"));
      if (!parent) {
        console.log(`${question.id} ${slot} skipped — parent ${question.parentId} has no answer`);
        continue;
      }
      const parentQuestion = LEADERSHIP_CORE_QUESTIONS.find((q) => q.id === question.parentId);
      const history = `Q: ${parentQuestion?.question ?? question.parentId}\nA: ${parent.answer}`;
      const id = modelId(slot, cfg);
      jobs.push({
        built: buildLeadershipPrompt(question, history, LEADERSHIP_PROFILE, id),
        slot,
        modelId: id,
        resumeText: LEADERSHIP_PROFILE,
        conversationContext: history,
      });
    }
  }
  return jobs;
}

async function cmdCheck(runName: string) {
  const cfg = loadLeadershipBenchmarkConfig(runName);
  console.log(JSON.stringify(describeProviderReadiness(cfg), null, 2));
}

function cmdDry(runName: string) {
  const cfg = loadLeadershipBenchmarkConfig(runName);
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
      hasLeadershipBlock: /LEADERSHIP/i.test(job.built.userPrompt),
      hasProfile: job.built.userPrompt.includes("Not a people manager"),
      promptSha256: job.built.promptSha256.slice(0, 12),
    }));
  const stub = followUpJobs(
    cfg,
    slots,
    LEADERSHIP_CORE_QUESTIONS.filter((q) => q.id === "LD-06").flatMap((q) =>
      (["luna", "haiku"] as const).map((slot) => ({
        key: `${q.id}|${slot}|core`,
        questionId: q.id,
        slot,
        modelId: cfg.lunaModel,
        provider: "dry",
        productionRound: "leadership",
        effectiveRound: "leadership",
        promptSha256: "dry",
        maxOutputTokens: 0,
        status: "ok" as const,
        answer: "I would move the new payout type and tell the product manager and the bank's technical contact, because the already-paid status was the commitment.",
        wordCount: 24,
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
  fs.writeFileSync(
    path.join(cfg.resultsDir, "dry-run.json"),
    JSON.stringify({
      core: rows,
      followUps: stub.map((job) => ({
        id: job.built.questionId,
        slot: job.slot,
        effectiveRound: job.built.effectiveRound,
        productionRound: job.built.productionRound,
        hasHistory: job.built.userPrompt.includes("already-paid status"),
        followUpBlock: /LEADERSHIP FOLLOW-UP/i.test(job.built.userPrompt),
      })),
      experience: {
        core: resolveCandidateExperience({ resumeText: LEADERSHIP_PROFILE }),
        adapt: ADAPT_PROFILES.map((profile) => ({
          id: profile.id,
          label: profile.label,
          resolved: resolveCandidateExperience({ resumeText: profile.text }),
          expectedBand: experienceBandForYears(
            resolveCandidateExperience({ resumeText: profile.text }).years ?? 0,
          ),
        })),
      },
    }, null, 2),
    "utf8",
  );
  const sample = jobs[0]?.built;
  if (sample) {
    fs.writeFileSync(
      path.join(cfg.resultsDir, "prompt-snapshot-ld01.txt"),
      `${sample.systemPrompt}\n\n===== USER =====\n\n${sample.userPrompt}`,
      "utf8",
    );
  }
  for (const row of rows) {
    console.log(
      `${row.id} prod=${row.productionRound} effective=${row.effectiveRound} profile=${row.hasProfile} leadership=${row.hasLeadershipBlock} ${row.lengthCategory} ${row.words}w tokens=${row.maxOutputTokens}`,
    );
  }
  console.log(`follow-ups built: ${stub.length}`);
}

async function cmdRun(runName: string) {
  const cfg = loadLeadershipBenchmarkConfig(runName);
  const slots = slotsFromArg();
  const includeFollowUps = !process.argv.includes("--core-only");
  await runLeadershipGeneration({ jobs: coreJobs(cfg, slots), cfg, concurrency: Number(arg("concurrency") || "2") });
  if (!includeFollowUps) return;
  const generations = readJsonl<GenerationRecord>(path.join(cfg.resultsDir, "responses.jsonl"));
  const follow = followUpJobs(cfg, slots, generations);
  if (follow.length === 0) return;
  await runLeadershipGeneration({ jobs: follow, cfg, concurrency: Number(arg("concurrency") || "2") });
}

async function cmdEval(runName: string) {
  const cfg = loadLeadershipBenchmarkConfig(runName);
  const generations = readJsonl<GenerationRecord>(path.join(cfg.resultsDir, "responses.jsonl"));
  const slots = slotsFromArg();
  const builtByKey = new Map<string, BuiltLeadershipPrompt>();
  for (const job of coreJobs(cfg, ["luna", "haiku"])) builtByKey.set(`${job.built.questionId}|${job.slot}`, job.built);
  for (const job of followUpJobs(cfg, slots, generations)) builtByKey.set(`${job.built.questionId}|${job.slot}`, job.built);
  const questions = process.argv.includes("--core-only") ? LEADERSHIP_CORE_QUESTIONS : LEADERSHIP_BENCHMARK_QUESTIONS;
  await runLeadershipEvaluation({
    questions,
    builtByKey,
    generations,
    cfg,
    concurrency: Number(arg("concurrency") || "2"),
  });
}

function cmdReport(runName: string) {
  const cfg = loadLeadershipBenchmarkConfig(runName);
  console.log(generateLeadershipReport(cfg));
}

async function cmdAdapt(runName: string) {
  const cfg = loadLeadershipBenchmarkConfig(runName);
  const slots = slotsFromArg();
  const question = {
    id: "ADAPT-01",
    category: "team" as const,
    core: false,
    question: ADAPT_QUESTION,
  };
  const jobs = ADAPT_PROFILES.flatMap((profile) =>
    slots.map((slot) => {
      const id = modelId(slot, cfg);
      return {
        built: buildLeadershipPrompt(question, undefined, profile.text, id),
        slot,
        modelId: id,
        resumeText: profile.text,
        profileId: profile.id,
      };
    }),
  );
  const rows = await runLeadershipGeneration({
    jobs,
    cfg,
    concurrency: Number(arg("concurrency") || "2"),
    fileName: "adapt-responses.jsonl",
  });
  const reportLines = ["# Experience adaptation (supplementary, not part of the 20)", ""];
  for (const profile of ADAPT_PROFILES) {
    const resolved = resolveCandidateExperience({ resumeText: profile.text });
    reportLines.push(`## ${profile.label}`);
    reportLines.push("");
    reportLines.push(`Detected years: ${resolved.years ?? "unknown"}. Band: ${resolved.band ?? "unknown"}. Source: ${resolved.source}. People manager in the profile: ${profile.peopleManager ? "yes" : "no"}.`);
    reportLines.push("");
    for (const slot of slots) {
      const row = [...rows].reverse().find((item) => item.profileId === profile.id && item.slot === slot && item.questionId === "ADAPT-01");
      const flags = row?.answer ? fabricationFlags(row.answer) : ["no answer"];
      const authority = flags.filter((flag) => {
        if (!/direct reports|performance|hiring|engineering-manager|people-manager|team size|headcount/.test(flag)) return false;
        if (!profile.peopleManager) return true;
        if (/engineering-manager|performance/.test(flag)) return false;
        if (/headcount|team size/.test(flag) && /\b(five|5)\b/.test(row?.answer ?? "")) return false;
        return true;
      });
      reportLines.push(`- ${slot}: status=${row?.status ?? "missing"} words=${row?.wordCount ?? 0} unexpectedAuthority=${authority.length ? authority.join("; ") : "none"}`);
    }
    reportLines.push("");
  }
  const text = reportLines.join("\n");
  fs.writeFileSync(path.join(cfg.resultsDir, "adapt-report.md"), text, "utf8");
  console.log(text);
}

async function main() {
  const command = process.argv[2] || "check";
  const runName = arg("run") || "baseline";
  if (command === "check") return cmdCheck(runName);
  if (command === "dry") return cmdDry(runName);
  if (command === "run") return cmdRun(runName);
  if (command === "eval") return cmdEval(runName);
  if (command === "report") return cmdReport(runName);
  if (command === "adapt") return cmdAdapt(runName);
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

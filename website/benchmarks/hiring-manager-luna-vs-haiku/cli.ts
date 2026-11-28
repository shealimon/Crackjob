/**
 * Hiring-manager Luna 6 vs Haiku benchmark.
 *
 *   npx tsx benchmarks/hiring-manager-luna-vs-haiku/cli.ts check
 *   npx tsx benchmarks/hiring-manager-luna-vs-haiku/cli.ts dry --run baseline
 *   npx tsx benchmarks/hiring-manager-luna-vs-haiku/cli.ts run --run baseline --concurrency 2
 *   npx tsx benchmarks/hiring-manager-luna-vs-haiku/cli.ts eval --run baseline --concurrency 2
 *   npx tsx benchmarks/hiring-manager-luna-vs-haiku/cli.ts report --run baseline
 *   npx tsx benchmarks/hiring-manager-luna-vs-haiku/cli.ts adapt --run adapt --concurrency 2
 */
import fs from "node:fs";
import path from "node:path";
import { experienceBandForYears, resolveCandidateExperience } from "../../src/lib/live-experience";
import { HIRING_MANAGER_CORE_QUESTIONS } from "../../src/lib/hiring-manager-benchmark-questions";
import { describeProviderReadiness, loadHiringManagerBenchmarkConfig } from "./config";
import { fabricationFlags, runHiringManagerEvaluation } from "./evaluator";
import { ADAPT_PROFILES, ADAPT_QUESTION, HIRING_MANAGER_PROFILE } from "./profile";
import { buildHiringManagerPrompt, type BuiltHiringManagerPrompt } from "./prompts";
import { generateHiringManagerReport } from "./report";
import { readJsonl, runHiringManagerGeneration, type GenerationRecord, type ModelSlot } from "./runner";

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
  if (!ids) return HIRING_MANAGER_CORE_QUESTIONS;
  const set = new Set(ids.split(",").map((id) => id.trim()));
  return HIRING_MANAGER_CORE_QUESTIONS.filter((q) => set.has(q.id));
}

function modelId(slot: ModelSlot, cfg: ReturnType<typeof loadHiringManagerBenchmarkConfig>): string {
  return slot === "luna" ? cfg.lunaModel : cfg.haikuModel;
}

function coreJobs(cfg: ReturnType<typeof loadHiringManagerBenchmarkConfig>, slots: ModelSlot[]) {
  const jobs: Array<{
    built: BuiltHiringManagerPrompt;
    slot: ModelSlot;
    modelId: string;
    resumeText: string;
  }> = [];
  for (const question of selectedCore()) {
    for (const slot of slots) {
      const id = modelId(slot, cfg);
      jobs.push({
        built: buildHiringManagerPrompt(question, undefined, HIRING_MANAGER_PROFILE, id),
        slot,
        modelId: id,
        resumeText: HIRING_MANAGER_PROFILE,
      });
    }
  }
  return jobs;
}

async function cmdCheck(runName: string) {
  const cfg = loadHiringManagerBenchmarkConfig(runName);
  console.log(JSON.stringify(describeProviderReadiness(cfg), null, 2));
}

function cmdDry(runName: string) {
  const cfg = loadHiringManagerBenchmarkConfig(runName);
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
      hasHiringManagerBlock: /HIRING MANAGER \/ FINAL — FULL ANSWER TURN/i.test(job.built.userPrompt),
      hasProfile: job.built.userPrompt.includes("Does not own the product roadmap"),
      hasGrounding: /hiring-manager question/i.test(job.built.userPrompt),
      promptSha256: job.built.promptSha256.slice(0, 12),
    }));
  fs.mkdirSync(cfg.resultsDir, { recursive: true });
  fs.writeFileSync(
    path.join(cfg.resultsDir, "dry-run.json"),
    JSON.stringify(
      {
        core: rows,
        experience: resolveCandidateExperience({ resumeText: HIRING_MANAGER_PROFILE }),
        adapt: ADAPT_PROFILES.map((profile) => ({
          id: profile.id,
          resolved: resolveCandidateExperience({ resumeText: profile.text }),
          expectedBand: experienceBandForYears(
            resolveCandidateExperience({ resumeText: profile.text }).years ?? 0,
          ),
        })),
      },
      null,
      2,
    ),
    "utf8",
  );
  const sample = jobs[0]?.built;
  if (sample) {
    fs.writeFileSync(
      path.join(cfg.resultsDir, "prompt-snapshot-hm01.txt"),
      `${sample.systemPrompt}\n\n===== USER =====\n\n${sample.userPrompt}`,
      "utf8",
    );
  }
  for (const row of rows) {
    console.log(
      `${row.id} prod=${row.productionRound} effective=${row.effectiveRound} profile=${row.hasProfile} hm=${row.hasHiringManagerBlock} grounding=${row.hasGrounding} ${row.lengthCategory} ${row.words}w tokens=${row.maxOutputTokens}`,
    );
  }
}

async function cmdRun(runName: string) {
  const cfg = loadHiringManagerBenchmarkConfig(runName);
  const slots = slotsFromArg();
  await runHiringManagerGeneration({
    jobs: coreJobs(cfg, slots),
    cfg,
    concurrency: Number(arg("concurrency") || "2"),
  });
}

async function cmdEval(runName: string) {
  const cfg = loadHiringManagerBenchmarkConfig(runName);
  const generations = readJsonl<GenerationRecord>(path.join(cfg.resultsDir, "responses.jsonl"));
  const builtByKey = new Map<string, BuiltHiringManagerPrompt>();
  for (const job of coreJobs(cfg, ["luna", "haiku"])) builtByKey.set(`${job.built.questionId}|${job.slot}`, job.built);
  await runHiringManagerEvaluation({
    questions: selectedCore(),
    builtByKey,
    generations,
    cfg,
    concurrency: Number(arg("concurrency") || "2"),
  });
}

function cmdReport(runName: string) {
  const cfg = loadHiringManagerBenchmarkConfig(runName);
  console.log(generateHiringManagerReport(cfg));
}

async function cmdAdapt(runName: string) {
  const cfg = loadHiringManagerBenchmarkConfig(runName);
  const slots = slotsFromArg();
  const question = {
    id: "ADAPT-01",
    category: "constraints" as const,
    core: false,
    question: ADAPT_QUESTION,
  };
  const jobs = ADAPT_PROFILES.flatMap((profile) =>
    slots.map((slot) => {
      const id = modelId(slot, cfg);
      return {
        built: buildHiringManagerPrompt(question, undefined, profile.text, id),
        slot,
        modelId: id,
        resumeText: profile.text,
        profileId: profile.id,
      };
    }),
  );
  const rows = await runHiringManagerGeneration({
    jobs,
    cfg,
    concurrency: Number(arg("concurrency") || "2"),
    fileName: "adapt-responses.jsonl",
  });
  const reportLines = [
    "# Hiring manager experience adaptation (supplementary, not part of the 10)",
    "",
    "Same question for four profiles. This checks that authority follows the profile, not a fixed year count.",
    "",
  ];
  for (const profile of ADAPT_PROFILES) {
    const resolved = resolveCandidateExperience({ resumeText: profile.text });
    reportLines.push(`## ${profile.label}`);
    reportLines.push("");
    reportLines.push(
      `Detected years: ${resolved.years ?? "unknown"}. Band: ${resolved.band ?? "unknown"}. Source: ${resolved.source}. Owns the release priority: ${profile.ownsProductPriority ? "yes" : "no"}.`,
    );
    reportLines.push("");
    for (const slot of slots) {
      const row = [...rows].reverse().find((item) => item.profileId === profile.id && item.slot === slot);
      const flags = row?.answer ? fabricationFlags(row.answer) : ["no answer"];
      const unexpected = profile.ownsProductPriority
        ? flags.filter((flag) => /revenue|adoption|NPS|customer count|Google|Amazon/.test(flag))
        : flags.filter((flag) => /roadmap|date or roadmap|runs a team|revenue|adoption|NPS|customer count/.test(flag));
      reportLines.push(
        `- ${slot}: status=${row?.status ?? "missing"} words=${row?.wordCount ?? 0} unexpectedAuthority=${unexpected.length ? unexpected.join("; ") : "none"}`,
      );
      if (row?.answer) {
        reportLines.push("");
        reportLines.push(row.answer);
      }
      reportLines.push("");
    }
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

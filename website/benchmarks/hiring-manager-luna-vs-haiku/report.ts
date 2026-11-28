/**
 * Comparison report for the hiring-manager benchmark.
 * Averages use the 10 core questions only.
 */
import fs from "node:fs";
import path from "node:path";
import {
  HIRING_MANAGER_CATEGORY_LABEL,
  HIRING_MANAGER_CORE_QUESTIONS,
  HIRING_MANAGER_DATASETS_INSPECTED,
  HIRING_MANAGER_DEDUP_ROWS,
  type HiringManagerBenchmarkCategory,
} from "../../src/lib/hiring-manager-benchmark-questions";
import type { HiringManagerBenchmarkConfig } from "./config";
import { CRITERIA, type CriterionKey, type QuestionEvaluation } from "./evaluator";
import { readJsonl, type GenerationRecord, type ModelSlot } from "./runner";

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}

function latestOk(rows: GenerationRecord[], slot: ModelSlot, questionId: string): GenerationRecord | undefined {
  return [...rows].reverse().find(
    (row) =>
      row.status === "ok" &&
      row.slot === slot &&
      row.questionId === questionId &&
      (row.profileId == null || row.profileId === "core"),
  );
}

function fmt(value: number | null, digits = 1): string {
  if (value == null) return "n/a";
  return value.toFixed(digits);
}

function sumTokens(rows: GenerationRecord[], slot: ModelSlot, ids: Set<string>, field: "inputTokens" | "outputTokens"): number | null {
  const matched = rows.filter(
    (row) =>
      row.slot === slot &&
      ids.has(row.questionId) &&
      row.status === "ok" &&
      row[field] != null &&
      (row.profileId == null || row.profileId === "core"),
  );
  if (matched.length === 0) return null;
  return matched.reduce((sum, row) => sum + (row[field] ?? 0), 0);
}

function sumCost(rows: GenerationRecord[], slot: ModelSlot, ids: Set<string>): number | null {
  const costs = rows.filter(
    (row) =>
      row.slot === slot &&
      ids.has(row.questionId) &&
      row.status === "ok" &&
      row.estimatedCostUsd != null &&
      (row.profileId == null || row.profileId === "core"),
  );
  if (costs.length === 0) return null;
  return Math.round(costs.reduce((sum, row) => sum + (row.estimatedCostUsd ?? 0), 0) * 10000) / 10000;
}

export function generateHiringManagerReport(cfg: HiringManagerBenchmarkConfig): string {
  const generations = readJsonl<GenerationRecord>(path.join(cfg.resultsDir, "responses.jsonl"));
  const evaluations = readJsonl<QuestionEvaluation>(path.join(cfg.resultsDir, "evaluations.jsonl")).filter(
    (row) => row.status === "ok" && row.luna && row.haiku,
  );
  const failedEvaluations = readJsonl<QuestionEvaluation>(path.join(cfg.resultsDir, "evaluations.jsonl")).filter(
    (row) => row.status !== "ok",
  );
  const byId = new Map<string, QuestionEvaluation>();
  for (const row of evaluations) byId.set(row.questionId, row);
  const coreIds = new Set(HIRING_MANAGER_CORE_QUESTIONS.map((q) => q.id));

  const criterionAvg = (slot: ModelSlot, key: CriterionKey): number | null => {
    const values: number[] = [];
    for (const id of coreIds) {
      const scored = slot === "luna" ? byId.get(id)?.luna : byId.get(id)?.haiku;
      if (scored) values.push(scored.scores[key] * (CRITERIA.find((c) => c.key === key)!.weight / 10));
    }
    return mean(values);
  };

  const slotLine = (slot: ModelSlot) => {
    const scores: number[] = [];
    const words: number[] = [];
    const latency: number[] = [];
    const tokens: number[] = [];
    let fabrications = 0;
    let wins = 0;
    for (const question of HIRING_MANAGER_CORE_QUESTIONS) {
      const evaluation = byId.get(question.id);
      const generation = latestOk(generations, slot, question.id);
      const scored = slot === "luna" ? evaluation?.luna : evaluation?.haiku;
      if (scored) {
        scores.push(scored.total);
        fabrications += scored.deterministicFlags.filter(
          (flag) => !flag.startsWith("robotic") && flag !== "empty answer",
        ).length;
      }
      if (generation) {
        words.push(generation.wordCount);
        latency.push(generation.latencyMs);
        if (generation.totalTokens != null) tokens.push(generation.totalTokens);
      }
      if (evaluation?.winner === (slot === "luna" ? "Luna" : "Haiku")) wins += 1;
    }
    return {
      scores: mean(scores),
      words: mean(words),
      latency: mean(latency),
      tokens: mean(tokens),
      fabrications,
      wins,
      n: scores.length,
    };
  };

  const luna = slotLine("luna");
  const haiku = slotLine("haiku");
  const lunaCost = sumCost(generations, "luna", coreIds);
  const haikuCost = sumCost(generations, "haiku", coreIds);
  const lines: string[] = [];
  lines.push("# Hiring manager round — Luna 6 vs Haiku");
  lines.push("");
  lines.push("These 10 questions were executed through the production hiring-manager flow. The experience-adaptation run is supplementary and is not part of this average.");
  lines.push("");
  lines.push(`Run folder: \`${cfg.resultsDir}\``);
  lines.push(`Luna model id: \`${cfg.lunaModel}\`. Haiku model id: \`${cfg.haikuModel}\`. Judge: \`${cfg.judgeModel}\`.`);
  lines.push("Both models use the same 10 questions, the same profile, and runSolveWithForcedModel.");
  lines.push("Core candidate: Jordan Lee, senior software engineer, 8 years. He recommends a product trade-off on Ledgerly Payouts and does not own the roadmap, the date, or a team.");
  lines.push("Production routing: service and product hiring manager both use Haiku primary with Luna backup.");
  lines.push("");
  lines.push("## Datasets inspected");
  lines.push("");
  for (const row of HIRING_MANAGER_DATASETS_INSPECTED) lines.push(`- ${row}`);
  lines.push("");
  lines.push("## Final 10 questions");
  lines.push("");
  for (const question of HIRING_MANAGER_CORE_QUESTIONS) {
    lines.push(`- ${question.id} (${HIRING_MANAGER_CATEGORY_LABEL[question.category]}): ${question.question}`);
  }
  lines.push("");
  lines.push("## Questions skipped");
  lines.push("");
  for (const row of HIRING_MANAGER_DEDUP_ROWS.filter((item) => item.decision === "skipped")) {
    lines.push(`- ${row.candidate}`);
    lines.push(`  - Reason: ${row.previous}`);
    if (row.replacement) lines.push(`  - Replacement: ${row.replacement}`);
  }
  lines.push("");
  lines.push("## Averages");
  lines.push("");
  lines.push("| Metric | Luna 6 | Haiku |");
  lines.push("|---|---:|---:|");
  lines.push(`| Questions scored | ${luna.n} | ${haiku.n} |`);
  lines.push(`| Average score | ${fmt(luna.scores)} | ${fmt(haiku.scores)} |`);
  lines.push(`| Wins | ${luna.wins} | ${haiku.wins} |`);
  lines.push(`| Fabrication flags | ${luna.fabrications} | ${haiku.fabrications} |`);
  lines.push(`| Average words | ${fmt(luna.words, 0)} | ${fmt(haiku.words, 0)} |`);
  lines.push(`| Average latency (ms) | ${fmt(luna.latency, 0)} | ${fmt(haiku.latency, 0)} |`);
  lines.push(`| Average total tokens | ${fmt(luna.tokens, 0)} | ${fmt(haiku.tokens, 0)} |`);
  lines.push(`| Input tokens (sum) | ${sumTokens(generations, "luna", coreIds, "inputTokens") ?? "n/a"} | ${sumTokens(generations, "haiku", coreIds, "inputTokens") ?? "n/a"} |`);
  lines.push(`| Output tokens (sum) | ${sumTokens(generations, "luna", coreIds, "outputTokens") ?? "n/a"} | ${sumTokens(generations, "haiku", coreIds, "outputTokens") ?? "n/a"} |`);
  lines.push(`| Estimated cost (USD) | ${lunaCost ?? "n/a"} | ${haikuCost ?? "n/a"} |`);
  lines.push("");
  if (!cfg.pricing.luna && !cfg.pricing.haiku) {
    lines.push("Pricing note: `LUNA_INPUT_USD_PER_1M`, `LUNA_OUTPUT_USD_PER_1M`, `HAIKU_INPUT_USD_PER_1M`, and `HAIKU_OUTPUT_USD_PER_1M` are not set, so cost is unavailable rather than guessed.");
    lines.push("");
  }
  lines.push("## Criterion averages (weighted points)");
  lines.push("");
  lines.push("| Criterion | Weight | Luna 6 | Haiku |");
  lines.push("|---|---:|---:|---:|");
  for (const criterion of CRITERIA) {
    lines.push(
      `| ${criterion.label} | ${criterion.weight} | ${fmt(criterionAvg("luna", criterion.key))} | ${fmt(criterionAvg("haiku", criterion.key))} |`,
    );
  }
  lines.push("");
  const categories = Object.keys(HIRING_MANAGER_CATEGORY_LABEL) as HiringManagerBenchmarkCategory[];
  lines.push("## Category averages");
  lines.push("");
  lines.push("| Category | Luna 6 | Haiku |");
  lines.push("|---|---:|---:|");
  for (const category of categories) {
    const ids = HIRING_MANAGER_CORE_QUESTIONS.filter((q) => q.category === category).map((q) => q.id);
    const avg = (slot: ModelSlot) =>
      mean(
        ids
          .map((id) => (slot === "luna" ? byId.get(id)?.luna?.total : byId.get(id)?.haiku?.total))
          .filter((value): value is number => value != null),
      );
    lines.push(`| ${HIRING_MANAGER_CATEGORY_LABEL[category]} | ${fmt(avg("luna"))} | ${fmt(avg("haiku"))} |`);
  }
  lines.push("");
  const failedGenerations = generations.filter(
    (row) => row.status !== "ok" && (row.profileId == null || row.profileId === "core"),
  );
  lines.push("## Tests that failed or could not be completed");
  lines.push("");
  if (failedGenerations.length === 0 && failedEvaluations.length === 0 && luna.n === 10 && haiku.n === 10) {
    lines.push("All 10 core questions were generated for both models and scored. No core test failed.");
  } else {
    if (luna.n < 10 || haiku.n < 10) {
      lines.push(`Scored questions: Luna ${luna.n}/10, Haiku ${haiku.n}/10. Missing scores were not executed or the judge failed.`);
    }
    for (const row of failedGenerations) {
      lines.push(`- Generation ${row.questionId} ${row.slot}: ${row.error ?? "unknown error"}`);
    }
    for (const row of failedEvaluations) {
      lines.push(`- Evaluation ${row.questionId}: ${row.error ?? "unknown error"}`);
    }
    if (failedGenerations.length === 0 && failedEvaluations.length === 0) {
      lines.push("No error rows were recorded. A missing score means that pair was not generated.");
    }
  }
  lines.push("");
  lines.push("## Question comparison");
  lines.push("");
  for (const question of HIRING_MANAGER_CORE_QUESTIONS) {
    const evaluation = byId.get(question.id);
    const lunaGen = latestOk(generations, "luna", question.id);
    const haikuGen = latestOk(generations, "haiku", question.id);
    lines.push(`### ${question.id} — ${question.question}`);
    lines.push("");
    lines.push(`Better model: ${evaluation?.winner ?? "not scored"}. Difference: ${evaluation?.scoreDifference ?? "n/a"}.`);
    if (evaluation?.explanation) lines.push(`Reason: ${evaluation.explanation}`);
    lines.push("");
    const scoreLine = (label: string, scored: QuestionEvaluation["luna"]) => {
      if (!scored) return;
      const parts = CRITERIA.map((criterion) => `${criterion.key}=${scored.scores[criterion.key]}`);
      lines.push(`${label} criteria: ${parts.join(", ")}.`);
    };
    lines.push(`Luna 6 score: ${evaluation?.luna?.total ?? "n/a"}. Latency: ${lunaGen?.latencyMs ?? "n/a"} ms. Words: ${lunaGen?.wordCount ?? "n/a"}. Tokens in/out: ${lunaGen?.inputTokens ?? "n/a"} / ${lunaGen?.outputTokens ?? "n/a"}.`);
    scoreLine("Luna", evaluation?.luna);
    if (evaluation?.luna) {
      const flags = [...evaluation.luna.deterministicFlags, ...evaluation.luna.judgePenalties].filter(Boolean);
      if (flags.length) lines.push(`Luna issues: ${flags.join("; ")}`);
      if (evaluation.luna.notes) lines.push(`Luna notes: ${evaluation.luna.notes}`);
    }
    lines.push("");
    lines.push(lunaGen?.answer || "(no Luna answer)");
    lines.push("");
    lines.push(`Haiku score: ${evaluation?.haiku?.total ?? "n/a"}. Latency: ${haikuGen?.latencyMs ?? "n/a"} ms. Words: ${haikuGen?.wordCount ?? "n/a"}. Tokens in/out: ${haikuGen?.inputTokens ?? "n/a"} / ${haikuGen?.outputTokens ?? "n/a"}.`);
    scoreLine("Haiku", evaluation?.haiku);
    if (evaluation?.haiku) {
      const flags = [...evaluation.haiku.deterministicFlags, ...evaluation.haiku.judgePenalties].filter(Boolean);
      if (flags.length) lines.push(`Haiku issues: ${flags.join("; ")}`);
      if (evaluation.haiku.notes) lines.push(`Haiku notes: ${evaluation.haiku.notes}`);
    }
    lines.push("");
    lines.push(haikuGen?.answer || "(no Haiku answer)");
    lines.push("");
  }

  const report = lines.join("\n");
  fs.writeFileSync(path.join(cfg.resultsDir, "benchmark-report.md"), report, "utf8");
  const summary = {
    lunaModel: cfg.lunaModel,
    haikuModel: cfg.haikuModel,
    judgeModel: cfg.judgeModel,
    coreScored: luna.n,
    lunaAvg: luna.scores,
    haikuAvg: haiku.scores,
    lunaWins: luna.wins,
    haikuWins: haiku.wins,
    lunaFabrications: luna.fabrications,
    haikuFabrications: haiku.fabrications,
    lunaLatencyMs: luna.latency,
    haikuLatencyMs: haiku.latency,
    lunaWords: luna.words,
    haikuWords: haiku.words,
    lunaTokens: luna.tokens,
    haikuTokens: haiku.tokens,
    lunaInputTokens: sumTokens(generations, "luna", coreIds, "inputTokens"),
    haikuInputTokens: sumTokens(generations, "haiku", coreIds, "inputTokens"),
    lunaOutputTokens: sumTokens(generations, "luna", coreIds, "outputTokens"),
    haikuOutputTokens: sumTokens(generations, "haiku", coreIds, "outputTokens"),
    lunaCostUsd: lunaCost,
    haikuCostUsd: haikuCost,
    pricingConfigured: Boolean(cfg.pricing.luna || cfg.pricing.haiku),
    failedGenerations: failedGenerations.length,
    failedEvaluations: failedEvaluations.length,
    criteria: Object.fromEntries(
      CRITERIA.map((criterion) => [
        criterion.key,
        { luna: criterionAvg("luna", criterion.key), haiku: criterionAvg("haiku", criterion.key) },
      ]),
    ),
  };
  fs.writeFileSync(path.join(cfg.resultsDir, "benchmark-summary.json"), JSON.stringify(summary, null, 2), "utf8");
  return report;
}

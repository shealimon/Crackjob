/**
 * Comparative report from stored generations and blind evaluations.
 * Averages use only successful rows. Missing usage or cost stays null.
 */
import fs from "node:fs";
import path from "node:path";
import type { HrBenchmarkConfig } from "./config";
import { CRITERIA, type CriterionKey, type QuestionEvaluation } from "./evaluator";
import { HR_BENCHMARK_QUESTIONS, HR_GROUP_LABEL, type HrBenchmarkGroup } from "./questions";
import { readJsonl, type GenerationRecord, type ModelSlot } from "./runner";

type SlotStats = {
  count: number;
  avgScore: number | null;
  avgWords: number | null;
  avgLatencyMs: number | null;
  avgInputTokens: number | null;
  avgOutputTokens: number | null;
  avgCostUsd: number | null;
  costSamples: number;
  wins: number;
};

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}

function latestOk(rows: GenerationRecord[], slot: ModelSlot, questionId: string): GenerationRecord | undefined {
  return [...rows].reverse().find((row) => row.status === "ok" && row.slot === slot && row.questionId === questionId);
}

function fmt(value: number | null, digits = 1): string {
  if (value == null) return "n/a";
  return value.toFixed(digits);
}

export function generateHrReport(cfg: HrBenchmarkConfig): string {
  const generations = readJsonl<GenerationRecord>(path.join(cfg.resultsDir, "responses.jsonl"));
  const evaluations = readJsonl<QuestionEvaluation>(path.join(cfg.resultsDir, "evaluations.jsonl")).filter(
    (row) => row.status === "ok" && row.luna && row.haiku,
  );
  const byId = new Map(evaluations.map((row) => [row.questionId, row]));

  const slotStats = (slot: ModelSlot): SlotStats => {
    const scores: number[] = [];
    const words: number[] = [];
    const latency: number[] = [];
    const input: number[] = [];
    const output: number[] = [];
    const costs: number[] = [];
    let wins = 0;
    for (const question of HR_BENCHMARK_QUESTIONS) {
      const evaluation = byId.get(question.id);
      const generation = latestOk(generations, slot, question.id);
      const scored = slot === "luna" ? evaluation?.luna : evaluation?.haiku;
      if (scored) scores.push(scored.total);
      if (generation) {
        words.push(generation.wordCount);
        latency.push(generation.latencyMs);
        if (generation.inputTokens != null) input.push(generation.inputTokens);
        if (generation.outputTokens != null) output.push(generation.outputTokens);
        if (generation.estimatedCostUsd != null) costs.push(generation.estimatedCostUsd);
      }
      if (evaluation?.winner === (slot === "luna" ? "Luna" : "Haiku")) wins += 1;
    }
    return {
      count: scores.length,
      avgScore: mean(scores),
      avgWords: mean(words),
      avgLatencyMs: mean(latency),
      avgInputTokens: mean(input),
      avgOutputTokens: mean(output),
      avgCostUsd: costs.length ? mean(costs) : null,
      costSamples: costs.length,
      wins,
    };
  };

  const luna = slotStats("luna");
  const haiku = slotStats("haiku");
  const ties = evaluations.filter((row) => row.winner === "Tie").length;

  const categoryMeans = (slot: ModelSlot) => {
    const buckets = new Map<CriterionKey, number[]>();
    for (const criterion of CRITERIA) buckets.set(criterion.key, []);
    for (const row of evaluations) {
      const scored = slot === "luna" ? row.luna : row.haiku;
      if (!scored) continue;
      for (const criterion of CRITERIA) buckets.get(criterion.key)?.push(scored.scores[criterion.key]);
    }
    return buckets;
  };
  const lunaCats = categoryMeans("luna");
  const haikuCats = categoryMeans("haiku");

  const groupLines: string[] = [];
  for (const group of Object.keys(HR_GROUP_LABEL) as HrBenchmarkGroup[]) {
    const rows = HR_BENCHMARK_QUESTIONS.filter((q) => q.group === group);
    const lunaScores = rows.map((q) => byId.get(q.id)?.luna?.total).filter((n): n is number => n != null);
    const haikuScores = rows.map((q) => byId.get(q.id)?.haiku?.total).filter((n): n is number => n != null);
    groupLines.push(
      `| ${HR_GROUP_LABEL[group]} | ${fmt(mean(lunaScores))} | ${fmt(mean(haikuScores))} | ${rows.length} |`,
    );
  }

  const questionLines = HR_BENCHMARK_QUESTIONS.map((question) => {
    const row = byId.get(question.id);
    return `| ${question.shortLabel} | ${fmt(row?.luna?.total ?? null)} | ${fmt(row?.haiku?.total ?? null)} | ${row?.winner ?? "n/a"} |`;
  });

  const lunaBetter = evaluations.filter((row) => row.winner === "Luna").map((row) => row.questionId);
  const haikuBetter = evaluations.filter((row) => row.winner === "Haiku").map((row) => row.questionId);
  const scoreSpread = (slot: ModelSlot) => {
    const scores = evaluations
      .map((row) => (slot === "luna" ? row.luna?.total : row.haiku?.total))
      .filter((n): n is number => n != null);
    if (scores.length < 2 || luna.avgScore == null) return null;
    const avg = scores.reduce((s, n) => s + n, 0) / scores.length;
    const variance = scores.reduce((s, n) => s + (n - avg) ** 2, 0) / scores.length;
    return Math.round(Math.sqrt(variance) * 10) / 10;
  };

  const lines = [
    "# HR screening benchmark — Luna vs Haiku",
    "",
    `- Luna model: \`${cfg.lunaModel}\``,
    `- Haiku model: \`${cfg.haikuModel}\``,
    `- Judge model: \`${evaluations[0]?.judgeModel ?? cfg.judgeModel}\``,
    `- Scored questions: ${evaluations.length} / ${HR_BENCHMARK_QUESTIONS.length}`,
    "",
    "## Overall",
    "",
    "| Metric | Luna | Haiku |",
    "|---|---:|---:|",
    `| Average score | ${fmt(luna.avgScore)} | ${fmt(haiku.avgScore)} |`,
    `| Questions won | ${luna.wins} | ${haiku.wins} |`,
    `| Ties | ${ties} | ${ties} |`,
    `| Score std dev | ${fmt(scoreSpread("luna"))} | ${fmt(scoreSpread("haiku"))} |`,
    `| Average words | ${fmt(luna.avgWords)} | ${fmt(haiku.avgWords)} |`,
    `| Average latency ms | ${fmt(luna.avgLatencyMs, 0)} | ${fmt(haiku.avgLatencyMs, 0)} |`,
    `| Average input tokens | ${fmt(luna.avgInputTokens, 0)} | ${fmt(haiku.avgInputTokens, 0)} |`,
    `| Average output tokens | ${fmt(luna.avgOutputTokens, 0)} | ${fmt(haiku.avgOutputTokens, 0)} |`,
    `| Average cost USD | ${luna.costSamples ? fmt(luna.avgCostUsd, 6) : "n/a (pricing not configured)"} | ${haiku.costSamples ? fmt(haiku.avgCostUsd, 6) : "n/a (pricing not configured)"} |`,
    "",
    "## Category averages (0–10 criterion score)",
    "",
    "| Criterion | Weight | Luna | Haiku |",
    "|---|---:|---:|---:|",
    ...CRITERIA.map(
      (criterion) =>
        `| ${criterion.label} | ${criterion.weight} | ${fmt(mean(lunaCats.get(criterion.key) ?? []))} | ${fmt(mean(haikuCats.get(criterion.key) ?? []))} |`,
    ),
    "",
    "## Group averages (weighted 0–100)",
    "",
    "| Group | Luna | Haiku | Questions |",
    "|---|---:|---:|---:|",
    ...groupLines,
    "",
    "## Question comparison",
    "",
    "| Question | Luna | Haiku | Winner |",
    "|---|---:|---:|---|",
    ...questionLines,
    "",
    `Luna higher: ${lunaBetter.join(", ") || "none"}`,
    "",
    `Haiku higher: ${haikuBetter.join(", ") || "none"}`,
    "",
  ];

  const report = lines.join("\n");
  fs.writeFileSync(path.join(cfg.resultsDir, "benchmark-report.md"), report, "utf8");
  fs.writeFileSync(
    path.join(cfg.resultsDir, "benchmark-summary.json"),
    JSON.stringify({ luna, haiku, ties, lunaBetter, haikuBetter }, null, 2),
    "utf8",
  );
  return report;
}

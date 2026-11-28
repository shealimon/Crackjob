/**
 * Comparison report for the leadership benchmark.
 * Core averages use the 20 questions only. The follow-up is a separate section.
 */
import fs from "node:fs";
import path from "node:path";
import {
  LEADERSHIP_BENCHMARK_QUESTIONS,
  LEADERSHIP_CATEGORY_LABEL,
  LEADERSHIP_CORE_QUESTIONS,
  LEADERSHIP_DATASETS_INSPECTED,
  LEADERSHIP_DEDUP_ROWS,
  type LeadershipBenchmarkCategory,
} from "../../src/lib/leadership-benchmark-questions";
import type { LeadershipBenchmarkConfig } from "./config";
import { CRITERIA, type CriterionKey, type QuestionEvaluation } from "./evaluator";
import { readJsonl, type GenerationRecord, type ModelSlot } from "./runner";

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}

function latestOk(rows: GenerationRecord[], slot: ModelSlot, questionId: string): GenerationRecord | undefined {
  return [...rows].reverse().find(
    (row) => row.status === "ok" && row.slot === slot && row.questionId === questionId && (row.profileId == null || row.profileId === "core"),
  );
}

function fmt(value: number | null, digits = 1): string {
  if (value == null) return "n/a";
  return value.toFixed(digits);
}

function sumCost(rows: GenerationRecord[], slot: ModelSlot, ids: Set<string>): number | null {
  const costs = rows.filter(
    (row) => row.slot === slot && ids.has(row.questionId) && row.status === "ok" && row.estimatedCostUsd != null && (row.profileId == null || row.profileId === "core"),
  );
  if (costs.length === 0) return null;
  return Math.round(costs.reduce((sum, row) => sum + (row.estimatedCostUsd ?? 0), 0) * 10000) / 10000;
}

export function generateLeadershipReport(cfg: LeadershipBenchmarkConfig): string {
  const generations = readJsonl<GenerationRecord>(path.join(cfg.resultsDir, "responses.jsonl"));
  const evaluations = readJsonl<QuestionEvaluation>(path.join(cfg.resultsDir, "evaluations.jsonl")).filter(
    (row) => row.status === "ok" && row.luna && row.haiku,
  );
  const byId = new Map<string, QuestionEvaluation>();
  for (const row of evaluations) byId.set(row.questionId, row);

  const coreIds = new Set(LEADERSHIP_CORE_QUESTIONS.map((q) => q.id));

  const criterionAvg = (slot: ModelSlot, key: CriterionKey, ids: Set<string>): number | null => {
    const values: number[] = [];
    for (const id of ids) {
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
    for (const question of LEADERSHIP_CORE_QUESTIONS) {
      const evaluation = byId.get(question.id);
      const generation = latestOk(generations, slot, question.id);
      const scored = slot === "luna" ? evaluation?.luna : evaluation?.haiku;
      if (scored) {
        scores.push(scored.total);
        fabrications += scored.deterministicFlags.filter((flag) => !flag.startsWith("robotic") && flag !== "empty answer").length;
      }
      if (generation) {
        words.push(generation.wordCount);
        latency.push(generation.latencyMs);
        if (generation.totalTokens != null) tokens.push(generation.totalTokens);
      }
      if (evaluation?.winner === (slot === "luna" ? "Luna" : "Haiku")) wins += 1;
    }
    return { scores: mean(scores), words: mean(words), latency: mean(latency), tokens: mean(tokens), fabrications, wins, n: scores.length };
  };

  const luna = slotLine("luna");
  const haiku = slotLine("haiku");
  const lines: string[] = [];
  lines.push("# Leadership — Luna 6 vs Haiku");
  lines.push("");
  lines.push(`Run folder: \`${cfg.resultsDir}\``);
  lines.push(`Luna model id: \`${cfg.lunaModel}\`. Haiku model id: \`${cfg.haikuModel}\`. Judge: \`${cfg.judgeModel}\`.`);
  lines.push("Core questions use an empty conversation. Both models go through runSolveWithForcedModel. The follow-up is scored separately.");
  lines.push("Core candidate: Jordan Lee, senior software engineer, 8 years, not a people manager.");
  lines.push("");
  lines.push("## Datasets inspected for deduplication");
  lines.push("");
  for (const row of LEADERSHIP_DATASETS_INSPECTED) lines.push(`- ${row}`);
  lines.push("");
  lines.push("## Deduplication");
  lines.push("");
  lines.push("| Original question | Overlaps | Where | Competency | Decision | Replacement |");
  lines.push("|---|---|---|---|---|---|");
  for (const row of LEADERSHIP_DEDUP_ROWS) {
    lines.push(
      `| ${row.original.replace(/\|/g, "/")} | ${row.overlaps ? "yes" : "no"} | ${row.previous.replace(/\|/g, "/")} | ${row.competency.replace(/\|/g, "/")} | ${row.decision} | ${row.replacement || "—"} |`,
    );
  }
  lines.push("");
  lines.push(`Core questions in this run: ${LEADERSHIP_CORE_QUESTIONS.length}. Skipped originals: ${LEADERSHIP_DEDUP_ROWS.filter((row) => row.decision === "skipped").length}.`);
  lines.push("");
  lines.push("## Overall comparison (20 core questions)");
  lines.push("");
  lines.push("| Metric | Luna 6 | Haiku |");
  lines.push("|---|---:|---:|");
  lines.push(`| Average quality score | ${fmt(luna.scores)} | ${fmt(haiku.scores)} |`);
  lines.push(`| Leadership judgment | ${fmt(criterionAvg("luna", "judgment", coreIds))} | ${fmt(criterionAvg("haiku", "judgment", coreIds))} |`);
  lines.push(`| Ownership and accountability | ${fmt(criterionAvg("luna", "ownership", coreIds))} | ${fmt(criterionAvg("haiku", "ownership", coreIds))} |`);
  lines.push(`| Decision-making | ${fmt(criterionAvg("luna", "decision", coreIds))} | ${fmt(criterionAvg("haiku", "decision", coreIds))} |`);
  lines.push(`| Team and stakeholder management | ${fmt(criterionAvg("luna", "stakeholders", coreIds))} | ${fmt(criterionAvg("haiku", "stakeholders", coreIds))} |`);
  lines.push(`| Experience-level appropriateness | ${fmt(criterionAvg("luna", "experience", coreIds))} | ${fmt(criterionAvg("haiku", "experience", coreIds))} |`);
  lines.push(`| Relevance | ${fmt(criterionAvg("luna", "relevance", coreIds))} | ${fmt(criterionAvg("haiku", "relevance", coreIds))} |`);
  lines.push(`| Natural communication | ${fmt(criterionAvg("luna", "natural", coreIds))} | ${fmt(criterionAvg("haiku", "natural", coreIds))} |`);
  lines.push(`| Conciseness | ${fmt(criterionAvg("luna", "conciseness", coreIds))} | ${fmt(criterionAvg("haiku", "conciseness", coreIds))} |`);
  lines.push(`| Fabrication incidents | ${luna.fabrications} | ${haiku.fabrications} |`);
  lines.push(`| Average latency (ms) | ${fmt(luna.latency, 0)} | ${fmt(haiku.latency, 0)} |`);
  lines.push(`| Average total tokens | ${fmt(luna.tokens, 0)} | ${fmt(haiku.tokens, 0)} |`);
  lines.push(`| Average answer length (words) | ${fmt(luna.words, 0)} | ${fmt(haiku.words, 0)} |`);
  lines.push(`| Wins | ${luna.wins} | ${haiku.wins} |`);
  lines.push(`| Scored questions | ${luna.n} | ${haiku.n} |`);
  const lunaCost = sumCost(generations, "luna", coreIds);
  const haikuCost = sumCost(generations, "haiku", coreIds);
  lines.push(`| Total API cost (USD, core, if priced) | ${lunaCost == null ? "n/a" : lunaCost.toFixed(4)} | ${haikuCost == null ? "n/a" : haikuCost.toFixed(4)} |`);
  lines.push("");
  lines.push("Cost stays n/a unless LUNA_*_USD_PER_1M and HAIKU_*_USD_PER_1M are set. Token counts are whatever the provider returned. Time to first token is not returned by runSolveWithForcedModel.");
  lines.push("");
  lines.push("## Category comparison");
  lines.push("");
  lines.push("| Category | Luna 6 | Haiku | Better |");
  lines.push("|---|---:|---:|---|");
  const categories: LeadershipBenchmarkCategory[] = ["team", "decision", "conflict", "stakeholder", "delivery"];
  for (const category of categories) {
    const ids = new Set(LEADERSHIP_CORE_QUESTIONS.filter((q) => q.category === category).map((q) => q.id));
    const lValues: number[] = [];
    const hValues: number[] = [];
    for (const id of ids) {
      const row = byId.get(id);
      if (row?.luna) lValues.push(row.luna.total);
      if (row?.haiku) hValues.push(row.haiku.total);
    }
    const l = mean(lValues);
    const h = mean(hValues);
    const better = l == null || h == null ? "n/a" : l === h ? "Tie" : l > h ? "Luna 6" : "Haiku";
    lines.push(`| ${LEADERSHIP_CATEGORY_LABEL[category]} | ${fmt(l)} | ${fmt(h)} | ${better} |`);
  }
  lines.push("");
  lines.push("## Question scores");
  lines.push("");
  lines.push("| ID | Category | Luna 6 | Haiku | Better | Why |");
  lines.push("|---|---|---:|---:|---|---|");
  for (const question of LEADERSHIP_CORE_QUESTIONS) {
    const row = byId.get(question.id);
    const why = (row?.explanation || "").replace(/\|/g, "/").replace(/\s+/g, " ").slice(0, 180);
    lines.push(
      `| ${question.id} | ${LEADERSHIP_CATEGORY_LABEL[question.category]} | ${fmt(row?.luna?.total ?? null)} | ${fmt(row?.haiku?.total ?? null)} | ${row?.winner ?? "n/a"} | ${why} |`,
    );
  }
  lines.push("");
  lines.push("## Follow-up (not in the 20)");
  lines.push("");
  lines.push("| ID | Parent | Luna 6 | Haiku | Better | Fabrication Luna | Fabrication Haiku |");
  lines.push("|---|---|---:|---:|---|---|---|");
  for (const question of LEADERSHIP_BENCHMARK_QUESTIONS.filter((q) => !q.core)) {
    const row = byId.get(question.id);
    const lFlags = row?.luna?.deterministicFlags.filter((flag) => !flag.startsWith("robotic")).join("; ") || "—";
    const hFlags = row?.haiku?.deterministicFlags.filter((flag) => !flag.startsWith("robotic")).join("; ") || "—";
    lines.push(
      `| ${question.id} | ${question.parentId} | ${fmt(row?.luna?.total ?? null)} | ${fmt(row?.haiku?.total ?? null)} | ${row?.winner ?? "n/a"} | ${lFlags} | ${hFlags} |`,
    );
  }
  lines.push("");
  lines.push("## Questions");
  lines.push("");
  for (const question of LEADERSHIP_CORE_QUESTIONS) {
    lines.push(`- ${question.id}: ${question.question}`);
  }
  lines.push("");
  const report = lines.join("\n");
  fs.writeFileSync(path.join(cfg.resultsDir, "benchmark-report.md"), report, "utf8");
  const summary = {
    lunaModel: cfg.lunaModel,
    haikuModel: cfg.haikuModel,
    judgeModel: cfg.judgeModel,
    coreScored: luna.n,
    lunaAvg: luna.scores,
    haikuAvg: haiku.scores,
    lunaJudgment: criterionAvg("luna", "judgment", coreIds),
    haikuJudgment: criterionAvg("haiku", "judgment", coreIds),
    lunaOwnership: criterionAvg("luna", "ownership", coreIds),
    haikuOwnership: criterionAvg("haiku", "ownership", coreIds),
    lunaDecision: criterionAvg("luna", "decision", coreIds),
    haikuDecision: criterionAvg("haiku", "decision", coreIds),
    lunaStakeholders: criterionAvg("luna", "stakeholders", coreIds),
    haikuStakeholders: criterionAvg("haiku", "stakeholders", coreIds),
    lunaExperience: criterionAvg("luna", "experience", coreIds),
    haikuExperience: criterionAvg("haiku", "experience", coreIds),
    lunaFabrications: luna.fabrications,
    haikuFabrications: haiku.fabrications,
    lunaWins: luna.wins,
    haikuWins: haiku.wins,
    lunaLatencyMs: luna.latency,
    haikuLatencyMs: haiku.latency,
    lunaTokens: luna.tokens,
    haikuTokens: haiku.tokens,
    lunaWords: luna.words,
    haikuWords: haiku.words,
    lunaCostUsd: lunaCost,
    haikuCostUsd: haikuCost,
    pricingConfigured: Boolean(cfg.pricing.luna || cfg.pricing.haiku),
  };
  fs.writeFileSync(path.join(cfg.resultsDir, "benchmark-summary.json"), JSON.stringify(summary, null, 2), "utf8");
  return report;
}

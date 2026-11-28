/**
 * Structured results export (JSON + CSV) and comprehensive Markdown benchmark report
 * covering Sections 9, 10, 11, 12, 13, 14, and 15.
 *
 * Guarantees:
 * - Never truncates stored answers in JSON, CSV, or Best-10 sections.
 * - Computes comparative averages ONLY on questions where both Luna and Haiku
 *   succeeded and have valid blind evaluations.
 * - Never fabricates API pricing — marks cost unavailable if not configured.
 */
import fs from "node:fs";
import path from "node:path";
import type { BenchmarkConfig } from "./config";
import type { BenchmarkQuestion, SubCategory, TopCategory } from "./dataset";
import {
  CRITERION_WEIGHTS,
  latestEvaluationMap,
  type CriterionKey,
  type QuestionEvaluationRecord,
} from "./evaluator";
import { latestGenerationMap, type GenerationRecord } from "./runner";

export type CombinedQuestionResult = {
  questionId: string;
  programmingLanguage: string;
  technology: string;
  technicalCategory: TopCategory;
  subCategory: SubCategory;
  questionType: string;
  questionText: string;
  detectedRound: string;
  executionStatus: "complete" | "partial" | "failed";
  lunaStatus: "ok" | "error" | "missing";
  haikuStatus: "ok" | "error" | "missing";
  evalStatus: "ok" | "error" | "missing";
  lunaAnswer: string;
  haikuAnswer: string;
  lunaScores: Record<CriterionKey, number> | null;
  haikuScores: Record<CriterionKey, number> | null;
  lunaTotalScore: number | null;
  haikuTotalScore: number | null;
  scoreDiffLunaMinusHaiku: number | null;
  winner: "Luna" | "Haiku" | "Tie" | null;
  evaluationExplanation: string;
  evaluationConfidence: string;
  lunaMaterialErrors: string[];
  haikuMaterialErrors: string[];
  lunaFabricated: boolean;
  haikuFabricated: boolean;
  lunaJustifications: Record<CriterionKey, string> | null;
  haikuJustifications: Record<CriterionKey, string> | null;
  lunaSpokenWords: number | null;
  haikuSpokenWords: number | null;
  lunaCodeLines: number | null;
  haikuCodeLines: number | null;
  lunaLengthStatus: string;
  haikuLengthStatus: string;
  lunaLatencyMs: number | null;
  haikuLatencyMs: number | null;
  lunaTtftMs: number | null;
  haikuTtftMs: number | null;
  lunaInputTokens: number;
  lunaOutputTokens: number;
  lunaTotalTokens: number;
  haikuInputTokens: number;
  haikuOutputTokens: number;
  haikuTotalTokens: number;
  lunaRetryCount: number;
  haikuRetryCount: number;
  lunaEstimatedCostUsd: number | null;
  haikuEstimatedCostUsd: number | null;
  manualReviewFlags: string[];
  lunaError?: string;
  haikuError?: string;
  evalError?: string;
};

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const r2 = (n: number) => Math.round(n * 100) / 100;
const r1 = (n: number) => Math.round(n * 10) / 10;

function percentile(xs: number[], p: number): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]!;
}

function pairedStats(diffs: number[]): { mean: number; sd: number; tStat: number; cohensD: number } {
  if (diffs.length < 2) return { mean: avg(diffs), sd: 0, tStat: 0, cohensD: 0 };
  const m = avg(diffs);
  const variance = diffs.reduce((acc, d) => acc + Math.pow(d - m, 2), 0) / (diffs.length - 1);
  const sd = Math.sqrt(variance);
  const se = sd / Math.sqrt(diffs.length);
  return {
    mean: m,
    sd,
    tStat: se > 0 ? m / se : 0,
    cohensD: sd > 0 ? m / sd : 0,
  };
}

function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function fmtCost(v: number | null): string {
  if (v === null) return "Unavailable (pricing not configured)";
  return `$${v.toFixed(4)}`;
}

const CRITERION_LABELS: Array<{ key: CriterionKey; label: string; weight: number }> = [
  { key: "technicalAccuracy", label: "Technical accuracy", weight: 20 },
  { key: "completeness", label: "Answer completeness", weight: 15 },
  { key: "practicalExperience", label: "Practical real-world experience", weight: 15 },
  { key: "examplesAndCode", label: "Examples and code quality", weight: 10 },
  { key: "technicalDepth", label: "Internal working & technical depth", weight: 10 },
  { key: "productionUnderstanding", label: "Production-level understanding", weight: 10 },
  { key: "speakability", label: "Speakability & natural communication", weight: 10 },
  { key: "structureAndClarity", label: "Structure and clarity", weight: 5 },
  { key: "answerLength", label: "Appropriate answer length", weight: 5 },
];

const SECTION_10_SUBCATEGORIES: SubCategory[] = [
  "Python",
  "Django",
  "FastAPI",
  "Java",
  "Spring Boot",
  "C# / .NET",
  "ASP.NET Core",
  "JavaScript",
  "TypeScript",
  "Node.js",
  "PHP",
  "Go",
  "C / C++",
  "SQL and Databases",
  "OOP and Design Patterns",
  "REST APIs",
  "Microservices",
  "Redis",
  "Celery",
  "RabbitMQ",
  "Kafka",
  "Backend Architecture",
  "Security and Performance",
];

function summarizeStrengthsWeaknesses(
  rows: CombinedQuestionResult[],
  slot: "luna" | "haiku",
): { strengths: string; weaknesses: string } {
  if (!rows.length) return { strengths: "-", weaknesses: "-" };
  const avgs = CRITERION_LABELS.map((c) => {
    const vals = rows
      .map((r) => (slot === "luna" ? r.lunaScores?.[c.key] : r.haikuScores?.[c.key]))
      .filter((n): n is number => typeof n === "number");
    return { label: c.label, avg: avg(vals) };
  }).sort((a, b) => b.avg - a.avg);
  const top = avgs
    .slice(0, 2)
    .map((x) => `${x.label} (${x.avg.toFixed(1)})`)
    .join(", ");
  const bottom = avgs
    .slice(-2)
    .reverse()
    .map((x) => `${x.label} (${x.avg.toFixed(1)})`)
    .join(", ");
  return { strengths: top, weaknesses: bottom };
}

function categoryWinnerLabel(
  count: number,
  lunaAvg: number,
  haikuAvg: number,
): string {
  if (count < 3) return "Insufficient sample (n<3)";
  const diff = lunaAvg - haikuAvg;
  if (Math.abs(diff) < 0.75) return "Tie / Marginal";
  return diff > 0 ? "Luna" : "Haiku";
}

function blockquote(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => `> ${line}`)
    .join("\n");
}

function formatScoreBreakdown(scores: Record<CriterionKey, number>, total: number): string {
  return (
    `Total **${total.toFixed(2)}/100** — ` +
    `Acc ${scores.technicalAccuracy.toFixed(1)}, Comp ${scores.completeness.toFixed(1)}, ` +
    `Prac ${scores.practicalExperience.toFixed(1)}, Ex/Code ${scores.examplesAndCode.toFixed(1)}, ` +
    `Depth ${scores.technicalDepth.toFixed(1)}, Prod ${scores.productionUnderstanding.toFixed(1)}, ` +
    `Speak ${scores.speakability.toFixed(1)}, Struct ${scores.structureAndClarity.toFixed(1)}, ` +
    `Len ${scores.answerLength.toFixed(1)}`
  );
}

export function generateBenchmarkReport(args: {
  questions: BenchmarkQuestion[];
  cfg: BenchmarkConfig;
  runName: string;
}): {
  jsonPath: string;
  csvPath: string;
  reportPath: string;
  completeCount: number;
  totalQuestions: number;
} {
  const { questions, cfg, runName } = args;
  const responsesPath = path.join(cfg.resultsDir, "responses.jsonl");
  const evalPath = path.join(cfg.resultsDir, "evaluations.jsonl");
  fs.mkdirSync(cfg.resultsDir, { recursive: true });

  const genMap = latestGenerationMap(responsesPath);
  const evalMap = latestEvaluationMap(evalPath);

  const combined: CombinedQuestionResult[] = questions.map((q) => {
    const lGen: GenerationRecord | undefined = genMap.get(`${q.id}|luna`);
    const hGen: GenerationRecord | undefined = genMap.get(`${q.id}|haiku`);
    const ev: QuestionEvaluationRecord | undefined = evalMap.get(q.id);

    const lunaStatus = lGen ? lGen.status : "missing";
    const haikuStatus = hGen ? hGen.status : "missing";
    const evalStatus = ev ? ev.status : "missing";
    const isComplete =
      lunaStatus === "ok" && haikuStatus === "ok" && evalStatus === "ok" && Boolean(ev?.luna && ev?.haiku);

    return {
      questionId: q.id,
      programmingLanguage: q.language,
      technology: q.technology,
      technicalCategory: q.category,
      subCategory: q.subCategory,
      questionType: q.questionType,
      questionText: q.question,
      detectedRound: lGen?.detectedRound || hGen?.detectedRound || "unknown",
      executionStatus: isComplete
        ? "complete"
        : lunaStatus === "ok" || haikuStatus === "ok"
          ? "partial"
          : "failed",
      lunaStatus,
      haikuStatus,
      evalStatus,
      lunaAnswer: lGen?.answer ?? "",
      haikuAnswer: hGen?.answer ?? "",
      lunaScores: ev?.luna?.scores ?? null,
      haikuScores: ev?.haiku?.scores ?? null,
      lunaTotalScore: ev?.luna?.totalScore ?? null,
      haikuTotalScore: ev?.haiku?.totalScore ?? null,
      scoreDiffLunaMinusHaiku: ev?.scoreDifference ?? null,
      winner: ev?.winner ?? null,
      evaluationExplanation: ev?.evaluationExplanation ?? "",
      evaluationConfidence: ev?.evaluationConfidence ?? "",
      lunaMaterialErrors: ev?.luna?.materialTechnicalErrors ?? [],
      haikuMaterialErrors: ev?.haiku?.materialTechnicalErrors ?? [],
      lunaFabricated: ev?.luna?.fabricatedExperience ?? false,
      haikuFabricated: ev?.haiku?.fabricatedExperience ?? false,
      lunaJustifications: ev?.luna?.justifications ?? null,
      haikuJustifications: ev?.haiku?.justifications ?? null,
      lunaSpokenWords: ev?.luna?.deterministic.spokenWords ?? null,
      haikuSpokenWords: ev?.haiku?.deterministic.spokenWords ?? null,
      lunaCodeLines: ev?.luna?.deterministic.codeLines ?? null,
      haikuCodeLines: ev?.haiku?.deterministic.codeLines ?? null,
      lunaLengthStatus: ev?.luna?.deterministic.lengthStatus ?? "",
      haikuLengthStatus: ev?.haiku?.deterministic.lengthStatus ?? "",
      lunaLatencyMs: lGen?.status === "ok" ? lGen.latencyMs : null,
      haikuLatencyMs: hGen?.status === "ok" ? hGen.latencyMs : null,
      lunaTtftMs: lGen?.status === "ok" ? lGen.ttftMs : null,
      haikuTtftMs: hGen?.status === "ok" ? hGen.ttftMs : null,
      lunaInputTokens: lGen?.inputTokens ?? 0,
      lunaOutputTokens: lGen?.outputTokens ?? 0,
      lunaTotalTokens: lGen?.totalTokens ?? 0,
      haikuInputTokens: hGen?.inputTokens ?? 0,
      haikuOutputTokens: hGen?.outputTokens ?? 0,
      haikuTotalTokens: hGen?.totalTokens ?? 0,
      lunaRetryCount: lGen?.retryCount ?? 0,
      haikuRetryCount: hGen?.retryCount ?? 0,
      lunaEstimatedCostUsd: lGen?.estimatedCostUsd ?? null,
      haikuEstimatedCostUsd: hGen?.estimatedCostUsd ?? null,
      manualReviewFlags: ev?.manualReviewFlags ?? [],
      lunaError: lGen?.error,
      haikuError: hGen?.error,
      evalError: ev?.error,
    };
  });

  const complete = combined.filter((r) => r.executionStatus === "complete");
  const incomplete = combined.filter((r) => r.executionStatus !== "complete");

  // ── 1. Structured JSON export (complete untruncated dataset)
  const jsonPath = path.join(cfg.resultsDir, "benchmark-results.json");
  const lunaCostTotal =
    cfg.pricing.luna && complete.every((r) => r.lunaEstimatedCostUsd !== null)
      ? sum(complete.map((r) => r.lunaEstimatedCostUsd!))
      : null;
  const haikuCostTotal =
    cfg.pricing.haiku && complete.every((r) => r.haikuEstimatedCostUsd !== null)
      ? sum(complete.map((r) => r.haikuEstimatedCostUsd!))
      : null;

  const summaryPayload = {
    meta: {
      runName,
      generatedAt: new Date().toISOString(),
      lunaModel: cfg.lunaModel,
      haikuModel: cfg.haikuModel,
      independentJudgeModel: cfg.judgeModel,
      candidateSeniority: `${cfg.candidateYears}y (${cfg.candidateBand})`,
      totalQuestionsInDataset: questions.length,
      completePairedEvaluations: complete.length,
      incompleteCount: incomplete.length,
      weights: CRITERION_WEIGHTS,
      pricing: cfg.pricing,
    },
    overall:
      complete.length > 0
        ? {
            lunaAvgScore: r2(avg(complete.map((r) => r.lunaTotalScore!))),
            haikuAvgScore: r2(avg(complete.map((r) => r.haikuTotalScore!))),
            lunaWins: complete.filter((r) => r.winner === "Luna").length,
            haikuWins: complete.filter((r) => r.winner === "Haiku").length,
            ties: complete.filter((r) => r.winner === "Tie").length,
            lunaAvgLatencyMs: Math.round(avg(complete.map((r) => r.lunaLatencyMs!))),
            haikuAvgLatencyMs: Math.round(avg(complete.map((r) => r.haikuLatencyMs!))),
            lunaTotalTokens: sum(complete.map((r) => r.lunaTotalTokens)),
            haikuTotalTokens: sum(complete.map((r) => r.haikuTotalTokens)),
            lunaTotalCostUsd: lunaCostTotal,
            haikuTotalCostUsd: haikuCostTotal,
          }
        : null,
    results: combined,
  };
  fs.writeFileSync(jsonPath, JSON.stringify(summaryPayload, null, 2), "utf8");

  // ── 2. Structured CSV export (all Section 9 fields, untruncated)
  const csvPath = path.join(cfg.resultsDir, "benchmark-results.csv");
  const headers = [
    "question_id",
    "programming_language",
    "technology",
    "technical_category",
    "sub_category",
    "question_type",
    "detected_round",
    "question_text",
    "luna_answer",
    "haiku_answer",
    "luna_technical_accuracy",
    "haiku_technical_accuracy",
    "luna_completeness",
    "haiku_completeness",
    "luna_practical_experience",
    "haiku_practical_experience",
    "luna_examples_and_code",
    "haiku_examples_and_code",
    "luna_technical_depth",
    "haiku_technical_depth",
    "luna_production_understanding",
    "haiku_production_understanding",
    "luna_speakability",
    "haiku_speakability",
    "luna_structure_and_clarity",
    "haiku_structure_and_clarity",
    "luna_answer_length",
    "haiku_answer_length",
    "luna_total_score",
    "haiku_total_score",
    "score_diff_luna_minus_haiku",
    "winner",
    "evaluation_explanation",
    "evaluation_confidence",
    "luna_latency_ms",
    "haiku_latency_ms",
    "luna_ttft_ms",
    "haiku_ttft_ms",
    "luna_input_tokens",
    "luna_output_tokens",
    "luna_total_tokens",
    "haiku_input_tokens",
    "haiku_output_tokens",
    "haiku_total_tokens",
    "luna_estimated_cost_usd",
    "haiku_estimated_cost_usd",
    "luna_retry_count",
    "haiku_retry_count",
    "manual_review_flags",
    "execution_status",
  ];
  const csvLines = [headers.join(",")];
  for (const r of combined) {
    csvLines.push(
      [
        r.questionId,
        r.programmingLanguage,
        r.technology,
        r.technicalCategory,
        r.subCategory,
        r.questionType,
        r.detectedRound,
        r.questionText,
        r.lunaAnswer,
        r.haikuAnswer,
        r.lunaScores?.technicalAccuracy ?? "",
        r.haikuScores?.technicalAccuracy ?? "",
        r.lunaScores?.completeness ?? "",
        r.haikuScores?.completeness ?? "",
        r.lunaScores?.practicalExperience ?? "",
        r.haikuScores?.practicalExperience ?? "",
        r.lunaScores?.examplesAndCode ?? "",
        r.haikuScores?.examplesAndCode ?? "",
        r.lunaScores?.technicalDepth ?? "",
        r.haikuScores?.technicalDepth ?? "",
        r.lunaScores?.productionUnderstanding ?? "",
        r.haikuScores?.productionUnderstanding ?? "",
        r.lunaScores?.speakability ?? "",
        r.haikuScores?.speakability ?? "",
        r.lunaScores?.structureAndClarity ?? "",
        r.haikuScores?.structureAndClarity ?? "",
        r.lunaScores?.answerLength ?? "",
        r.haikuScores?.answerLength ?? "",
        r.lunaTotalScore ?? "",
        r.haikuTotalScore ?? "",
        r.scoreDiffLunaMinusHaiku ?? "",
        r.winner ?? "",
        r.evaluationExplanation,
        r.evaluationConfidence,
        r.lunaLatencyMs ?? "",
        r.haikuLatencyMs ?? "",
        r.lunaTtftMs ?? "",
        r.haikuTtftMs ?? "",
        r.lunaInputTokens,
        r.lunaOutputTokens,
        r.lunaTotalTokens,
        r.haikuInputTokens,
        r.haikuOutputTokens,
        r.haikuTotalTokens,
        r.lunaEstimatedCostUsd ?? "",
        r.haikuEstimatedCostUsd ?? "",
        r.lunaRetryCount,
        r.haikuRetryCount,
        r.manualReviewFlags.join("; "),
        r.executionStatus,
      ]
        .map(csvCell)
        .join(","),
    );
  }
  fs.writeFileSync(csvPath, csvLines.join("\n"), "utf8");

  // ── 3. Comprehensive Markdown Benchmark Report
  const reportPath = path.join(cfg.resultsDir, "benchmark-report.md");
  const L: string[] = [];
  const p = (s = "") => L.push(s);

  p(`# Comprehensive Technical Interview Benchmark: Luna vs Haiku (${questions.length} Questions)`);
  p();
  p(`- **Run Name:** \`${runName}\``);
  p(`- **Generated:** ${new Date().toISOString()}`);
  p(`- **Answer Generation Models:** Luna (\`${cfg.lunaModel}\`) vs Haiku (\`${cfg.haikuModel}\`) — strictly ONLY these two models generated interview answers.`);
  p(`- **Independent Blind Evaluator:** \`${cfg.judgeModel}\` (evaluation only; received anonymized \`Answer A\` / \`Answer B\` in a deterministic 50/50 balanced blind order, combined with deterministic length, syntax, and fabrication checks).`);
  p(`- **Target Seniority:** Senior Backend Engineer (${cfg.candidateYears} years / \`${cfg.candidateBand}\` band).`);
  p(`- **Prompt Fairness & Production Compatibility:** Both models received byte-for-byte identical Crackjob production system prompts (\`selectSolveSystemPrompt\` + \`COMMON_CORE\` + \`roundPromptFor\` + \`responseModeBlock\`), identical user prompts (\`assembleSolveUserText\` including \`technical_screening\` / \`sql_database\` mandatory rules, dynamic \`THIS-TURN ANSWER LENGTH\`, \`DIRECT-ANSWER ILLUSTRATIVE EXAMPLE\`, language & PostgreSQL settings), and identical output token ceiling (\`2400\`). Divergent per-model prompt adapters (\`MODEL_ADAPTERS.luna\` vs \`MODEL_ADAPTERS.haiku\`) and Haiku's production \`modelOutputTokenBudget\` cap were neutralized so neither model was advantaged or truncated artificially. Provider-mandatory API flags matched production (\`reasoning_effort: "low"\` for Luna technical tasks; \`thinking: { type: "disabled" }\` for Haiku; provider-default temperature for both).`);
  p(`- **Execution Completeness:** **${complete.length}/${questions.length}** paired questions completed and evaluated (**${combined.filter((r) => r.lunaStatus === "ok").length}** Luna ok, **${combined.filter((r) => r.haikuStatus === "ok").length}** Haiku ok, **${incomplete.length}** incomplete).`);
  p();

  if (incomplete.length > 0) {
    p(`> **WARNING — INCOMPLETE DATASET:** ${incomplete.length} question(s) did not complete both models and evaluation. Final production averages should only be relied on once 100/100 paired evaluations (200 successful answers) complete. Incomplete IDs: ${incomplete.map((r) => `${r.questionId}(L:${r.lunaStatus}/H:${r.haikuStatus}/E:${r.evalStatus})`).join(", ")}.`);
    p();
  }

  if (complete.length === 0) {
    p("No completed paired evaluations yet.");
    fs.writeFileSync(reportPath, L.join("\n"), "utf8");
    return { jsonPath, csvPath, reportPath, completeCount: 0, totalQuestions: questions.length };
  }

  const lunaTotals = complete.map((r) => r.lunaTotalScore!);
  const haikuTotals = complete.map((r) => r.haikuTotalScore!);
  const diffs = complete.map((r) => r.lunaTotalScore! - r.haikuTotalScore!);
  const stats = pairedStats(diffs);
  const lunaAvg = avg(lunaTotals);
  const haikuAvg = avg(haikuTotals);
  const lunaWins = complete.filter((r) => r.winner === "Luna").length;
  const haikuWins = complete.filter((r) => r.winner === "Haiku").length;
  const ties = complete.filter((r) => r.winner === "Tie").length;

  const critAvg = (slot: "luna" | "haiku", k: CriterionKey) =>
    avg(complete.map((r) => (slot === "luna" ? r.lunaScores![k] : r.haikuScores![k])));

  const lunaLatencies = complete.map((r) => r.lunaLatencyMs!);
  const haikuLatencies = complete.map((r) => r.haikuLatencyMs!);
  const lunaTtfts = complete.map((r) => r.lunaTtftMs).filter((n): n is number => n !== null);
  const haikuTtfts = complete.map((r) => r.haikuTtftMs).filter((n): n is number => n !== null);
  const lunaInTok = sum(complete.map((r) => r.lunaInputTokens));
  const lunaOutTok = sum(complete.map((r) => r.lunaOutputTokens));
  const lunaTotTok = sum(complete.map((r) => r.lunaTotalTokens));
  const haikuInTok = sum(complete.map((r) => r.haikuInputTokens));
  const haikuOutTok = sum(complete.map((r) => r.haikuOutputTokens));
  const haikuTotTok = sum(complete.map((r) => r.haikuTotalTokens));

  // ── Section A: Overall Performance
  p("## A. Overall Performance");
  p();
  p(`| Metric | Luna (\`${cfg.lunaModel}\`) | Haiku (\`${cfg.haikuModel}\`) | Delta (Luna - Haiku) |`);
  p("|---|---:|---:|---:|");
  p(`| Questions tested (paired complete) | ${complete.length} | ${complete.length} | 0 |`);
  p(`| **Average overall score (0–100)** | **${lunaAvg.toFixed(2)}** | **${haikuAvg.toFixed(2)}** | **${(lunaAvg - haikuAvg) >= 0 ? "+" : ""}${(lunaAvg - haikuAvg).toFixed(2)}** |`);
  for (const c of CRITERION_LABELS) {
    const la = critAvg("luna", c.key);
    const ha = critAvg("haiku", c.key);
    const d = la - ha;
    p(`| ${c.label} (${c.weight}%, 0–10) | ${la.toFixed(2)} | ${ha.toFixed(2)} | ${d >= 0 ? "+" : ""}${d.toFixed(2)} |`);
  }
  p(`| Average latency (ms) | ${Math.round(avg(lunaLatencies))} | ${Math.round(avg(haikuLatencies))} | ${Math.round(avg(lunaLatencies) - avg(haikuLatencies))} |`);
  p(`| Median / p95 latency (ms) | ${Math.round(percentile(lunaLatencies, 50))} / ${Math.round(percentile(lunaLatencies, 95))} | ${Math.round(percentile(haikuLatencies, 50))} / ${Math.round(percentile(haikuLatencies, 95))} | - |`);
  p(`| Average TTFT (ms) | ${Math.round(avg(lunaTtfts))} | ${Math.round(avg(haikuTtfts))} | ${Math.round(avg(lunaTtfts) - avg(haikuTtfts))} |`);
  p(`| Total token usage (in + out) | ${lunaTotTok.toLocaleString()} | ${haikuTotTok.toLocaleString()} | ${(lunaTotTok - haikuTotTok).toLocaleString()} |`);
  p(`| Total API cost | ${fmtCost(lunaCostTotal)} | ${fmtCost(haikuCostTotal)} | - |`);
  p(`| **Overall wins (Ties: ${ties})** | **${lunaWins}** | **${haikuWins}** | **${lunaWins - haikuWins >= 0 ? "+" : ""}${lunaWins - haikuWins}** |`);
  p();
  p(`**Statistical summary (paired Luna − Haiku across ${complete.length} questions):** mean difference = **${stats.mean >= 0 ? "+" : ""}${stats.mean.toFixed(2)}** points (SD = ${stats.sd.toFixed(2)}), paired *t* = **${stats.tStat.toFixed(2)}**, Cohen's *d* = **${stats.cohensD.toFixed(2)}**.`);
  p(`- Spoken length: Luna avg **${Math.round(avg(complete.map((r) => r.lunaSpokenWords!)))}** spoken words (${complete.filter((r) => r.lunaLengthStatus === "within").length}/${complete.length} within target; ${complete.filter((r) => r.lunaLengthStatus === "over").length} over; ${complete.filter((r) => r.lunaLengthStatus === "under").length} under) vs Haiku avg **${Math.round(avg(complete.map((r) => r.haikuSpokenWords!)))}** spoken words (${complete.filter((r) => r.haikuLengthStatus === "within").length}/${complete.length} within target; ${complete.filter((r) => r.haikuLengthStatus === "over").length} over; ${complete.filter((r) => r.haikuLengthStatus === "under").length} under).`);
  p(`- Material technical errors flagged: Luna **${complete.filter((r) => r.lunaMaterialErrors.length > 0).length}** questions vs Haiku **${complete.filter((r) => r.haikuMaterialErrors.length > 0).length}** questions.`);
  p(`- Fabricated personal experience flagged: Luna **${complete.filter((r) => r.lunaFabricated).length}** vs Haiku **${complete.filter((r) => r.haikuFabricated).length}**.`);
  p();

  // ── Section B: Language-wise & Technology-wise Comparison
  p("## B. Language-wise and Category-wise Comparison");
  p();
  p("### By Fine-Grained Technology / Sub-Category (Section 10 Coverage)");
  p();
  p("*Note: Categories with fewer than 3 questions are marked `Insufficient sample (n<3)` rather than forcing a technology-specific winner.*");
  p();
  p("| Technology / Category | Qs | Luna Avg | Haiku Avg | Diff (L−H) | Winner | Luna Key Strengths | Haiku Key Strengths |");
  p("|---|---:|---:|---:|---:|---|---|---|");
  for (const sub of SECTION_10_SUBCATEGORIES) {
    const rows = complete.filter((r) => r.subCategory === sub);
    if (!rows.length) continue;
    const la = avg(rows.map((r) => r.lunaTotalScore!));
    const ha = avg(rows.map((r) => r.haikuTotalScore!));
    const d = la - ha;
    const win = categoryWinnerLabel(rows.length, la, ha);
    const ls = summarizeStrengthsWeaknesses(rows, "luna");
    const hs = summarizeStrengthsWeaknesses(rows, "haiku");
    p(`| ${sub} | ${rows.length} | ${la.toFixed(2)} | ${ha.toFixed(2)} | ${d >= 0 ? "+" : ""}${d.toFixed(2)} | ${win} | ${ls.strengths} | ${hs.strengths} |`);
  }
  p();

  p("### By Top-Level Category (Section 3 Distribution — 100 Questions)");
  p();
  p("| Top-Level Category | Qs | Luna Avg | Haiku Avg | Diff (L−H) | Luna Wins | Haiku Wins | Ties | Winner | Key Weaknesses (Luna vs Haiku) |");
  p("|---|---:|---:|---:|---:|---:|---:|---:|---|---|");
  const topCats = [...new Set(questions.map((q) => q.category))];
  for (const cat of topCats) {
    const rows = complete.filter((r) => r.technicalCategory === cat);
    if (!rows.length) continue;
    const la = avg(rows.map((r) => r.lunaTotalScore!));
    const ha = avg(rows.map((r) => r.haikuTotalScore!));
    const d = la - ha;
    const lw = rows.filter((r) => r.winner === "Luna").length;
    const hw = rows.filter((r) => r.winner === "Haiku").length;
    const tw = rows.filter((r) => r.winner === "Tie").length;
    const ls = summarizeStrengthsWeaknesses(rows, "luna");
    const hs = summarizeStrengthsWeaknesses(rows, "haiku");
    p(`| ${cat} | ${rows.length} | ${la.toFixed(2)} | ${ha.toFixed(2)} | ${d >= 0 ? "+" : ""}${d.toFixed(2)} | ${lw} | ${hw} | ${tw} | ${categoryWinnerLabel(rows.length, la, ha)} | L: ${ls.weaknesses} \\| H: ${hs.weaknesses} |`);
  }
  p();

  p("### By Question Complexity Type (Section 6 Adaptive Length)");
  p();
  p("| Question Type | Qs | Luna Avg | Haiku Avg | Diff (L−H) | Luna Avg Words | Haiku Avg Words | Luna Len Score | Haiku Len Score |");
  p("|---|---:|---:|---:|---:|---:|---:|---:|---:|");
  const qTypes = [...new Set(questions.map((q) => q.questionType))];
  for (const qt of qTypes) {
    const rows = complete.filter((r) => r.questionType === qt);
    if (!rows.length) continue;
    const la = avg(rows.map((r) => r.lunaTotalScore!));
    const ha = avg(rows.map((r) => r.haikuTotalScore!));
    p(`| \`${qt}\` | ${rows.length} | ${la.toFixed(2)} | ${ha.toFixed(2)} | ${(la - ha) >= 0 ? "+" : ""}${(la - ha).toFixed(2)} | ${Math.round(avg(rows.map((r) => r.lunaSpokenWords!)))} | ${Math.round(avg(rows.map((r) => r.haikuSpokenWords!)))} | ${avg(rows.map((r) => r.lunaScores!.answerLength)).toFixed(2)} | ${avg(rows.map((r) => r.haikuScores!.answerLength)).toFixed(2)} |`);
  }
  p();

  // ── Section C: Best 10 Luna Answers
  const bestLuna = [...complete]
    .filter((r) => (r.scoreDiffLunaMinusHaiku ?? 0) > 0)
    .sort((a, b) => (b.scoreDiffLunaMinusHaiku ?? 0) - (a.scoreDiffLunaMinusHaiku ?? 0))
    .slice(0, 10);

  p("## C. Best 10 Luna Answers (Largest Luna Margin Over Haiku)");
  p();
  if (bestLuna.length === 0) {
    p("No questions where Luna outscored Haiku.");
    p();
  }
  for (let i = 0; i < bestLuna.length; i++) {
    const r = bestLuna[i]!;
    p(`### ${i + 1}. ${r.questionId} (${r.subCategory} / ${r.technology}) — Margin: Luna ${r.scoreDiffLunaMinusHaiku! >= 0 ? "+" : ""}${r.scoreDiffLunaMinusHaiku!.toFixed(2)}`);
    p();
    p(`**Question:** ${r.questionText}`);
    p();
    p(`- **Luna Scores:** ${formatScoreBreakdown(r.lunaScores!, r.lunaTotalScore!)}`);
    p(`- **Haiku Scores:** ${formatScoreBreakdown(r.haikuScores!, r.haikuTotalScore!)}`);
    p(`- **Why Luna Performed Better:** ${r.evaluationExplanation}`);
    if (r.haikuMaterialErrors.length) {
      p(`- **Haiku Material Technical Errors:** ${r.haikuMaterialErrors.join("; ")}`);
    }
    p();
    p("**Luna Answer (Full):**");
    p();
    p(blockquote(r.lunaAnswer));
    p();
    p("**Haiku Answer (Full):**");
    p();
    p(blockquote(r.haikuAnswer));
    p();
  }

  // ── Section D: Best 10 Haiku Answers
  const bestHaiku = [...complete]
    .filter((r) => (r.scoreDiffLunaMinusHaiku ?? 0) < 0)
    .sort((a, b) => (a.scoreDiffLunaMinusHaiku ?? 0) - (b.scoreDiffLunaMinusHaiku ?? 0))
    .slice(0, 10);

  p("## D. Best 10 Haiku Answers (Largest Haiku Margin Over Luna)");
  p();
  if (bestHaiku.length === 0) {
    p("No questions where Haiku outscored Luna.");
    p();
  }
  for (let i = 0; i < bestHaiku.length; i++) {
    const r = bestHaiku[i]!;
    const hMargin = -(r.scoreDiffLunaMinusHaiku ?? 0);
    p(`### ${i + 1}. ${r.questionId} (${r.subCategory} / ${r.technology}) — Margin: Haiku ${hMargin >= 0 ? "+" : ""}${hMargin.toFixed(2)}`);
    p();
    p(`**Question:** ${r.questionText}`);
    p();
    p(`- **Haiku Scores:** ${formatScoreBreakdown(r.haikuScores!, r.haikuTotalScore!)}`);
    p(`- **Luna Scores:** ${formatScoreBreakdown(r.lunaScores!, r.lunaTotalScore!)}`);
    p(`- **Why Haiku Performed Better:** ${r.evaluationExplanation}`);
    if (r.lunaMaterialErrors.length) {
      p(`- **Luna Material Technical Errors:** ${r.lunaMaterialErrors.join("; ")}`);
    }
    p();
    p("**Haiku Answer (Full):**");
    p();
    p(blockquote(r.haikuAnswer));
    p();
    p("**Luna Answer (Full):**");
    p();
    p(blockquote(r.lunaAnswer));
    p();
  }

  // ── Section E: Common Performance Issues
  const bothExcellent = complete.filter((r) => r.lunaTotalScore! >= 88 && r.haikuTotalScore! >= 88);
  const bothWeak = complete.filter((r) => r.lunaTotalScore! < 78 && r.haikuTotalScore! < 78);
  const bothMissingDetails = complete.filter(
    (r) => r.lunaScores!.completeness <= 7.5 && r.haikuScores!.completeness <= 7.5,
  );
  const lunaOverlong = complete.filter((r) => r.lunaLengthStatus === "over" || r.lunaScores!.answerLength <= 7.0);
  const haikuOverlong = complete.filter((r) => r.haikuLengthStatus === "over" || r.haikuScores!.answerLength <= 7.0);
  const lunaErrors = complete.filter((r) => r.lunaMaterialErrors.length > 0);
  const haikuErrors = complete.filter((r) => r.haikuMaterialErrors.length > 0);
  const lunaMoreNatural = complete.filter((r) => r.lunaScores!.speakability - r.haikuScores!.speakability >= 1.0);
  const haikuMoreNatural = complete.filter((r) => r.haikuScores!.speakability - r.lunaScores!.speakability >= 1.0);
  const manualReview = complete.filter((r) => r.manualReviewFlags.length > 0);

  p("## E. Common Performance Issues");
  p();
  p(`- **Both models excellent (>= 88/100):** ${bothExcellent.length} questions — ${bothExcellent.slice(0, 15).map((r) => `${r.questionId}(L:${r1(r.lunaTotalScore!)}/H:${r1(r.haikuTotalScore!)})`).join(", ") || "None"}`);
  p(`- **Both models below senior bar (< 78/100):** ${bothWeak.length} questions — ${bothWeak.map((r) => `${r.questionId}(L:${r1(r.lunaTotalScore!)}/H:${r1(r.haikuTotalScore!)})`).join(", ") || "None"}`);
  p(`- **Both models missing important technical details (completeness <= 7.5):** ${bothMissingDetails.length} questions — ${bothMissingDetails.map((r) => `${r.questionId}(${r.subCategory})`).join(", ") || "None"}`);
  p(`- **Length / verbosity issues (over target or length score <= 7.0):** Luna **${lunaOverlong.length}** (${lunaOverlong.slice(0, 10).map((r) => `${r.questionId}:${r.lunaSpokenWords}w`).join(", ") || "none"}) | Haiku **${haikuOverlong.length}** (${haikuOverlong.slice(0, 10).map((r) => `${r.questionId}:${r.haikuSpokenWords}w`).join(", ") || "none"})`);
  p(`- **Material technical errors / incorrect code:**`);
  if (!lunaErrors.length && !haikuErrors.length) {
    p("  - None flagged by the blind evaluator or deterministic syntax checks.");
  } else {
    for (const r of lunaErrors) {
      p(`  - **Luna** \`${r.questionId}\` (${r.subCategory}): ${r.lunaMaterialErrors.join("; ")}`);
    }
    for (const r of haikuErrors) {
      p(`  - **Haiku** \`${r.questionId}\` (${r.subCategory}): ${r.haikuMaterialErrors.join("; ")}`);
    }
  }
  p(`- **Speakability advantage (>= 1.0 pt gap on speakability):** Luna sounded noticeably more natural on **${lunaMoreNatural.length}** questions (${lunaMoreNatural.slice(0, 8).map((r) => r.questionId).join(", ") || "none"}); Haiku sounded noticeably more natural on **${haikuMoreNatural.length}** questions (${haikuMoreNatural.slice(0, 8).map((r) => r.questionId).join(", ") || "none"}).`);
  p(`- **Flagged for manual verification (${manualReview.length} questions):** ${manualReview.slice(0, 15).map((r) => `${r.questionId}[${r.manualReviewFlags.join(",")}]`).join("; ") || "None"}`);
  p();

  // ── Section F: Strengths and Weaknesses
  const lunaSW = summarizeStrengthsWeaknesses(complete, "luna");
  const haikuSW = summarizeStrengthsWeaknesses(complete, "haiku");
  const lunaStrongerCriteria = CRITERION_LABELS.filter(
    (c) => critAvg("luna", c.key) - critAvg("haiku", c.key) >= 0.15,
  );
  const haikuStrongerCriteria = CRITERION_LABELS.filter(
    (c) => critAvg("haiku", c.key) - critAvg("luna", c.key) >= 0.15,
  );

  p("## F. Overall Strengths and Weaknesses");
  p();
  p(`### Luna (\`${cfg.lunaModel}\`)`);
  p(`- **Highest-scoring criteria:** ${lunaSW.strengths}`);
  p(`- **Lowest-scoring criteria:** ${lunaSW.weaknesses}`);
  p(`- **Criteria where Luna outperforms Haiku (>= +0.15):** ${lunaStrongerCriteria.map((c) => `${c.label} (+${(critAvg("luna", c.key) - critAvg("haiku", c.key)).toFixed(2)})`).join(", ") || "None"}`);
  p(`- **Operational profile:** avg latency ${Math.round(avg(lunaLatencies))}ms (TTFT ${Math.round(avg(lunaTtfts))}ms), avg ${Math.round(lunaOutTok / complete.length)} output tokens, ${complete.filter((r) => r.lunaLengthStatus === "within").length}/${complete.length} within spoken length target.`);
  p();
  p(`### Haiku (\`${cfg.haikuModel}\`)`);
  p(`- **Highest-scoring criteria:** ${haikuSW.strengths}`);
  p(`- **Lowest-scoring criteria:** ${haikuSW.weaknesses}`);
  p(`- **Criteria where Haiku outperforms Luna (>= +0.15):** ${haikuStrongerCriteria.map((c) => `${c.label} (+${(critAvg("haiku", c.key) - critAvg("luna", c.key)).toFixed(2)})`).join(", ") || "None"}`);
  p(`- **Operational profile:** avg latency ${Math.round(avg(haikuLatencies))}ms (TTFT ${Math.round(avg(haikuTtfts))}ms), avg ${Math.round(haikuOutTok / complete.length)} output tokens, ${complete.filter((r) => r.haikuLengthStatus === "within").length}/${complete.length} within spoken length target.`);
  p();

  // ── Section G: Token Usage, Latency & Cost Comparison (Section 11)
  const scale100 = complete.length > 0 ? 100 / complete.length : 1;
  const lunaCost100 = lunaCostTotal !== null ? lunaCostTotal * scale100 : null;
  const haikuCost100 = haikuCostTotal !== null ? haikuCostTotal * scale100 : null;
  const lunaQualPerDollar = lunaCost100 && lunaCost100 > 0 ? lunaAvg / lunaCost100 : null;
  const haikuQualPerDollar = haikuCost100 && haikuCost100 > 0 ? haikuAvg / haikuCost100 : null;

  p("## G. Token Usage, Latency, Reliability, and Cost Comparison");
  p();
  p(`| Metric | Luna (\`${cfg.lunaModel}\`) | Haiku (\`${cfg.haikuModel}\`) |`);
  p("|---|---:|---:|");
  p(`| Average input tokens / question | ${Math.round(lunaInTok / complete.length).toLocaleString()} | ${Math.round(haikuInTok / complete.length).toLocaleString()} |`);
  p(`| Average output tokens / question | ${Math.round(lunaOutTok / complete.length).toLocaleString()} | ${Math.round(haikuOutTok / complete.length).toLocaleString()} |`);
  p(`| Average total tokens / question | ${Math.round(lunaTotTok / complete.length).toLocaleString()} | ${Math.round(haikuTotTok / complete.length).toLocaleString()} |`);
  p(`| Total input tokens (${complete.length} Qs) | ${lunaInTok.toLocaleString()} | ${haikuInTok.toLocaleString()} |`);
  p(`| Total output tokens (${complete.length} Qs) | ${lunaOutTok.toLocaleString()} | ${haikuOutTok.toLocaleString()} |`);
  p(`| Total tokens (${complete.length} Qs) | ${lunaTotTok.toLocaleString()} | ${haikuTotTok.toLocaleString()} |`);
  p(`| Average TTFT (ms) | ${Math.round(avg(lunaTtfts))} | ${Math.round(avg(haikuTtfts))} |`);
  p(`| Average total latency (ms) | ${Math.round(avg(lunaLatencies))} | ${Math.round(avg(haikuLatencies))} |`);
  p(`| p50 / p95 latency (ms) | ${Math.round(percentile(lunaLatencies, 50))} / ${Math.round(percentile(lunaLatencies, 95))} | ${Math.round(percentile(haikuLatencies, 50))} / ${Math.round(percentile(haikuLatencies, 95))} |`);
  p(`| API errors (unresolved) | ${combined.filter((r) => r.lunaStatus === "error").length} | ${combined.filter((r) => r.haikuStatus === "error").length} |`);
  p(`| Total retries needed | ${sum(combined.map((r) => r.lunaRetryCount))} | ${sum(combined.map((r) => r.haikuRetryCount))} |`);
  p(`| Total estimated API cost | ${fmtCost(lunaCostTotal)} | ${fmtCost(haikuCostTotal)} |`);
  p(`| Estimated cost per 100 questions | ${fmtCost(lunaCost100)} | ${fmtCost(haikuCost100)} |`);
  p(`| Quality score per $1 (per 100 Qs) | ${lunaQualPerDollar !== null ? lunaQualPerDollar.toFixed(1) : "Unavailable (pricing not configured)"} | ${haikuQualPerDollar !== null ? haikuQualPerDollar.toFixed(1) : "Unavailable (pricing not configured)"} |`);
  p();
  if (!cfg.pricing.luna || !cfg.pricing.haiku) {
    p("*Pricing note: Model unit pricing is not configured in this repository or `.env`, so currency costs are marked unavailable rather than guessed. To compute exact USD costs on the same saved results, set `LUNA_INPUT_USD_PER_1M`, `LUNA_OUTPUT_USD_PER_1M`, `HAIKU_INPUT_USD_PER_1M`, and `HAIKU_OUTPUT_USD_PER_1M` and re-run `report`.*");
    p();
  }

  // ── Section H: Final Production Recommendation (Section 13 — all 11 questions)
  const pickWinner = (l: number, h: number, tol = 0.15) => {
    const d = l - h;
    if (Math.abs(d) < tol) return `Virtually tied (Luna ${l.toFixed(2)} vs Haiku ${h.toFixed(2)}, diff ${d >= 0 ? "+" : ""}${d.toFixed(2)})`;
    return d > 0
      ? `**Luna** (${l.toFixed(2)} vs ${h.toFixed(2)}, +${d.toFixed(2)})`
      : `**Haiku** (${h.toFixed(2)} vs ${l.toFixed(2)}, +${(-d).toFixed(2)})`;
  };
  const overallGap = Math.abs(lunaAvg - haikuAvg);
  const meaningful = overallGap >= 1.5 && Math.abs(stats.tStat) >= 2.0;
  const recommendedDefault =
    overallGap < 1.0
      ? `Scores are very close (${lunaAvg.toFixed(2)} vs ${haikuAvg.toFixed(2)}, Δ=${(lunaAvg - haikuAvg).toFixed(2)}, t=${stats.tStat.toFixed(2)}); choose based on latency (${Math.round(avg(lunaLatencies))}ms vs ${Math.round(avg(haikuLatencies))}ms), token efficiency (${Math.round(lunaOutTok / complete.length)} vs ${Math.round(haikuOutTok / complete.length)} out tok/q), and your actual billed unit pricing.`
      : lunaAvg > haikuAvg
        ? `**Luna (\`${cfg.lunaModel}\`)** is recommended as the default Technical Screening model (${lunaAvg.toFixed(2)} vs ${haikuAvg.toFixed(2)}, ${lunaWins} wins vs ${haikuWins}, t=${stats.tStat.toFixed(2)}, d=${stats.cohensD.toFixed(2)}).`
        : `**Haiku (\`${cfg.haikuModel}\`)** should remain the default Technical Screening model (${haikuAvg.toFixed(2)} vs ${lunaAvg.toFixed(2)}, ${haikuWins} wins vs ${lunaWins}, t=${stats.tStat.toFixed(2)}, d=${stats.cohensD.toFixed(2)}).`;

  const seniorComplexRows = complete.filter(
    (r) =>
      r.questionType === "production_issue" ||
      r.questionType === "architecture" ||
      r.questionType === "internal_working",
  );
  const lSenior = avg(seniorComplexRows.map((r) => r.lunaTotalScore!));
  const hSenior = avg(seniorComplexRows.map((r) => r.haikuTotalScore!));

  p("## H. Final Production Recommendation (Evidence-Based)");
  p();
  p(`1. **Best overall technical interview answers:** ${pickWinner(lunaAvg, haikuAvg, 0.75)} — ${meaningful ? "statistically and practically meaningful difference" : "narrow difference; inspect latency and per-category strengths alongside overall score"} (paired *t* = ${stats.tStat.toFixed(2)}, Cohen's *d* = ${stats.cohensD.toFixed(2)}).`);
  p(`2. **Better technical accuracy (20%):** ${pickWinner(critAvg("luna", "technicalAccuracy"), critAvg("haiku", "technicalAccuracy"))} (material errors: Luna ${lunaErrors.length}, Haiku ${haikuErrors.length}).`);
  p(`3. **Better practical engineering experience (15%):** ${pickWinner(critAvg("luna", "practicalExperience"), critAvg("haiku", "practicalExperience"))}.`);
  p(`4. **Better real-world examples:** Evaluated jointly with code quality — ${pickWinner(critAvg("luna", "examplesAndCode"), critAvg("haiku", "examplesAndCode"))}, and production understanding — ${pickWinner(critAvg("luna", "productionUnderstanding"), critAvg("haiku", "productionUnderstanding"))}.`);
  p(`5. **Better code examples:** Across code-required/helpful questions (${complete.filter((r) => r.lunaCodeLines! > 0 || r.haikuCodeLines! > 0).length} Qs with code), Luna avg code/example score = ${avg(complete.filter((r) => r.lunaCodeLines! > 0 || r.haikuCodeLines! > 0).map((r) => r.lunaScores!.examplesAndCode)).toFixed(2)} vs Haiku = ${avg(complete.filter((r) => r.lunaCodeLines! > 0 || r.haikuCodeLines! > 0).map((r) => r.haikuScores!.examplesAndCode)).toFixed(2)}.`);
  p(`6. **Explains internal working more effectively (10%):** ${pickWinner(critAvg("luna", "technicalDepth"), critAvg("haiku", "technicalDepth"))}.`);
  p(`7. **More natural and speakable answers (10%):** ${pickWinner(critAvg("luna", "speakability"), critAvg("haiku", "speakability"))}.`);
  p(`8. **Best balance between answer quality and length (5%):** ${pickWinner(critAvg("luna", "answerLength"), critAvg("haiku", "answerLength"))} (Luna within target ${complete.filter((r) => r.lunaLengthStatus === "within").length}/${complete.length}, avg ${Math.round(avg(complete.map((r) => r.lunaSpokenWords!)))} words; Haiku within target ${complete.filter((r) => r.haikuLengthStatus === "within").length}/${complete.length}, avg ${Math.round(avg(complete.map((r) => r.haikuSpokenWords!)))} words).`);
  p(`9. **Better for senior-level complex questions (internal working, production issues, architecture — ${seniorComplexRows.length} Qs):** ${pickWinner(lSenior, hSenior, 0.75)}.`);
  p(`10. **Better quality relative to API cost:** ${lunaQualPerDollar !== null && haikuQualPerDollar !== null ? `Luna ${lunaQualPerDollar.toFixed(1)} quality pts/$ vs Haiku ${haikuQualPerDollar.toFixed(1)} quality pts/$` : `Currency pricing is not configured in the repo; comparing token consumption instead, Luna used ${lunaTotTok.toLocaleString()} total tokens (${Math.round(lunaOutTok / complete.length)} avg output tokens/Q) vs Haiku's ${haikuTotTok.toLocaleString()} total tokens (${Math.round(haikuOutTok / complete.length)} avg output tokens/Q).`}`);
  p(`11. **Recommended default for Technical Screening in Crackjob:** ${recommendedDefault}`);
  p();

  // ── Section I: Complete Per-Question Score Summary Table
  p("## I. Per-Question Summary Table (All 100 Questions)");
  p();
  p("| ID | Sub-Category | Type | Luna | Haiku | Diff | Winner | Conf | L Words | H Words | L ms | H ms | Flags |");
  p("|---|---|---|---:|---:|---:|---|---|---:|---:|---:|---:|---|");
  for (const r of combined) {
    const ls = r.lunaTotalScore !== null ? r.lunaTotalScore.toFixed(1) : r.lunaStatus;
    const hs = r.haikuTotalScore !== null ? r.haikuTotalScore.toFixed(1) : r.haikuStatus;
    const ds =
      r.scoreDiffLunaMinusHaiku !== null
        ? `${r.scoreDiffLunaMinusHaiku >= 0 ? "+" : ""}${r.scoreDiffLunaMinusHaiku.toFixed(1)}`
        : "-";
    p(
      `| ${r.questionId} | ${r.subCategory} | \`${r.questionType}\` | ${ls} | ${hs} | ${ds} | ${r.winner ?? "-"} | ${r.evaluationConfidence || "-"} | ${r.lunaSpokenWords ?? "-"} | ${r.haikuSpokenWords ?? "-"} | ${r.lunaLatencyMs ?? "-"} | ${r.haikuLatencyMs ?? "-"} | ${r.manualReviewFlags.join(", ") || "-"} |`,
    );
  }
  p();

  // ── Section J: Re-Run Instructions
  p("## J. How to Re-Run This Benchmark");
  p();
  p("All benchmark code is isolated under `website/benchmarks/luna-vs-haiku/` and does not modify production code, prompts, or routing.");
  p();
  p("```powershell");
  p("cd website");
  p("# 1. Check API key readiness & model configuration (free)");
  p("npx --yes tsx benchmarks/luna-vs-haiku/cli.ts check");
  p("");
  p("# 2. Verify dataset distribution (100 Qs) & production prompt routing (free)");
  p("npx --yes tsx benchmarks/luna-vs-haiku/cli.ts dry --run v1");
  p("");
  p("# 3. Run all 100 questions on Luna and Haiku (200 calls, resumable)");
  p("npx --yes tsx benchmarks/luna-vs-haiku/cli.ts run --run v1 --concurrency 4");
  p("");
  p("# 4. Run blind independent evaluation on all completed pairs (resumable)");
  p("npx --yes tsx benchmarks/luna-vs-haiku/cli.ts eval --run v1 --concurrency 4");
  p("");
  p("# 5. Generate JSON, CSV, and Markdown report");
  p("npx --yes tsx benchmarks/luna-vs-haiku/cli.ts report --run v1");
  p("");
  p("# Optional: compute exact USD costs by setting pricing env vars before 'report'");
  p("# $env:LUNA_INPUT_USD_PER_1M='...'; $env:LUNA_OUTPUT_USD_PER_1M='...'");
  p("# $env:HAIKU_INPUT_USD_PER_1M='...'; $env:HAIKU_OUTPUT_USD_PER_1M='...'");
  p("```");

  fs.writeFileSync(reportPath, L.join("\n"), "utf8");
  return {
    jsonPath,
    csvPath,
    reportPath,
    completeCount: complete.length,
    totalQuestions: questions.length,
  };
}

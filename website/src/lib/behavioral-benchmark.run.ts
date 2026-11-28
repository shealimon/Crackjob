/**
 * Luna 6 vs Haiku — behavioral benchmark runner (LIVE, costs API tokens).
 *
 * Uses the production pipeline via runSolveWithForcedModel (ai.ts): identical
 * system prompt, assembled user text, candidate profile, token budget and
 * provider params for both models; only the forced model differs.
 *
 * Usage:
 *   npx tsx src/lib/behavioral-benchmark.run.ts --phase=before --concurrency=4
 *   npx tsx src/lib/behavioral-benchmark.run.ts --phase=after --concurrency=4
 *   npx tsx src/lib/behavioral-benchmark.run.ts --phase=personalization --concurrency=4
 *   npx tsx src/lib/behavioral-benchmark.run.ts --phase=intent --concurrency=4
 * Options: --limit=N --questions=1,2,3 --models=luna,haiku --scenario=detailed
 *
 * Checkpoints each answer to benchmark-results/behavioral/<phase>.jsonl so a
 * rerun resumes instead of re-billing completed calls. Summaries are written
 * to <phase>.summary.json and <phase>.report.md.
 * API cost: the codebase has no per-token pricing table for these model IDs,
 * so cost is reported as tokens only (never invented prices).
 */
import "dotenv/config";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getAiConfig, runSolveWithForcedModel } from "./ai";
import {
  BEHAVIORAL_BENCHMARK_QUESTIONS,
  BEHAVIORAL_INTENT_PROBES,
  type BehavioralBenchmarkQuestion,
} from "./behavioral-benchmark-questions";
import { BENCHMARK_PROFILES, scoreBehavioralAnswer, type CandidateScenario } from "./behavioral-benchmark";
import { detectSolveInterviewRound } from "./solve-routing";

type Row = {
  phase: string;
  scenario: CandidateScenario;
  id: number;
  category: string;
  question: string;
  intent: string;
  modelKey: "luna" | "haiku";
  model: string;
  answer: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  detectedRound: string;
  score: ReturnType<typeof scoreBehavioralAnswer> | null;
  error?: string;
};

function arg(name: string, fallback: string): string {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split("=").slice(1).join("=") : fallback;
}

const phase = arg("phase", "before");
const concurrency = Math.max(1, Number(arg("concurrency", "4")) || 4);
const limit = Number(arg("limit", "0")) || 0;
const scenarioArg = arg("scenario", "detailed") as CandidateScenario;
const modelKeys = arg("models", "luna,haiku").split(",").map((s) => s.trim()).filter(Boolean) as Array<"luna" | "haiku">;
const onlyIds = arg("questions", "").split(",").map((s) => Number(s)).filter(Boolean);

const outDir = join(process.cwd(), "benchmark-results", "behavioral");
mkdirSync(outDir, { recursive: true });
const jsonlPath = join(outDir, `${phase}.jsonl`);

function loadDone(): Set<string> {
  if (!existsSync(jsonlPath)) return new Set();
  const done = new Set<string>();
  for (const line of readFileSync(jsonlPath, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try {
      const r = JSON.parse(line) as Row;
      if (!r.error) done.add(`${r.scenario}:${r.id}:${r.modelKey}`);
    } catch { /* ignore partial line */ }
  }
  return done;
}

async function main(): Promise<void> {
  if (arg("rescore", "") === phase || process.argv.includes("--rescore")) {
    const rows = readFileSync(jsonlPath, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Row);
    const rescored = rows.map((r) =>
      r.error || !r.answer
        ? r
        : { ...r, score: scoreBehavioralAnswer({ answer: r.answer, question: r.question, intent: r.intent as "past_experience", scenario: r.scenario }) },
    );
    writeFileSync(jsonlPath, rescored.map((r) => JSON.stringify(r)).join("\n") + "\n");
    writeSummary();
    console.log(`[benchmark] rescored ${rescored.length} rows for phase=${phase}`);
    return;
  }
  const config = getAiConfig();
  const modelByKey = { luna: config.lunaModel, haiku: config.haikuModel } as const;
  console.log(`[benchmark] phase=${phase} luna=${modelByKey.luna} haiku=${modelByKey.haiku} concurrency=${concurrency}`);

  type Job = { q: BehavioralBenchmarkQuestion; scenario: CandidateScenario; modelKey: "luna" | "haiku" };
  const jobs: Job[] = [];
  if (phase === "personalization") {
    const probeIds = [1, 11, 25, 31, 35, 41, 61, 71, 81, 91, 28, 54];
    const probeQs = BEHAVIORAL_BENCHMARK_QUESTIONS.filter((q) => probeIds.includes(q.id));
    for (const scenario of ["detailed", "limited", "none"] as CandidateScenario[])
      for (const q of probeQs) for (const m of modelKeys) jobs.push({ q, scenario, modelKey: m });
  } else if (phase.startsWith("intent-probes")) {
    const probes = BEHAVIORAL_INTENT_PROBES.map((p, i) => ({
      id: 1001 + i, category: `Intent probe: ${p.kind}`, question: p.question,
      intent: p.kind === "situational" ? "hypothetical" : p.kind === "opinion" ? "habit_or_opinion" : "past_experience",
    })) as unknown as BehavioralBenchmarkQuestion[];
    for (const q of probes) for (const m of modelKeys) jobs.push({ q, scenario: "detailed", modelKey: m });
  } else {
    let qs = BEHAVIORAL_BENCHMARK_QUESTIONS;
    if (onlyIds.length) qs = qs.filter((q) => onlyIds.includes(q.id));
    if (limit) qs = qs.slice(0, limit);
    for (const q of qs) for (const m of modelKeys) jobs.push({ q, scenario: scenarioArg, modelKey: m });
  }

  const done = loadDone();
  const pending = jobs.filter((j) => !done.has(`${j.scenario}:${j.q.id}:${j.modelKey}`));
  console.log(`[benchmark] jobs=${jobs.length} done=${jobs.length - pending.length} pending=${pending.length}`);

  let idx = 0;
  async function worker(): Promise<void> {
    for (;;) {
      const job = pending[idx++];
      if (!job) return;
      const profile = BENCHMARK_PROFILES[job.scenario];
      const model = modelByKey[job.modelKey];
      const base: Row = {
        phase, scenario: job.scenario, id: job.q.id, category: job.q.category,
        question: job.q.question, intent: job.q.intent, modelKey: job.modelKey, model,
        answer: "", latencyMs: 0, inputTokens: 0, outputTokens: 0,
        detectedRound: detectSolveInterviewRound(job.q.question), score: null,
      };
      try {
        const res = await runSolveWithForcedModel(
          {
            mode: "auto",
            source: "text",
            questionText: job.q.question,
            extraContext: profile.extraContext,
            liveExperience:
              profile.years == null
                ? { years: null, band: null, source: "unknown" as const }
                : { years: profile.years, band: profile.band!, source: "profile" as const },
          },
          model,
        );
        const row: Row = {
          ...base, answer: res.text, latencyMs: res.latencyMs,
          inputTokens: res.inputTokens, outputTokens: res.outputTokens,
          score: scoreBehavioralAnswer({ answer: res.text, question: job.q.question, intent: job.q.intent, scenario: job.scenario }),
        };
        appendFileSync(jsonlPath, JSON.stringify(row) + "\n");
        console.log(`[ok] ${job.scenario} Q${job.q.id} ${job.modelKey} score=${row.score?.total} ${res.latencyMs}ms out=${res.outputTokens}t`);
      } catch (e) {
        const row: Row = { ...base, error: e instanceof Error ? e.message.slice(0, 300) : String(e) };
        appendFileSync(jsonlPath, JSON.stringify(row) + "\n");
        console.log(`[err] ${job.scenario} Q${job.q.id} ${job.modelKey}: ${row.error}`);
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  writeSummary();
  console.log(`[benchmark] wrote ${jsonlPath}`);
}

function writeSummary(): void {
  if (!existsSync(jsonlPath)) return;
  const rows = readFileSync(jsonlPath, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Row);
  const ok = rows.filter((r) => !r.error && r.score);
  const byModel = (k: string) => ok.filter((r) => r.modelKey === k);
  const avg = (rs: Row[], f: (r: Row) => number) => (rs.length ? rs.reduce((s, r) => s + f(r), 0) / rs.length : 0);
  const summary: Record<string, unknown> = { phase, generatedRows: ok.length, errors: rows.length - ok.length };
  for (const k of ["luna", "haiku"] as const) {
    const rs = byModel(k);
    if (!rs.length) continue;
    summary[k] = {
      model: rs[0]!.model, answers: rs.length,
      avgTotal: +avg(rs, (r) => r.score!.total).toFixed(2),
      avgStar: +avg(rs, (r) => r.score!.star).toFixed(2),
      avgRelevance: +avg(rs, (r) => r.score!.relevance).toFixed(2),
      avgPersonalization: +avg(rs, (r) => r.score!.personalization).toFixed(2),
      avgNatural: +avg(rs, (r) => r.score!.natural).toFixed(2),
      avgResult: +avg(rs, (r) => r.score!.result).toFixed(2),
      avgConciseness: +avg(rs, (r) => r.score!.conciseness).toFixed(2),
      fabricationIncidents: rs.reduce((s, r) => s + r.score!.fabrication.incidents, 0),
      avgLatencyMs: Math.round(avg(rs, (r) => r.latencyMs)),
      avgInputTokens: Math.round(avg(rs, (r) => r.inputTokens)),
      avgOutputTokens: Math.round(avg(rs, (r) => r.outputTokens)),
      totalTokens: rs.reduce((s, r) => s + r.inputTokens + r.outputTokens, 0),
      avgWords: Math.round(avg(rs, (r) => r.score!.wordCount)),
      cost: "not calculable — no per-token pricing table for these model IDs in this codebase",
    };
  }
  // category + question-wise (detailed scenario only for main phases)
  const main = ok.filter((r) => r.scenario === "detailed");
  const cats: Record<string, { luna?: number; haiku?: number }> = {};
  for (const r of main) {
    cats[r.category] ??= {};
    const bucket = cats[r.category]!;
    const cur = bucket[r.modelKey as "luna" | "haiku"];
    bucket[r.modelKey as "luna" | "haiku"] = (cur ?? 0) + r.score!.total;
    // store count separately via key suffix
  }
  const catCounts: Record<string, { luna: number; haiku: number }> = {};
  for (const r of main) {
    catCounts[r.category] ??= { luna: 0, haiku: 0 };
    catCounts[r.category]![r.modelKey as "luna" | "haiku"]++;
  }
  summary.categories = Object.fromEntries(
    Object.entries(cats).map(([c, v]) => [c, {
      luna: v.luna != null ? +(v.luna / Math.max(1, catCounts[c]!.luna)).toFixed(2) : null,
      haiku: v.haiku != null ? +(v.haiku / Math.max(1, catCounts[c]!.haiku)).toFixed(2) : null,
    }]),
  );
  const qw: Array<Record<string, unknown>> = [];
  for (const q of BEHAVIORAL_BENCHMARK_QUESTIONS) {
    const l = main.find((r) => r.id === q.id && r.modelKey === "luna" && r.score);
    const h = main.find((r) => r.id === q.id && r.modelKey === "haiku" && r.score);
    if (!l && !h) continue;
    qw.push({
      id: q.id, category: q.category, question: q.question,
      luna: l?.score?.total ?? null, haiku: h?.score?.total ?? null,
      winner: l && h ? (l.score!.total === h.score!.total ? "tie" : l.score!.total > h.score!.total ? "luna" : "haiku") : "single",
      lunaFab: l?.score?.fabrication.incidents ?? null, haikuFab: h?.score?.fabrication.incidents ?? null,
      lunaWords: l?.score?.wordCount ?? null, haikuWords: h?.score?.wordCount ?? null,
      detectedRound: l?.detectedRound ?? h?.detectedRound ?? null,
    });
  }
  summary.questionWise = qw;
  summary.scenarios = [...new Set(ok.map((r) => r.scenario))];
  writeFileSync(join(outDir, `${phase}.summary.json`), JSON.stringify(summary, null, 2));
}

void main().catch((e) => { console.error(e); process.exit(1); });

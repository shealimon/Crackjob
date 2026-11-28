/**
 * Answer-quality test runner (real generation path, test-only wrapper).
 *
 *   npx tsx tests/answer-quality/run.ts dry    --run baseline
 *   npx tsx tests/answer-quality/run.ts gen    --run baseline --smoke
 *   npx tsx tests/answer-quality/run.ts gen    --run baseline --round hr_screening
 *   npx tsx tests/answer-quality/run.ts judge  --run baseline
 *   npx tsx tests/answer-quality/run.ts report --run baseline
 *
 * Flags: --ids A,B  --round <dataset round>  --smoke  --limit N  --repeat N
 *        --variants with|without|both  --source voice|text  --concurrency N
 *        --wpm N  --judge-model M  --retry-errors
 *
 * `dry` is free (no model calls). `gen` and `judge` call OpenAI and are resumable:
 * completed keys in the run folder are skipped. The wrapper calls `streamSolve()`
 * directly with the same SolveOptions the /api/ai/analyze/stream route builds,
 * minus auth / credits / DB writes (no production data is touched).
 */
import fs from "node:fs";
import path from "node:path";
import { loadTestEnv, hasOpenAiKey } from "./env";
import { DATASET, EXPECTED_COUNTS, type DatasetRound, type TestQuestion } from "./dataset";
import { CANDIDATE_RESUME } from "./fixtures";
import { runDeterministicChecks, type DeterministicReport, type LengthBand } from "./checks";
import { DEFAULT_JUDGE_MODEL, judgeAnswer, type JudgeResult } from "./judge";
import { applyGates, verdictFor, weightedScore, type Verdict } from "./score";
import { writeReport } from "./report";
import type { AnswerRecord, JudgmentRecord, Variant } from "./types";

const ROOT = path.join(process.cwd(), "tests", "answer-quality");

const SMOKE_IDS = [
  "HR-01", // self intro (resume-grounded)
  "HR-17", // expected CTC (resume gap — must not invent)
  "TS-05", // GIL (concept)
  "TS-27", // INNER vs LEFT JOIN (SQL)
  "TS-33", // N+1 (concept + code/sql)
  "TS-56", // project architecture (resume-grounded)
  "BH-06", // disagreed with teammate (STAR, resume gap)
  "BH-21", // biggest failure (resume gap — must not invent)
  "CL-13", // unclear requirements (client)
  "CL-25", // resolved a client escalation (resume gap)
  "HM-14", // tech debt vs delivery (HM judgment)
  "HM-37", // first 90 days (HM, role unknown)
];
const SMOKE_NORESUME = new Set(["HR-01", "HR-17", "TS-56", "BH-21"]);

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

function readJsonl<T>(file: string): T[] {
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as T);
}
function appendJsonl(file: string, rec: unknown) {
  fs.appendFileSync(file, JSON.stringify(rec) + "\n");
}

function selectQuestions(): TestQuestion[] {
  let qs = DATASET;
  const ids = arg("ids");
  const round = arg("round") as DatasetRound | undefined;
  if (flag("smoke")) qs = qs.filter((q) => SMOKE_IDS.includes(q.id));
  if (ids) {
    const set = new Set(ids.split(",").map((s) => s.trim()));
    qs = qs.filter((q) => set.has(q.id));
  }
  if (round) qs = qs.filter((q) => q.round === round);
  const limit = Number(arg("limit") || 0);
  if (limit > 0) qs = qs.slice(0, limit);
  return qs;
}

type Plan = { q: TestQuestion; variant: Variant; rep: number; key: string };

function buildPlan(qs: TestQuestion[]): Plan[] {
  const variantsArg = arg("variants") || "with";
  const repeat = Math.max(1, Number(arg("repeat") || 1));
  const plan: Plan[] = [];
  for (const q of qs) {
    const variants: Variant[] = [];
    if (!q.needsResume) variants.push("with-resume"); // resume never reaches the model for non-personal asks
    else {
      const wantWithout =
        variantsArg === "both" ||
        variantsArg === "without" ||
        (flag("smoke") && SMOKE_NORESUME.has(q.id));
      const wantWith = variantsArg !== "without";
      if (wantWith) variants.push("with-resume");
      if (wantWithout) variants.push("no-resume");
    }
    for (const variant of variants) {
      for (let rep = 1; rep <= repeat; rep++) {
        plan.push({ q, variant, rep, key: `${q.id}|${variant}|r${rep}` });
      }
    }
  }
  return plan;
}

async function loadApp() {
  const [routing, length, router, ai, live] = await Promise.all([
    import("../../src/lib/solve-routing"),
    import("../../src/lib/answer-length"),
    import("../../src/lib/model-router"),
    import("../../src/lib/ai"),
    import("../../src/lib/live-experience"),
  ]);
  return { routing, length, router, ai, live };
}
type App = Awaited<ReturnType<typeof loadApp>>;

function bandFor(app: App, q: TestQuestion, round: string, years: number | null, band: string | null): LengthBand {
  const t = app.length.classifyAnswerLength({
    round: round as never,
    question: q.question,
    experienceBand: band,
    experienceYears: years,
  });
  return {
    category: t.category,
    minWords: t.minWords,
    maxWords: t.maxWords,
    minSeconds: t.minSeconds,
    maxSeconds: t.maxSeconds,
    wpm: t.wpm,
  };
}

// ───────────────────────────── dry ─────────────────────────────
async function cmdDry(runDir: string) {
  const app = await loadApp();
  const cfg = app.router.normalizeStreamModelConfig(app.ai.getAiConfig());
  const rows = DATASET.map((q) => {
    const detected = app.routing.detectSolveInterviewRound(q.question);
    const route = app.router.pickRoutedStreamModel({ questionText: q.question, source: "voice" }, cfg);
    const band = bandFor(app, q, detected, 8, "senior");
    return {
      id: q.id,
      datasetRound: q.round,
      subject: q.subject,
      question: q.question,
      detectedRound: detected,
      acceptable: q.acceptableAppRounds,
      routingOk: q.acceptableAppRounds.includes(detected),
      taskCategory: route.taskCategory,
      model: route.model,
      groundedInResume: app.routing.shouldGroundAnswerInResume(q.question),
      needsResume: q.needsResume,
      band,
    };
  });
  fs.mkdirSync(runDir, { recursive: true });
  fs.writeFileSync(path.join(runDir, "routing.json"), JSON.stringify(rows, null, 2));

  const exp = app.live.resolveCandidateExperience({ resumeText: CANDIDATE_RESUME });
  console.log(`Fixture resume experience resolves to: ${JSON.stringify(exp)}`);
  console.log(`Dataset size: ${DATASET.length}`);
  for (const [r, n] of Object.entries(EXPECTED_COUNTS)) {
    const got = DATASET.filter((q) => q.round === r).length;
    console.log(`  ${r.padEnd(20)} ${got}/${n} ${got === n ? "ok" : "COUNT MISMATCH"}`);
  }
  console.log("\nRouting (free, deterministic) - detected app round vs acceptable:");
  for (const r of Object.keys(EXPECTED_COUNTS)) {
    const sub = rows.filter((x) => x.datasetRound === r);
    const bad = sub.filter((x) => !x.routingOk);
    console.log(`  ${r.padEnd(20)} ok ${sub.length - bad.length}/${sub.length}`);
  }
  const models = new Map<string, number>();
  for (const r of rows) models.set(`${r.model} (${r.taskCategory})`, (models.get(`${r.model} (${r.taskCategory})`) || 0) + 1);
  console.log("\nModel routing:");
  for (const [k, v] of [...models.entries()].sort()) console.log(`  ${String(v).padStart(3)}  ${k}`);
  console.log(`\nWrote ${path.relative(process.cwd(), path.join(runDir, "routing.json"))}`);
}

// ───────────────────────────── gen ─────────────────────────────
async function cmdGen(runDir: string) {
  if (!hasOpenAiKey()) throw new Error("OPENAI_API_KEY not set - cannot call the real pipeline");
  const app = await loadApp();
  const source = (arg("source") || "voice") as "voice" | "text";
  const wpm = app.length.resolveSpokenWpm();
  const cfg = app.router.normalizeStreamModelConfig(app.ai.getAiConfig());
  const file = path.join(runDir, "answers.jsonl");
  fs.mkdirSync(runDir, { recursive: true });

  const existing = readJsonl<AnswerRecord>(file);
  const done = new Set(existing.filter((r) => r.ok || !flag("retry-errors")).map((r) => r.key));
  const plan = buildPlan(selectQuestions()).filter((p) => !done.has(p.key));
  console.log(
    `gen: ${plan.length} to run (${existing.length} already recorded) | models: kimi=${cfg.kimiModel} luna=${cfg.lunaModel} terra=${cfg.terraModel} sol=${cfg.solModel} | source=${source} | wpm=${wpm}`,
  );

  const resumeExp = app.live.resolveCandidateExperience({ resumeText: CANDIDATE_RESUME });
  const concurrency = Math.max(1, Number(arg("concurrency") || 2));
  let next = 0;
  let completed = 0;

  async function runOne(p: Plan) {
    const q = p.q;
    const withResume = p.variant === "with-resume";
    const grounded = app.routing.shouldGroundAnswerInResume(q.question);
    const extraContext = withResume && grounded ? CANDIDATE_RESUME : undefined;
    const liveExperience = withResume
      ? resumeExp.source !== "unknown"
        ? resumeExp
        : ({ years: 8, band: "senior", source: "profile" } as const)
      : ({ years: null, band: null, source: "unknown" } as const);
    const detected = app.routing.detectSolveInterviewRound(q.question);
    const band = bandFor(app, q, detected, liveExperience.years, liveExperience.band);
    const options = {
      mode: "auto" as never,
      source,
      questionText: q.question,
      extraContext,
      outputLanguage: "English",
      codeLanguage: "Python",
      liveExperience,
      // resumeUserId intentionally unset: no DB hydration.
    };
    const route = app.router.pickRoutedStreamModel(options, cfg);
    const t0 = Date.now();
    let ttft: number | null = null;
    const base = {
      key: p.key,
      id: q.id,
      variant: p.variant,
      rep: p.rep,
      detectedRound: detected,
      resumeGiven: Boolean(extraContext),
      routingOk: q.acceptableAppRounds.includes(detected),
      band,
      wpm,
      source,
      ts: new Date().toISOString(),
    };
    try {
      let final: { answer: string; raw: string; model: string; cat?: string; i: number; o: number; c: number } | null = null;
      for await (const ev of app.ai.streamSolve(options)) {
        if (ev.type === "delta") {
          if (ttft === null && ev.result.solution.trim()) ttft = Date.now() - t0;
        } else {
          final = {
            answer: ev.result.solution,
            raw: ev.text,
            model: ev.model,
            cat: ev.taskCategory,
            i: ev.inputTokens,
            o: ev.outputTokens,
            c: ev.cachedInputTokens ?? 0,
          };
        }
      }
      if (!final) throw new Error("stream ended without a done event");
      const rec: AnswerRecord = {
        ...base,
        ok: true,
        answer: final.answer || final.raw,
        rawText: final.raw,
        model: final.model,
        taskCategory: final.cat ?? route.taskCategory,
        inputTokens: final.i,
        outputTokens: final.o,
        cachedInputTokens: final.c,
        ttftMs: ttft,
        totalMs: Date.now() - t0,
      };
      appendJsonl(file, rec);
    } catch (e) {
      const rec: AnswerRecord = {
        ...base,
        ok: false,
        answer: "",
        rawText: "",
        error: (e as Error).message,
        model: route.model,
        taskCategory: route.taskCategory,
        inputTokens: 0,
        outputTokens: 0,
        cachedInputTokens: 0,
        ttftMs: ttft,
        totalMs: Date.now() - t0,
      };
      appendJsonl(file, rec);
    }
    completed += 1;
    process.stdout.write(`\r  ${completed}/${plan.length} ${p.key}              `);
  }

  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (next < plan.length) {
        const p = plan[next++];
        await runOne(p);
      }
    }),
  );
  const all = readJsonl<AnswerRecord>(file);
  console.log(`\ngen done: ${all.filter((r) => r.ok).length} ok, ${all.filter((r) => !r.ok).length} errors -> ${path.relative(process.cwd(), file)}`);
}

// ───────────────────────────── judge ─────────────────────────────
function manualReviewFlags(det: DeterministicReport, judge: JudgeResult | null, routingOk: boolean): string[] {
  const out: string[] = [];
  if (!judge) return ["judge-failed"];
  if (judge.confidence === "low") out.push("judge-low-confidence");
  const crit = judge.critical.map((c) => c.type);
  if (crit.includes("invalid_code") && det.codeChecks.length && det.codeChecks.every((c) => c.status === "pass"))
    out.push("judge-says-invalid-code-but-checks-pass");
  if (det.codeChecks.some((c) => c.status === "fail") && !crit.includes("invalid_code") && judge.scores.correctness >= 4)
    out.push("code-check-failed-but-judge-high");
  if (crit.includes("fabricated_experience") && !det.unsupportedNumbers.length && !det.foreignEmployers.length)
    out.push("judge-fabrication-not-corroborated");
  if (!crit.includes("fabricated_experience") && (det.foreignEmployers.length || det.unsupportedNumbers.length))
    out.push("deterministic-fabrication-signal-judge-missed");
  if (det.lengthStatus !== "within" && det.lengthStatus !== "n/a" && judge.scores.roundSuitability >= 4)
    out.push("length-outside-target-but-judge-high");
  if (!routingOk && judge.scores.roundSuitability >= 4) out.push("misrouted-but-judge-high");
  return out;
}

async function cmdJudge(runDir: string) {
  if (!hasOpenAiKey()) throw new Error("OPENAI_API_KEY not set");
  const answers = readJsonl<AnswerRecord>(path.join(runDir, "answers.jsonl")).filter((r) => r.ok);
  const file = path.join(runDir, "judgments.jsonl");
  const existing = readJsonl<JudgmentRecord>(file);
  const done = new Set(existing.filter((j) => j.judge).map((j) => j.key));
  const latest = new Map<string, AnswerRecord>();
  for (const a of answers) latest.set(a.key, a);
  const selected = new Set(selectQuestions().map((q) => q.id));
  const todo = [...latest.values()].filter((a) => !done.has(a.key) && selected.has(a.id));
  const model = arg("judge-model") || DEFAULT_JUDGE_MODEL;
  console.log(`judge: ${todo.length} to evaluate | judge model=${model}`);
  const concurrency = Math.max(1, Number(arg("concurrency") || 3));
  let next = 0;
  let completed = 0;
  const byId = new Map(DATASET.map((q) => [q.id, q]));

  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (next < todo.length) {
        const a = todo[next++];
        const q = byId.get(a.id)!;
        // The judge must see exactly what the generator saw. Legacy records (no
        // resumeGiven) fall back to the old, less accurate rule.
        const resumeGiven = a.resumeGiven ?? (a.variant === "with-resume" && q.needsResume);
        const resume = resumeGiven ? CANDIDATE_RESUME : null;
        const det = await runDeterministicChecks({
          question: q,
          answer: a.answer,
          band: a.band,
          resumeText: resume,
          wpm: a.wpm,
        });
        let judge: JudgeResult | null = null;
        let judgeError: string | undefined;
        try {
          judge = await judgeAnswer({ question: q, answer: a.answer, deterministic: det, resume, appRound: a.detectedRound, model });
        } catch (e) {
          judgeError = (e as Error).message;
        }
        let score: number | null = null;
        let rawScore: number | null = null;
        let verdict: Verdict | null = null;
        let gated: string[] = [];
        if (judge) {
          rawScore = weightedScore(judge.scores);
          const g = applyGates(rawScore, judge.scores, judge.critical);
          score = g.score;
          verdict = g.verdict ?? verdictFor(g.score);
          gated = g.gated;
        }
        const rec: JudgmentRecord = {
          key: a.key,
          id: a.id,
          variant: a.variant,
          rep: a.rep,
          deterministic: det,
          judgeSawResume: Boolean(resume),
          judge,
          judgeError,
          score,
          rawScore,
          verdict,
          gated,
          manualReview: manualReviewFlags(det, judge, a.routingOk),
          ts: new Date().toISOString(),
        };
        appendJsonl(file, rec);
        completed += 1;
        process.stdout.write(`\r  ${completed}/${todo.length} ${a.key}              `);
      }
    }),
  );
  console.log("\njudge done.");
}

// ───────────────────────────── main ─────────────────────────────
async function main() {
  const cmd = process.argv[2];
  if (!cmd || !["dry", "gen", "judge", "report"].includes(cmd)) {
    console.log("usage: tsx tests/answer-quality/run.ts <dry|gen|judge|report> --run <name> [flags]");
    process.exit(1);
  }
  loadTestEnv({ wpm: arg("wpm") ? Number(arg("wpm")) : undefined });
  const run = arg("run") || `run-${new Date().toISOString().slice(0, 10)}`;
  const runDir = path.join(ROOT, "results", run);
  if (cmd === "dry") await cmdDry(runDir);
  else if (cmd === "gen") await cmdGen(runDir);
  else if (cmd === "judge") await cmdJudge(runDir);
  else {
    const out = writeReport(runDir, DATASET, { run });
    console.log(`report written: ${path.relative(process.cwd(), out)}`);
  }
}

main().catch((e) => {
  console.error("\nFATAL:", (e as Error).message);
  process.exit(1);
});

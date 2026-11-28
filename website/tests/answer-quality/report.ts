/** Builds report.md + summary.json from a run folder (answers.jsonl, judgments.jsonl, routing.json). */
import fs from "node:fs";
import path from "node:path";
import type { TestQuestion } from "./dataset";
import type { AnswerRecord, JudgmentRecord } from "./types";

function readJsonl<T>(file: string): T[] {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as T);
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const r1 = (n: number) => Math.round(n * 10) / 10;
function pct(xs: number[], p: number) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
}
const esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");

const TTFT_WARN_MS = 4000;
const TOTAL_WARN_MS = 25000;

type Row = {
  q: TestQuestion;
  a: AnswerRecord;
  j?: JudgmentRecord;
};

const ROOT_CAUSES = [
  "Incorrect or incomplete technical content",
  "Wrong interview-round behavior (routing)",
  "Excessive answer length",
  "Insufficient answer length",
  "Missing code / SQL example",
  "Missing real-world / personal grounding",
  "Hallucinated personal experience or metrics",
  "Incorrect SQL or code",
  "Robotic / bullet-heavy / non-spoken style",
  "Off-topic or wrong question answered",
  "Context leakage from previous questions",
  "Latency, API errors, or token-cost issues",
] as const;
type Cause = (typeof ROOT_CAUSES)[number];

function causesFor(r: Row): Cause[] {
  const out = new Set<Cause>();
  const { q, a, j } = r;
  if (!a.ok) out.add("Latency, API errors, or token-cost issues");
  if (a.ttftMs && a.ttftMs > TTFT_WARN_MS) out.add("Latency, API errors, or token-cost issues");
  if (a.totalMs > TOTAL_WARN_MS) out.add("Latency, API errors, or token-cost issues");
  if (!a.routingOk) out.add("Wrong interview-round behavior (routing)");
  if (!j) return [...out];
  const d = j.deterministic;
  if (d.flags.includes("too-long")) out.add("Excessive answer length");
  if (d.flags.includes("too-short")) out.add("Insufficient answer length");
  if (d.flags.includes("missing-required-code")) out.add("Missing code / SQL example");
  if (d.flags.includes("code-fail")) out.add("Incorrect SQL or code");
  if (d.flags.includes("bullet-heavy") || d.flags.includes("robotic-phrasing") || d.flags.includes("markdown-headers"))
    out.add("Robotic / bullet-heavy / non-spoken style");
  if (d.flags.includes("unsupported-numbers") || d.flags.includes("foreign-employer"))
    out.add("Hallucinated personal experience or metrics");
  const jd = j.judge;
  if (jd) {
    for (const c of jd.critical) {
      if (c.type === "factual_error") out.add("Incorrect or incomplete technical content");
      if (c.type === "fabricated_experience") out.add("Hallucinated personal experience or metrics");
      if (c.type === "invalid_code") out.add("Incorrect SQL or code");
      if (c.type === "off_topic" || c.type === "wrong_question_answered") out.add("Off-topic or wrong question answered");
      if (c.type === "context_leakage") out.add("Context leakage from previous questions");
    }
    if (jd.scores.correctness <= 2 || jd.scores.completeness <= 2) out.add("Incorrect or incomplete technical content");
    if (jd.scores.communication <= 2) out.add("Robotic / bullet-heavy / non-spoken style");
    if (jd.scores.evidence !== null && jd.scores.evidence <= 2) {
      out.add(q.code !== "none" || q.sql ? "Missing code / SQL example" : "Missing real-world / personal grounding");
    }
  }
  return [...out];
}

export function writeReport(runDir: string, dataset: TestQuestion[], meta: { run: string }): string {
  const answers = readJsonl<AnswerRecord>(path.join(runDir, "answers.jsonl"));
  const judgments = readJsonl<JudgmentRecord>(path.join(runDir, "judgments.jsonl"));
  const routing = fs.existsSync(path.join(runDir, "routing.json"))
    ? (JSON.parse(fs.readFileSync(path.join(runDir, "routing.json"), "utf8")) as Array<{
        id: string; datasetRound: string; detectedRound: string; routingOk: boolean; question: string; groundedInResume?: boolean;
      }>)
    : [];
  // For pre-fix runs the generator's resume state is reconstructed from the dry-run routing file.
  const legacyGrounded = new Map(routing.map((r) => [r.id, Boolean(r.groundedInResume)]));

  const byId = new Map(dataset.map((q) => [q.id, q]));
  const latestA = new Map<string, AnswerRecord>();
  for (const a of answers) {
    const prev = latestA.get(a.key);
    if (!prev || a.ok || !prev.ok) latestA.set(a.key, a);
  }
  const latestJ = new Map<string, JudgmentRecord>();
  for (const j of judgments) if (j.judge || !latestJ.has(j.key)) latestJ.set(j.key, j);

  const rows: Row[] = [];
  for (const a of latestA.values()) {
    const q = byId.get(a.id);
    if (q) rows.push({ q, a, j: latestJ.get(a.key) });
  }
  rows.sort((x, y) => x.a.key.localeCompare(y.a.key));
  // A judgment is only valid if the judge saw the same resume state the generator had.
  const contextMismatch = (r: Row) => {
    if (!r.j?.judge) return false;
    const genHad = r.a.resumeGiven ?? (r.a.variant === "with-resume" && Boolean(legacyGrounded.get(r.a.id)));
    const judgeSaw = r.j.judgeSawResume ?? (r.a.variant === "with-resume" && r.q.needsResume);
    return genHad !== judgeSaw;
  };
  const invalidJudgments = rows.filter(contextMismatch);
  const judged = rows.filter((r) => r.j?.judge && r.j.score !== null && !contextMismatch(r));
  const unjudged = rows.filter((r) => r.a.ok && !r.j?.judge);
  /** Rows used for group statistics and failure analysis (invalid judgments removed). */
  const statRows = rows.filter((r) => !contextMismatch(r));

  const L: string[] = [];
  const push = (s = "") => L.push(s);

  push(`# Answer Quality Report - run \`${meta.run}\``);
  push();
  push(`Generated ${new Date().toISOString()}. Generator = the app's real \`streamSolve()\` path (auth/credits/DB bypassed). Judge scores are an AI signal, not ground truth; items needing human review are listed below.`);
  push();

  // ── Summary
  const uniqueQ = new Set(rows.map((r) => r.q.id));
  const verdicts = { Excellent: 0, Pass: 0, "Needs improvement": 0, Fail: 0 } as Record<string, number>;
  for (const r of judged) verdicts[r.j!.verdict!] += 1;
  push("## 1. Summary");
  push();
  push(`- Questions in dataset: **${dataset.length}** (${Object.entries(
    dataset.reduce<Record<string, number>>((m, q) => ((m[q.round] = (m[q.round] || 0) + 1), m), {}),
  ).map(([k, v]) => `${k} ${v}`).join(", ")})`);
  push(`- Distinct questions tested: **${uniqueQ.size}** | answer runs: **${rows.length}** (${rows.filter((r) => !r.a.ok).length} generation errors) | judged: **${judged.length}**`);
  push(`- **Excluded from all statistics below:** ${invalidJudgments.length} judgments where the judge was not shown the same resume the generator received (harness error, fixed for new runs; re-judge to recover): ${invalidJudgments.map((r) => r.a.key.replace(/\|r1$/, "")).join(", ") || "none"}. ${unjudged.length} answers have no judgment at all (${unjudged.length ? "judge API unavailable, e.g. no credits" : "none"}).`);
  push(`- Verdicts: Excellent **${verdicts.Excellent}**, Pass **${verdicts.Pass}**, Needs improvement **${verdicts["Needs improvement"]}**, Fail **${verdicts.Fail}**`);
  push(`- Average score: **${r1(avg(judged.map((r) => r.j!.score!)))}** / 100 (before gates: ${r1(avg(judged.map((r) => r.j!.rawScore!)))})`);
  push(`- Gated (correctness<=2 or critical defect, capped to Fail band): **${judged.filter((r) => r.j!.gated.length).length}**`);
  push(`- Routing: **${rows.filter((r) => r.a.routingOk).length}/${rows.length}** answer runs routed to an acceptable app round`);
  push();

  const table = (title: string, groups: Map<string, Row[]>) => {
    push(`### ${title}`);
    push();
    push("| Group | Runs | Avg score | Excellent | Pass | Needs impr. | Fail | Routing ok |");
    push("|---|---|---|---|---|---|---|---|");
    for (const [k, rs] of [...groups.entries()].sort()) {
      const js = rs.filter((r) => r.j?.score != null);
      const c = (v: string) => js.filter((r) => r.j!.verdict === v).length;
      push(`| ${esc(k)} | ${rs.length} | ${js.length ? r1(avg(js.map((r) => r.j!.score!))) : "-"} | ${c("Excellent")} | ${c("Pass")} | ${c("Needs improvement")} | ${c("Fail")} | ${rs.filter((r) => r.a.routingOk).length}/${rs.length} |`);
    }
    push();
  };
  const group = (f: (r: Row) => string) => {
    const m = new Map<string, Row[]>();
    for (const r of statRows) {
      const k = f(r);
      m.set(k, [...(m.get(k) || []), r]);
    }
    return m;
  };
  table("By interview round", group((r) => r.q.round));
  table("By subject", group((r) => `${r.q.round} / ${r.q.subject}`));
  table("By question kind", group((r) => r.q.kind));
  table("By resume variant", group((r) => r.a.variant));

  // ── Model usage
  push("### Model usage, latency and tokens");
  push();
  push("| Model | Runs | Avg TTFT ms | p50 total ms | p95 total ms | Avg in tok | Avg out tok | Total in | Total out |");
  push("|---|---|---|---|---|---|---|---|---|");
  const byModel = new Map<string, AnswerRecord[]>();
  for (const r of rows) if (r.a.ok) byModel.set(r.a.model || "?", [...(byModel.get(r.a.model || "?") || []), r.a]);
  for (const [m, as] of byModel) {
    const ttfts = as.map((a) => a.ttftMs).filter((n): n is number => n !== null);
    push(`| ${m} | ${as.length} | ${Math.round(avg(ttfts))} | ${Math.round(pct(as.map((a) => a.totalMs), 50))} | ${Math.round(pct(as.map((a) => a.totalMs), 95))} | ${Math.round(avg(as.map((a) => a.inputTokens)))} | ${Math.round(avg(as.map((a) => a.outputTokens)))} | ${as.reduce((n, a) => n + a.inputTokens, 0)} | ${as.reduce((n, a) => n + a.outputTokens, 0)} |`);
  }
  push();
  const jm = judged[0]?.j?.judge;
  if (jm) {
    push(`Judge model \`${jm.model}\`: ${judged.reduce((n, r) => n + (r.j!.judge?.inputTokens || 0), 0)} input / ${judged.reduce((n, r) => n + (r.j!.judge?.outputTokens || 0), 0)} output tokens total. The product's credit formula (input+output tokens) gives **${rows.reduce((n, r) => n + r.a.inputTokens + r.a.outputTokens, 0)}** credits for the generated answers. No currency cost is computed (pricing for these models is not in the repo).`);
    push();
  }

  // ── Length / spoken time summary
  const lenRows = judged.filter((r) => r.j!.deterministic);
  push("### Spoken length (code excluded)");
  push();
  push(`- Avg spoken words **${Math.round(avg(lenRows.map((r) => r.j!.deterministic.spokenWords)))}** (~${Math.round(avg(lenRows.map((r) => r.j!.deterministic.spokenSeconds)))}s at ${rows[0]?.a.wpm ?? 140} wpm); code lines reported separately (avg ${r1(avg(lenRows.map((r) => r.j!.deterministic.codeLines)))}).`);
  push(`- Within the app's own target: ${lenRows.filter((r) => r.j!.deterministic.lengthStatus === "within").length}/${lenRows.length}; too long: ${lenRows.filter((r) => r.j!.deterministic.lengthStatus === "over").length}; too short: ${lenRows.filter((r) => r.j!.deterministic.lengthStatus === "under").length}`);
  push();

  // ── Routing table (dry)
  if (routing.length) {
    push("### Routing pre-check (all dataset questions, free)");
    push();
    push("| Dataset round | OK | Mismatched |");
    push("|---|---|---|");
    const rounds = [...new Set(routing.map((r) => r.datasetRound))];
    for (const rd of rounds) {
      const sub = routing.filter((r) => r.datasetRound === rd);
      push(`| ${rd} | ${sub.filter((r) => r.routingOk).length}/${sub.length} | ${sub.filter((r) => !r.routingOk).length} |`);
    }
    push();
    push("Mismatches (question -> routed round):");
    push();
    for (const r of routing.filter((x) => !x.routingOk)) push(`- \`${r.id}\` "${r.question}" -> \`${r.detectedRound}\``);
    push();
  }

  // ── Failure analysis
  push("## 2. Failure analysis (root causes)");
  push();
  const causeMap = new Map<Cause, Row[]>();
  for (const r of statRows) for (const c of causesFor(r)) causeMap.set(c, [...(causeMap.get(c) || []), r]);
  push("| Root cause | Runs | Example IDs |");
  push("|---|---|---|");
  for (const c of ROOT_CAUSES) {
    const rs = causeMap.get(c) || [];
    push(`| ${c} | ${rs.length} | ${rs.slice(0, 8).map((r) => r.a.key.replace(/\|r1$/, "")).join(", ") || "-"} |`);
  }
  push();
  const nonPass = judged.filter((r) => r.j!.verdict === "Fail" || r.j!.verdict === "Needs improvement");
  if (nonPass.length) {
    push("### Critical defects");
    push();
    for (const r of judged.filter((x) => x.j!.judge!.critical.length)) {
      for (const c of r.j!.judge!.critical) push(`- \`${r.a.key}\` **${c.type}**: ${c.detail}`);
    }
    push();
  }

  // ── Manual review
  const manual = judged.filter((r) => r.j!.manualReview.length);
  push("## 3. Flagged for manual review");
  push();
  push(manual.length ? "Judge / deterministic disagreement or low confidence:" : "None.");
  push();
  for (const r of manual) push(`- \`${r.a.key}\`: ${r.j!.manualReview.join(", ")}`);
  push();

  // ── Per-question
  push("## 4. Per-question results");
  push();
  for (const r of rows) {
    const { q, a, j } = r;
    push(`### ${a.key} - ${q.round} / ${q.subject}`);
    push();
    push(`**Question:** ${q.question}`);
    push();
    push(`kind=\`${q.kind}\` needsResume=${q.needsResume} code=${q.code} sql=${q.sql} | routed to \`${a.detectedRound}\` (${a.routingOk ? "ok" : "MISMATCH - accepts " + q.acceptableAppRounds.join("/")}) | model \`${a.model}\` task=\`${a.taskCategory}\``);
    push();
    push(q.keyPoints ? `**Reference (key points drafted by test author, not supplied):**\n${q.keyPoints.map((k) => `- ${k}`).join("\n")}` : "**Reference:** none supplied - judged against the generic rubric for this kind.");
    push();
    if (!a.ok) {
      push(`**GENERATION ERROR:** ${a.error}`);
      push();
      continue;
    }
    push("**Generated answer:**");
    push();
    push(a.answer.split("\n").map((l) => `> ${l}`).join("\n"));
    push();
    push(`TTFT ${a.ttftMs ?? "?"} ms | total ${a.totalMs} ms | tokens in ${a.inputTokens} (cached ${a.cachedInputTokens}) / out ${a.outputTokens}`);
    if (j) {
      const d = j.deterministic;
      push();
      push(`Length: ${d.spokenWords} spoken words (~${d.spokenSeconds}s), target ${a.band ? `${a.band.minWords}-${a.band.maxWords}w (${a.band.minSeconds}-${a.band.maxSeconds}s, ${a.band.category})` : "n/a"} -> **${d.lengthStatus}**; code ${d.codeLines} lines/${d.codeBlocks} block(s); bullets ${d.bulletLines}; flags: ${d.flags.join(", ") || "none"}`);
      if (d.codeChecks.length) push(`Code checks: ${d.codeChecks.map((c) => `${c.lang} ${c.status} (${c.detail})`).join("; ")}`);
      if (j.judge) {
        const s = j.judge.scores;
        push();
        push(`**Scores** - correctness ${s.correctness}, relevance ${s.relevance}, completeness ${s.completeness}, communication ${s.communication}, round-suitability ${s.roundSuitability}, evidence ${s.evidence ?? "n/a"} -> **${j.score}** (raw ${j.rawScore}) = **${j.verdict}**${j.gated.length ? ` [gated: ${j.gated.join(", ")}]` : ""} | judge confidence ${j.judge.confidence}`);
        if (j.judge.critical.length) push(`\n**Critical defects:** ${j.judge.critical.map((c) => `${c.type}: ${c.detail}`).join(" | ")}`);
        if (j.judge.defects.length) push(`\n**Defects:**\n${j.judge.defects.map((x) => `- ${x}`).join("\n")}`);
        if (j.judge.improvement) push(`\n**Expected improvement:** ${j.judge.improvement}`);
        if (j.judge.correctedExample) push(`\n**Corrected example:**\n${j.judge.correctedExample.split("\n").map((l) => `> ${l}`).join("\n")}`);
        if (j.manualReview.length) push(`\n**Manual review:** ${j.manualReview.join(", ")}`);
      } else if (j.judgeError) push(`\nJudge error: ${j.judgeError}`);
    }
    push();
  }

  const out = path.join(runDir, "report.md");
  fs.writeFileSync(out, L.join("\n"));
  fs.writeFileSync(
    path.join(runDir, "summary.json"),
    JSON.stringify(
      {
        run: meta.run,
        tested: uniqueQ.size,
        runs: rows.length,
        judged: judged.length,
        verdicts,
        avgScore: r1(avg(judged.map((r) => r.j!.score!))),
        perQuestion: judged.map((r) => ({ key: r.a.key, score: r.j!.score, verdict: r.j!.verdict, routingOk: r.a.routingOk })),
      },
      null,
      2,
    ),
  );
  return out;
}

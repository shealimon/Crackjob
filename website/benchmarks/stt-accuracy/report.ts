/**
 * Rolls evaluated case records into markdown + JSON summary reports.
 * Only reports metrics from cases that actually ran.
 */
import fs from "node:fs";
import path from "node:path";
import { LENGTH_BUCKET_LABEL, type LengthBucket } from "./dataset";
import { PATHS, PATH_LABEL, type Evaluated, type PathName } from "./evaluate";
import { aggregate, criticalByKind, type Aggregate, type TranscriptScore } from "./metrics";
import { ACCENT_GROUP_LABEL, type AccentGroup } from "./voices";
import { CONDITION_LABEL, type ConditionId } from "./conditions";
import { ensureDir } from "./config";

export type ReportInputs = {
  runName: string;
  evaluated: Evaluated[];
  architectureNotes: string[];
  changesImplemented: string[];
  provider: {
    batchModel: string;
    liveModel: string;
    formats: string;
    limitations: string[];
  };
  issuesIdentified: string[];
  remainingLimitations: string[];
  recommendations: string[];
};

function pct(n: number, digits = 1): string {
  return `${(n * 100).toFixed(digits)}%`;
}

function fmtMs(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "n/a";
  return `${Math.round(value)} ms`;
}

function mean(values: number[]): number | null {
  if (!values.length) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = out.get(k) ?? [];
    list.push(item);
    out.set(k, list);
  }
  return out;
}

function scoresFor(evaluated: Evaluated[], path: PathName): TranscriptScore[] {
  return evaluated.map((row) => row.scores[path]).filter((score): score is TranscriptScore => Boolean(score));
}

function aggLine(label: string, agg: Aggregate): string {
  const crit =
    agg.criticalAccuracy == null ? "n/a" : `${pct(agg.criticalAccuracy)} (${agg.criticalRecognised}/${agg.criticalTotal})`;
  return `| ${label} | ${agg.cases} | ${agg.passed} | ${pct(agg.wer)} | ${pct(agg.cer)} | ${crit} | ${pct(agg.completeness)} |`;
}

function tableForGroups(
  evaluated: Evaluated[],
  path: PathName,
  keyFn: (row: Evaluated) => string,
  labelFn: (key: string) => string = (key) => key,
): string[] {
  const groups = groupBy(evaluated, keyFn);
  const lines = [
    "| Group | Cases | Pass | WER | CER | Critical | Complete |",
    "|---|---:|---:|---:|---:|---:|---:|",
  ];
  for (const key of [...groups.keys()].sort()) {
    const scores = scoresFor(groups.get(key)!, path);
    if (!scores.length) continue;
    lines.push(aggLine(labelFn(key), aggregate(scores)));
  }
  return lines;
}

function failures(evaluated: Evaluated[], path: PathName, limit = 40): string[] {
  const rows = evaluated
    .filter((row) => row.scores[path] && !row.scores[path]!.pass)
    .map((row) => {
      const score = row.scores[path]!;
      const hyp = row.outputs[path] ?? "";
      return {
        id: row.id,
        wer: score.wer,
        errors: score.errors.slice(0, 8).join(", "),
        criticalMiss: score.critical.filter((item) => !item.recognised).map((item) => item.text),
        hyp: hyp.slice(0, 160),
        ref: row.record.case.reference.slice(0, 160),
      };
    })
    .sort((a, b) => b.wer - a.wer)
    .slice(0, limit);
  if (!rows.length) return ["_No failed cases for this path._"];
  const lines = ["| Case | WER | Missed critical | Errors | Hypothesis (trim) |", "|---|---:|---|---|---|"];
  for (const row of rows) {
    lines.push(
      `| \`${row.id}\` | ${pct(row.wer)} | ${row.criticalMiss.join("; ") || "—"} | ${row.errors || "—"} | ${row.hyp.replace(/\|/g, "\\|")} |`,
    );
  }
  return lines;
}

function timingSection(evaluated: Evaluated[]): string[] {
  const first = mean(evaluated.map((row) => row.timing.firstTextMs).filter((v): v is number => v != null));
  const draft = mean(evaluated.map((row) => row.timing.draftSettledMs).filter((v): v is number => v != null));
  const batch = mean(evaluated.map((row) => row.timing.batchLatencyMs).filter((v): v is number => v != null));
  const liveFinal = mean(evaluated.map((row) => row.timing.liveFinalMs).filter((v): v is number => v != null));
  const auto = mean(evaluated.map((row) => row.timing.autoAnswerMs).filter((v): v is number => v != null));
  return [
    "| Metric | Mean |",
    "|---|---:|",
    `| First text after speech start | ${fmtMs(first)} |`,
    `| Draft settled after speech end | ${fmtMs(draft)} |`,
    `| Live final after speech end | ${fmtMs(liveFinal)} |`,
    `| Batch take latency | ${fmtMs(batch)} |`,
    `| Auto Answer after speech end | ${fmtMs(auto)} |`,
  ];
}

export function buildReport(input: ReportInputs): { markdown: string; json: unknown } {
  const primary: PathName = "answer";
  const evaluated = input.evaluated;
  const primaryScores = scoresFor(evaluated, primary);
  const primaryAgg = aggregate(primaryScores);
  const byKind = criticalByKind(primaryScores);

  const pathTables: string[] = [];
  for (const path of PATHS) {
    const scores = scoresFor(evaluated, path);
    if (!scores.length) continue;
    pathTables.push(`### ${PATH_LABEL[path]} (\`${path}\`)`, "", aggLine("All", aggregate(scores)), "");
  }

  const md = [
    `# Speech-to-Text Accuracy Report — \`${input.runName}\``,
    "",
    `Generated: ${new Date().toISOString()}`,
    `Cases evaluated: **${evaluated.length}** (only executed cases are included)`,
    "",
    "## 1. Existing transcription architecture",
    "",
    ...input.architectureNotes.map((line) => `- ${line}`),
    "",
    "## 2. Issues identified",
    "",
    ...(input.issuesIdentified.length ? input.issuesIdentified.map((line) => `- ${line}`) : ["- None recorded for this run."]),
    "",
    "## 3. Changes implemented",
    "",
    ...(input.changesImplemented.length
      ? input.changesImplemented.map((line) => `- ${line}`)
      : ["- No product changes in this report window."]),
    "",
    "## 4. Speech-to-text provider / model",
    "",
    `- Batch: Deepgram \`${input.provider.batchModel}\` via \`POST /v1/listen\``,
    `- Live: Deepgram \`${input.provider.liveModel}\` via \`wss://…/v1/listen\``,
    `- Audio formats: ${input.provider.formats}`,
    "",
    "### Limitations",
    "",
    ...input.provider.limitations.map((line) => `- ${line}`),
    "",
    "## 5. Overall accuracy (primary path: answer / draft end-to-end)",
    "",
    "| Cases | Pass | WER | CER | Critical token accuracy | Completeness |",
    "|---:|---:|---:|---:|---:|---:|",
    `| ${primaryAgg.cases} | ${primaryAgg.passed} | ${pct(primaryAgg.wer)} | ${pct(primaryAgg.cer)} | ${
      primaryAgg.criticalAccuracy == null
        ? "n/a"
        : `${pct(primaryAgg.criticalAccuracy)} (${primaryAgg.criticalRecognised}/${primaryAgg.criticalTotal})`
    } | ${pct(primaryAgg.completeness)} |`,
    "",
    "### Critical tokens by kind",
    "",
    "| Kind | Recognised | Written form |",
    "|---|---:|---:|",
    ...Object.entries(byKind).map(
      ([kind, slot]) =>
        `| ${kind} | ${pct(slot.recognised / Math.max(1, slot.total))} (${slot.recognised}/${slot.total}) | ${pct(
          slot.written / Math.max(1, slot.total),
        )} (${slot.written}/${slot.total}) |`,
    ),
    "",
    "## 6. Per-path accuracy",
    "",
    "| Path | Cases | Pass | WER | CER | Critical | Complete |",
    "|---|---:|---:|---:|---:|---:|---:|",
    ...PATHS.map((path) => {
      const scores = scoresFor(evaluated, path);
      if (!scores.length) return null;
      return aggLine(PATH_LABEL[path], aggregate(scores));
    }).filter((line): line is string => Boolean(line)),
    "",
    "## 7. Accent-wise accuracy",
    "",
    ...tableForGroups(
      evaluated,
      primary,
      (row) => row.record.case.accentGroup,
      (key) => ACCENT_GROUP_LABEL[key as AccentGroup] ?? key,
    ),
    "",
    "## 8. Human vs AI voice accuracy",
    "",
    ...tableForGroups(evaluated, primary, (row) => row.record.case.speakerType),
    "",
    "## 9. Short vs long question accuracy",
    "",
    ...tableForGroups(
      evaluated,
      primary,
      (row) => row.record.case.bucket,
      (key) => LENGTH_BUCKET_LABEL[key as LengthBucket] ?? key,
    ),
    "",
    "## 10. Technical category accuracy",
    "",
    ...tableForGroups(evaluated, primary, (row) => row.record.case.category),
    "",
    "## 11. Numbers and special characters",
    "",
    ...tableForGroups(evaluated, primary, (row) => {
      const item = row.record.case;
      if (item.hasNumbers && item.hasSpecialCharacters) return "numbers+symbols";
      if (item.hasNumbers) return "numbers";
      if (item.hasSpecialCharacters) return "symbols";
      return "neither";
    }),
    "",
    "## 12. Environment / audio conditions",
    "",
    ...tableForGroups(
      evaluated,
      primary,
      (row) => row.record.case.condition,
      (key) => CONDITION_LABEL[key as ConditionId] ?? key,
    ),
    "",
    "## 13. Performance and latency",
    "",
    ...timingSection(evaluated),
    "",
    "## 14. Failed test cases (primary path)",
    "",
    ...failures(evaluated, primary),
    "",
    "## 15. Remaining limitations",
    "",
    ...input.remainingLimitations.map((line) => `- ${line}`),
    "",
    "## 16. Recommendations",
    "",
    ...input.recommendations.map((line) => `- ${line}`),
    "",
    "---",
    "",
    "_Engineering targets (not guarantees): overall WER ≤ 5%, clear-speech WER ≤ 3%, critical token accuracy ≥ 99%, number accuracy ≥ 99%, question completeness 100%._",
    "",
  ].join("\n");

  const json = {
    runName: input.runName,
    generatedAt: new Date().toISOString(),
    cases: evaluated.length,
    primaryPath: primary,
    aggregate: primaryAgg,
    criticalByKind: byKind,
    paths: Object.fromEntries(
      PATHS.map((path) => {
        const scores = scoresFor(evaluated, path);
        return [path, scores.length ? aggregate(scores) : null];
      }),
    ),
    timing: {
      firstTextMs: mean(evaluated.map((row) => row.timing.firstTextMs).filter((v): v is number => v != null)),
      draftSettledMs: mean(evaluated.map((row) => row.timing.draftSettledMs).filter((v): v is number => v != null)),
      batchLatencyMs: mean(evaluated.map((row) => row.timing.batchLatencyMs).filter((v): v is number => v != null)),
      liveFinalMs: mean(evaluated.map((row) => row.timing.liveFinalMs).filter((v): v is number => v != null)),
    },
    provider: input.provider,
    issuesIdentified: input.issuesIdentified,
    changesImplemented: input.changesImplemented,
    remainingLimitations: input.remainingLimitations,
    recommendations: input.recommendations,
  };

  return { markdown: md, json };
}

export function writeReport(dir: string, input: ReportInputs) {
  ensureDir(dir);
  const built = buildReport(input);
  fs.writeFileSync(path.join(dir, "report.md"), built.markdown, "utf8");
  fs.writeFileSync(path.join(dir, "report.json"), JSON.stringify(built.json, null, 2), "utf8");
  return built;
}

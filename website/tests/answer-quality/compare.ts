// Side-by-side before/after comparison. Usage: tsx compare.ts [before] [after]
import { readFileSync } from "node:fs";
import { join } from "node:path";

type S = { perQuestion: { key: string; score: number; verdict: string }[] };
const dir = join(__dirname, "results");
const [b, a] = [process.argv[2] ?? "baseline", process.argv[3] ?? "after"];
const load = (r: string) =>
  new Map((JSON.parse(readFileSync(join(dir, r, "summary.json"), "utf8")) as S).perQuestion.map((p) => [p.key, p]));
const before = load(b);
const after = load(a);

let n = 0, sb = 0, sa = 0, better = 0, worse = 0;
const rows: string[] = [];
for (const [k, av] of after) {
  const bv = before.get(k);
  if (!bv) continue;
  n++; sb += bv.score; sa += av.score;
  const d = av.score - bv.score;
  if (d > 0) better++; else if (d < 0) worse++;
  rows.push(`| ${k} | ${bv.score} (${bv.verdict}) | ${av.score} (${av.verdict}) | ${d >= 0 ? "+" : ""}${d} |`);
}
const out = [
  `# ${b} vs ${a}`,
  `Compared: ${n} | avg ${(sb / n).toFixed(1)} -> ${(sa / n).toFixed(1)} | improved ${better}, worse ${worse}, same ${n - better - worse}`,
  "",
  "| Key | Before | After | Δ |",
  "|---|---|---|---|",
  ...rows,
].join("\n");
console.log(out);

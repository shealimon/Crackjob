/**
 * Personal prompt preview — local only, no API.
 * Mirrors stream route fields (question, code/output language, experience).
 *
 * Run:
 *   npx tsx src/lib/prompt-preview.ts "Two sum"
 *   npx tsx src/lib/prompt-preview.ts "Tell me about yourself" --voice --code Java --output Hindi --years 8
 *
 * Env fallbacks (optional): CRACK_PREVIEW_CODE_LANGUAGE, CRACK_PREVIEW_OUTPUT_LANGUAGE,
 * CRACK_PREVIEW_YEARS
 */
import { assembleSolveUserText } from "@/lib/ai";
import { selectSolveSystemPrompt } from "@/lib/prompts";
import { experienceBandForYears } from "@/lib/live-experience";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

function readResumePreview(): string {
  const fromEnv = process.env.RESUME_PREVIEW?.trim();
  if (fromEnv && existsSync(fromEnv)) {
    return readFileSync(fromEnv, "utf8");
  }
  const local = path.join(process.cwd(), ".debug", "resume-preview.txt");
  if (existsSync(local)) {
    return readFileSync(local, "utf8");
  }
  return "";
}

function flagValue(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(name);
  if (i === -1 || i >= argv.length - 1) return undefined;
  return argv[i + 1]?.trim() || undefined;
}

const argv = process.argv.slice(2);
const FLAGS = new Set(["--voice", "--shot"]);
const voice = argv.includes("--voice");
const withShot = argv.includes("--shot");
const codeLanguage =
  flagValue(argv, "--code")?.trim() ||
  process.env.CRACK_PREVIEW_CODE_LANGUAGE?.trim() ||
  "Python";
const outputLanguage =
  flagValue(argv, "--output")?.trim() ||
  flagValue(argv, "--lang")?.trim() ||
  process.env.CRACK_PREVIEW_OUTPUT_LANGUAGE?.trim() ||
  "English";
const yearsRaw =
  flagValue(argv, "--years")?.trim() || process.env.CRACK_PREVIEW_YEARS?.trim() || "5";
const years = Math.max(0, Math.min(60, Math.floor(Number(yearsRaw) || 5)));
const band = experienceBandForYears(years);

const questionParts = argv.filter(
  (a, i) =>
    !FLAGS.has(a) &&
    a !== "--code" &&
    a !== "--output" &&
    a !== "--lang" &&
    a !== "--years" &&
    argv[i - 1] !== "--code" &&
    argv[i - 1] !== "--output" &&
    argv[i - 1] !== "--lang" &&
    argv[i - 1] !== "--years",
);
const question = questionParts.join(" ").trim() || "Tell me about yourself";
const resume = readResumePreview();
const source = voice ? "voice" : "text";
const imageBase64 = withShot ? "preview-screenshot-placeholder" : undefined;

const opts = {
  mode: "auto" as const,
  source: source as "voice" | "text",
  questionText: question,
  codeLanguage,
  outputLanguage,
  imageBase64,
  liveExperience: { years, band, source: "profile" as const },
  extraContext: resume || undefined,
};

const system = selectSolveSystemPrompt({
  interactiveHandsOn: false,
  voiceOnlyFast: voice,
  liveExperienceYears: years,
  questionText: question,
  imageBase64,
  extraContext: opts.extraContext,
  codeLanguage,
  outputLanguage,
});

const user = assembleSolveUserText(opts);

console.log("\n=== PREVIEW (local only — nothing sent to OpenAI) ===");
console.log(`question: ${question}`);
console.log(
  `source: ${source} | code: ${codeLanguage} | output: ${outputLanguage} | ~${years}y (${band})${withShot ? " | +screenshot" : ""}`,
);
console.log(
  `${resume ? `resume: ${resume.length} chars` : "no resume (add .debug/resume-preview.txt)"}`,
);
console.log(`system: ${system.length} chars | user: ${user.length} chars\n`);
console.log("----- SYSTEM -----\n");
console.log(system);
console.log("\n----- USER -----\n");
console.log(user);
console.log("");

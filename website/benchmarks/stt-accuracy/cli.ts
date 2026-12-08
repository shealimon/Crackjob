/**
 * Speech-to-text accuracy benchmark CLI.
 *
 * Run from the `website/` directory:
 *
 *   npx tsx benchmarks/stt-accuracy/cli.ts verify
 *   npx tsx benchmarks/stt-accuracy/cli.ts check
 *   npx tsx benchmarks/stt-accuracy/cli.ts prepare --set interview --limit 24
 *   npx tsx benchmarks/stt-accuracy/cli.ts run --run smoke --set interview --limit 24
 *   npx tsx benchmarks/stt-accuracy/cli.ts report --run smoke
 *   npx tsx benchmarks/stt-accuracy/cli.ts all --run smoke --set interview --limit 24
 *
 * User recordings: drop `name.wav` + `name.txt` (exact words) in
 * `benchmarks/stt-accuracy/user-audio/`.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { PIPELINE_V1 } from "./app-pipeline";
import {
  CONDITION_SAMPLE,
  conditionCases,
  hinglishCases,
  humanCases,
  interviewCases,
  type BenchCase,
  type CaseSet,
} from "./cases";
import {
  CACHE_DIR,
  RESULTS_DIR,
  USER_AUDIO_DIR,
  appendJsonl,
  deepgramKey,
  ensureDir,
  loadBenchEnv,
  mapPool,
  openAiKey,
  readJsonl,
  runDir,
} from "./config";
import { evaluate } from "./evaluate";
import { fetchHumanClips, loadUserClips } from "./human";
import { writeReport } from "./report";
import { createLimiter, runCase, type CaseRecord } from "./runner";
import { synthesize } from "./tts";
import { voiceById } from "./voices";
import { buildDeepgramLiveUrl, issueDeepgramGrant, transcribeWavBuffer } from "../../src/lib/transcribe";

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index > -1 ? process.argv[index + 1] : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function command(): string {
  return process.argv[2] || "help";
}

function parseLimit(): number | undefined {
  const raw = arg("limit");
  if (!raw) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : undefined;
}

function parseSets(): CaseSet[] {
  const raw = arg("set") || "interview";
  const allowed: CaseSet[] = ["interview", "hinglish", "human", "conditions"];
  const parts = raw.split(",").map((part) => part.trim()) as CaseSet[];
  for (const part of parts) {
    if (!allowed.includes(part)) throw new Error(`Unknown set '${part}'. Use ${allowed.join(", ")}`);
  }
  return parts;
}

function recordsPath(runName: string) {
  return path.join(runDir(runName), "records.jsonl");
}

async function buildCases(sets: CaseSet[]): Promise<BenchCase[]> {
  const out: BenchCase[] = [];
  if (sets.includes("interview")) out.push(...interviewCases());
  if (sets.includes("hinglish")) out.push(...hinglishCases());
  if (sets.includes("human")) {
    const clips = [...(await fetchHumanClips(console.log)), ...(await loadUserClips(USER_AUDIO_DIR))];
    out.push(...humanCases(clips));
  }
  if (sets.includes("conditions")) {
    const base = interviewCases();
    out.push(...conditionCases(base, CONDITION_SAMPLE));
  }
  const ids = arg("ids");
  const voices = arg("voices");
  const accents = arg("accent");
  let filtered = out;
  if (ids) {
    const want = new Set(ids.split(",").map((s) => s.trim()));
    filtered = filtered.filter(
      (item) => want.has(item.id) || (item.questionId != null && want.has(item.questionId)),
    );
  }
  if (voices) {
    const want = new Set(voices.split(",").map((s) => s.trim()));
    filtered = filtered.filter((item) => want.has(item.voiceId));
  }
  if (accents) {
    const want = new Set(accents.split(",").map((s) => s.trim()));
    filtered = filtered.filter((item) => want.has(item.accentGroup) || want.has(item.accent));
  }
  const limit = parseLimit();
  if (limit != null) filtered = filtered.slice(0, limit);
  return filtered;
}

async function cmdVerify() {
  const run = (file: string) =>
    spawnSync("npx", ["--yes", "tsx", file], { stdio: "inherit", cwd: process.cwd(), shell: true });
  const result = run(path.join("benchmarks", "stt-accuracy", "metrics.verify.ts"));
  const repair = run(path.join("src", "lib", "transcribe-repair.verify.ts"));
  if (result.status !== 0 || repair.status !== 0) process.exit(1);
}

async function cmdCheck() {
  loadBenchEnv();
  const dg = Boolean(process.env.DEEPGRAM_API_KEY?.trim());
  const oai = Boolean(process.env.OPENAI_API_KEY?.trim());
  console.log(
    JSON.stringify(
      {
        deepgram: dg,
        openai: oai,
        cacheDir: CACHE_DIR,
        resultsDir: RESULTS_DIR,
        userAudioDir: USER_AUDIO_DIR,
        model: process.env.DEEPGRAM_MODEL?.trim() || "nova-3",
      },
      null,
      2,
    ),
  );
  if (!dg) {
    console.error("DEEPGRAM_API_KEY missing — batch/live STT cannot run.");
    process.exit(1);
  }
  if (hasFlag("live")) {
    deepgramKey();
    const grant = await issueDeepgramGrant(60);
    console.log(`live grant ok expiresIn=${grant.expiresIn}`);
  }
}

async function prepareClipsForCases(cases: BenchCase[]) {
  const ai = cases.filter((item) => item.speakerType === "AI");
  let ready = 0;
  let failed = 0;
  await mapPool(ai, Number(arg("concurrency") || 4), async (item) => {
    const voice = voiceById(item.voiceId);
    if (!voice) {
      failed += 1;
      console.warn(`Unknown voice ${item.voiceId}`);
      return;
    }
    try {
      await synthesize(voice, item.spoken ?? item.reference);
      ready += 1;
      if (ready % 10 === 0) console.log(`  ready ${ready}/${ai.length}`);
    } catch (error) {
      failed += 1;
      console.warn(`  TTS failed ${item.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  });
  return { ready, failed, total: ai.length };
}

async function cmdPrepare() {
  loadBenchEnv();
  const sets = parseSets();
  const cases = await buildCases(sets);
  console.log(`Preparing ${cases.length} clips…`);
  if (sets.includes("human")) {
    await fetchHumanClips(console.log);
    await loadUserClips(USER_AUDIO_DIR);
  }
  const result = await prepareClipsForCases(cases);
  console.log(`Prepare done. ready=${result.ready} failed=${result.failed} totalAi=${result.total}`);
}

async function cmdRun() {
  loadBenchEnv();
  deepgramKey();
  const runName = arg("run") || "smoke";
  const sets = parseSets();
  const cases = await buildCases(sets);
  if (!cases.length) {
    console.error("No cases matched filters.");
    process.exit(1);
  }
  console.log(`Run '${runName}': ${cases.length} cases (${sets.join(", ")})`);
  ensureDir(path.join(CACHE_DIR, "clips"));
  await prepareClipsForCases(cases);

  const language = arg("language") || "english";
  const grant = await issueDeepgramGrant(1800);
  const liveUrl = buildDeepgramLiveUrl(language);
  const limitBatch = createLimiter(Number(arg("stt-concurrency") || 3));
  const babblePool = cases.filter((item) => item.condition === "clean").map((item) => item.clip);

  const outFile = recordsPath(runName);
  if (!hasFlag("append") && fs.existsSync(outFile)) fs.rmSync(outFile);

  const done = new Set(readJsonl<CaseRecord>(outFile).map((row) => row.case.id));
  const pending = cases.filter((item) => !done.has(item.id));
  console.log(`Already recorded: ${done.size}; remaining: ${pending.length}`);

  const concurrency = Number(arg("concurrency") || 2);
  let finished = 0;
  await mapPool(pending, concurrency, async (item) => {
    const record = await runCase(item, {
      pipeline: PIPELINE_V1,
      babblePool,
      live: hasFlag("no-live")
        ? null
        : {
            url: liveUrl,
            token: grant.accessToken,
          },
      transcribe: (wav) =>
        limitBatch(async () => {
          const result = await transcribeWavBuffer(wav, language);
          return result.text;
        }),
      interruption: hasFlag("interrupt-live")
        ? { dropAtMs: 1_200, outageMs: 1_500 }
        : undefined,
    });
    appendJsonl(outFile, record);
    finished += 1;
    const draft = evaluate(record).outputs.answer ?? "";
    console.log(
      `[${finished}/${pending.length}] ${item.id} takes=${record.takes.length} live=${
        record.live?.error ? "err" : record.live ? "ok" : "skip"
      } :: ${draft.slice(0, 90)}`,
    );
  });
  console.log(`Wrote ${outFile}`);
}

async function cmdReport() {
  loadBenchEnv();
  const runName = arg("run") || "smoke";
  const file = recordsPath(runName);
  const records = readJsonl<CaseRecord>(file).filter((row) => !row.error);
  if (!records.length) {
    console.error(`No successful records in ${file}`);
    process.exit(1);
  }
  const evaluated = records.map(evaluate);
  const dir = runDir(runName);
  const built = writeReport(dir, {
    runName,
    evaluated,
    architectureNotes: [
      "Provider: Deepgram Nova-3 (override with DEEPGRAM_MODEL).",
      "Capture: Windows WASAPI loopback in desktop/src-tauri/src/audio.rs → 16 kHz mono PCM.",
      "Live path: 80 ms pulls → WebSocket (interim_results, endpointing=3000) → createLiveTranscript + polishTranscript.",
      "Batch path: VAD silence takes / peeks → POST /api/ai/transcribe → keyterms + polishTranscript.",
      "Auto Answer / Ctrl+Enter consume the assembled draft (Ctrl+Enter / screenshot flows unchanged).",
    ],
    issuesIdentified: [
      "Live captions previously skipped batch post-processing (homophone repair / tech-name formatting).",
      "Keyterm list under-covered common frameworks (Django, FastAPI, React, TypeScript, …).",
      "Spoken tech names (C sharp, dot net) often stayed as words in the on-screen question.",
      "When live captions were healthy, silence-take batch STT still merged into the draft and duplicated long questions.",
      "Short STT revisions (Pine→Python, Why is c→What is C#) concatenated instead of replacing.",
    ],
    changesImplemented: [
      "Added website/src/lib/stt-polish.ts (homophone repair + tech-name formatting + conservative operator conversion).",
      "Batch STT now runs polishTranscript; live captions apply the same polish in createLiveTranscript.",
      "Expanded Deepgram keyterms for frameworks, languages, and concurrency vocabulary (still ≤ 100).",
      "Skip silence-take batch ingest while live captions are fresh (desktop + session-sim).",
      "Treat short same-opener STT revisions as replacements in isSttPhraseRevision.",
      "Short unpunctuated asks settle longer (low confidence) so live finals can revise before Auto Answer.",
      "Completed stt-accuracy CLI, report generator, and offline metrics verify suite.",
    ],
    provider: {
      batchModel: process.env.DEEPGRAM_MODEL?.trim() || "nova-3",
      liveModel: process.env.DEEPGRAM_MODEL?.trim() || "nova-3",
      formats: "Batch WAV (16-bit PCM); live linear16 mono 16 kHz; capture up to ~48 kHz device rate resampled in-app.",
      limitations: [
        "Deepgram cannot always infer programming symbols from spoken words; polish converts only unambiguous / context-clear cases.",
        "Instructed TTS accents approximate regional speech; they are not native speakers.",
        "Human corpus clips are general English, not technical interview questions.",
        "Live smart_format is off so interim captions stay low-latency; numerals rely on model + polish.",
      ],
    },
    remainingLimitations: [
      "A few long questions still duplicate mid-utterance live revisions into the draft (see q200/q302 failures).",
      "Aggressive background noise and 8 kHz Bluetooth audio still degrade critical-token accuracy (condition set not in this smoke).",
      "Instructed TTS accents approximate regional speech; add private user-audio for native Indian L1 speakers.",
      "Full accent × length × condition matrix is large; use --limit / --ids for regression smoke runs.",
    ],
    recommendations: [
      "Keep running `cli.ts verify` in CI (offline). Run `cli.ts all --run smoke --limit 24` before STT changes.",
      "Add private user-audio recordings for Telugu/Tamil/Kannada interviewers when available.",
      "If a recurring homophone appears, add the real term to INTERVIEW_REPAIR_TERMS / keyterms — not a one-off rewrite.",
    ],
  });
  console.log(`Wrote ${path.join(dir, "report.md")}`);
  console.log(`Primary WER=${(built.json as any).aggregate.wer}`);
}

async function cmdAll() {
  await cmdVerify();
  await cmdCheck();
  await cmdRun();
  await cmdReport();
}

function help() {
  console.log(`STT accuracy benchmark

Commands:
  verify              Offline metrics + polish checks
  check [--live]      Env / key readiness
  prepare             Generate TTS / fetch human clips
  run --run NAME      Transcribe cases through app paths
  report --run NAME   Write report.md + report.json
  all --run NAME      verify + check + run + report

Filters:
  --set interview,hinglish,human,conditions
  --limit N
  --ids q001,q024
  --voices in-north-m,us-thalia-f
  --accent indian
  --concurrency N
  --stt-concurrency N
  --no-live
  --interrupt-live
  --append
`);
}

async function main() {
  const cmd = command();
  if (cmd === "verify") await cmdVerify();
  else if (cmd === "check") await cmdCheck();
  else if (cmd === "prepare") await cmdPrepare();
  else if (cmd === "run") await cmdRun();
  else if (cmd === "report") await cmdReport();
  else if (cmd === "all") await cmdAll();
  else help();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

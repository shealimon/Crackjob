/**
 * Speech-to-text accuracy benchmark configuration.
 * Reads website/.env through the shared test bootstrap. Never prints keys.
 * Run every command from the `website/` directory.
 */
import fs from "node:fs";
import path from "node:path";
import { loadTestEnv } from "../../tests/answer-quality/env";

export const BENCH_DIR = path.join(process.cwd(), "benchmarks", "stt-accuracy");
/** Generated / downloaded audio. Git-ignored — rebuilt from the manifest. */
export const CACHE_DIR = path.join(BENCH_DIR, ".cache");
export const RESULTS_DIR = path.join(BENCH_DIR, "results");
/** Drop your own recordings here (see `user-audio/README` section in cli.ts header). */
export const USER_AUDIO_DIR = path.join(BENCH_DIR, "user-audio");

export function loadBenchEnv() {
  loadTestEnv();
  if (!fs.existsSync(path.join(process.cwd(), "benchmarks", "stt-accuracy"))) {
    throw new Error("Run the STT benchmark from the website/ directory.");
  }
}

export function deepgramKey(): string {
  const key = process.env.DEEPGRAM_API_KEY?.trim().replace(/^["']|["']$/g, "") ?? "";
  if (!key) throw new Error("DEEPGRAM_API_KEY is not set in website/.env");
  return key;
}

export function openAiKey(): string {
  const key = process.env.OPENAI_API_KEY?.trim() ?? "";
  if (!key) throw new Error("OPENAI_API_KEY is not set in website/.env");
  return key;
}

export function openAiBase(): string {
  return (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/$/, "");
}

export function ensureDir(dir: string): string {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function runDir(runName: string): string {
  return ensureDir(path.join(RESULTS_DIR, runName));
}

export function readJsonl<T>(file: string): T[] {
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line) as T);
}

export function appendJsonl(file: string, row: unknown) {
  fs.appendFileSync(file, `${JSON.stringify(row)}\n`, "utf8");
}

/** Run `worker` over `items` with a fixed number in flight. Order of results matches input. */
export async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const lanes = Array.from({ length: Math.max(1, Math.min(concurrency, items.length)) }, async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index]!, index);
    }
  });
  await Promise.all(lanes);
  return results;
}

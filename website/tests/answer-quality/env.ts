/**
 * Test-only environment bootstrap. Reads website/.env (never printed), and
 * forces cost-safe overrides. Does not touch production settings on disk.
 */
import fs from "node:fs";
import path from "node:path";

export function loadTestEnv(overrides: { wpm?: number } = {}) {
  const file = path.join(process.cwd(), ".env");
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      const value = m[2].replace(/^["']|["']$/g, "");
      if (process.env[m[1]] === undefined) process.env[m[1]] = value;
    }
  }
  // Priority tier costs more; the quality test does not need low TTFT.
  process.env.OPENAI_PRIORITY_TIER = "false";
  // Never log prompts to disk during bulk tests.
  process.env.CRACK_LOG_PROMPTS = "false";
  if (overrides.wpm) process.env.ANSWER_WORDS_PER_MINUTE = String(overrides.wpm);
}

export function hasOpenAiKey(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

/**
 * Luna 6 polish for the Question ALL dashboard.
 * Drops non-questions; rewrites unclear STT fragments into proper questions.
 */
import { getAiConfig } from "@/lib/ai";
import { getChatClientForModel } from "@/lib/chat-providers";
import { sha256 } from "@/lib/hash";
import { istWallClockDate } from "@/lib/ist-now";
import { prisma } from "@/lib/prisma";
import {
  cleanQuestionTexts,
  dedupeQuestionTexts,
  hasSttRepetitionLoop,
  isDefinitelyNotQuestion,
  isMeaninglessQuestion,
  needsQuestionPolish,
  stripSttRepetition,
} from "@/lib/question-clean";
import { parseKeepIndices, parsePolishResponse } from "@/lib/question-json";

const BATCH_SIZE = 20;
const FILTER_BATCH_SIZE = 22;
const POLISH_VERSION = "4";
const POLISH_PRESERVE_SUFFIX = "|preserve-similar";
export const DASHBOARD_FILTER_VERSION = "1";

const DASHBOARD_FILTER_SYSTEM = `You filter lines from live interview speech-to-text for an "All User Questions" list.

For each numbered line output exactly KEEP or DROP (nothing else).

KEEP only if a candidate could reasonably prepare or answer it in a job interview (clear question, coding problem, system design prompt, HR ask).

DROP for: caption/spam text, repeated phrase loops, filler, thanks, candidate answers, "sorry I didn't hear you", connection/audio complaints, nonsense fragments, glued unrelated sentences, or any line where the real interview ask is missing or too garbled to understand without inventing context.

Return ONLY a JSON array of strings, same length and order as the input. Each value is "KEEP" or "DROP".`;
const SIMILAR_SYSTEM = `You collapse interview questions that are the same ask or a close paraphrase.

Rules:
- Merge if a candidate could answer both with the same answer (extra "can you", wording tweaks, same topic).
- Keep ONE clearest, most complete wording per unique ask.
- Do NOT merge different topics (React vs Redux, REST vs GraphQL, intro vs resume walkthrough).

Return ONLY JSON: {"keep":[1,4,7]}
Use 1-based indices from the numbered list. Every unique ask appears once. Omit duplicates and near-duplicates.`;
const POLISH_SYSTEM = `You clean interview-question transcripts captured from live interviews.

For each numbered item:
- If it is an interview question, or a fragment of one whose topic is still recoverable, rewrite it as ONE clear, grammatical interview question. Strip filler ("okay so", "yeah", "hi I'm here"), fix speech-to-text errors, and fix punctuation. Remove any repeated phrase loops from bad STT (e.g. the same two words pasted many times) — output the question only once, never the loop. Keep the original topic and meaning. Do not invent companies, technologies, or topics that are not in the text. Do not answer the question.
- If two related asks are glued together, merge them into one natural question. If chit-chat is mixed with a real question, keep only the question.
- If it is NOT an interview question (filler, thanks, candidate answering, captions, instructions, noise), or the topic is too incomplete to recover without guessing, output DROP.

Return ONLY a JSON array of strings, same length and order as the input. Each value is either the cleaned question or "DROP".`;

function isGpt5Family(model: string) {
  return /^gpt-[56]/i.test(model.trim());
}

function sourceHash(date: string, raw: string[]): string {
  return sha256(`${POLISH_VERSION}\n${date}\n${raw.join("\n")}`);
}

function parseCachedQuestions(json: string): string[] | null {
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!Array.isArray(parsed)) return null;
    const questions = parsed
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean);
    return questions;
  } catch {
    return null;
  }
}

type CacheRow = { sourceHash: string; questions: string };

async function readQuestionAllCache(date: string): Promise<CacheRow | null> {
  const rows = await prisma.$queryRaw<CacheRow[]>`
    SELECT "sourceHash", questions FROM "QuestionAllCache" WHERE date = ${date} LIMIT 1
  `;
  return rows[0] ?? null;
}

async function writeQuestionAllCache(date: string, hash: string, questionsJson: string) {
  const updatedAt = istWallClockDate();
  await prisma.$executeRaw`
    INSERT INTO "QuestionAllCache" (date, "sourceHash", questions, "updatedAt")
    VALUES (${date}, ${hash}, ${questionsJson}, ${updatedAt})
    ON CONFLICT (date) DO UPDATE
    SET "sourceHash" = EXCLUDED."sourceHash",
        questions = EXCLUDED.questions,
        "updatedAt" = ${updatedAt}
  `;
}

async function lunaComplete(system: string, user: string, maxTokens: number): Promise<string> {
  const config = getAiConfig();
  if (config.demoMode) return "";
  const model = config.lunaModel || "gpt-6-luna";
  const client = getChatClientForModel(model);
  const completion = await client.chat.completions.create({
    model,
    ...(isGpt5Family(model)
      ? { max_completion_tokens: maxTokens, reasoning_effort: "none" as const }
      : { max_tokens: maxTokens }),
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });
  return completion.choices[0]?.message?.content?.trim() || "";
}

async function polishBatchWithLuna(texts: string[]): Promise<Array<string | null>> {
  if (texts.length === 0) return [];
  const numbered = texts.map((text, i) => `${i + 1}. ${text}`).join("\n");
  try {
    const content = await lunaComplete(POLISH_SYSTEM, numbered, 1600);
    return parsePolishResponse(content, texts.length);
  } catch (error) {
    console.warn(
      "[question-all] Luna polish failed:",
      error instanceof Error ? error.message : error,
    );
    return texts.map(() => null);
  }
}

async function rewriteUnclearWithLuna(unclear: string[]): Promise<Array<string | null>> {
  const out: Array<string | null> = [];
  for (let i = 0; i < unclear.length; i += BATCH_SIZE) {
    out.push(...(await polishBatchWithLuna(unclear.slice(i, i + BATCH_SIZE))));
  }
  return out;
}

/**
 * Heuristic dedupe, then Luna 6 drops remaining repeats / close paraphrases.
 * Optional cacheKey reuses QuestionAllCache (user days use `u:{userId}:{date}`).
 */
export async function collapseSimilarQuestions(
  questions: string[],
  options?: { cacheKey?: string },
): Promise<string[]> {
  const unique = dedupeQuestionTexts(questions);
  if (unique.length <= 1) return unique;

  const cacheKey = options?.cacheKey?.trim() || "";
  const hash = sha256(`similar-1\n${unique.join("\n")}`);
  if (cacheKey) {
    try {
      const cached = await readQuestionAllCache(cacheKey);
      if (cached?.sourceHash === hash) {
        const parsed = parseCachedQuestions(cached.questions);
        if (parsed?.length) return parsed;
      }
    } catch {
      // continue without cache
    }
  }

  let collapsed = unique;
  try {
    const numbered = unique.map((text, i) => `${i + 1}. ${text}`).join("\n");
    const content = await lunaComplete(SIMILAR_SYSTEM, numbered, 800);
    const keep = parseKeepIndices(content, unique.length);
    const minKeep = Math.max(1, Math.ceil(unique.length * 0.2));
    if (keep && keep.length >= minKeep && keep.length < unique.length) {
      collapsed = keep.map((i) => unique[i]).filter(Boolean);
    }
  } catch (error) {
    console.warn(
      "[question-all] Luna similar-collapse failed:",
      error instanceof Error ? error.message : error,
    );
  }

  collapsed = dedupeQuestionTexts(collapsed);
  if (cacheKey) {
    try {
      await writeQuestionAllCache(cacheKey, hash, JSON.stringify(collapsed));
    } catch {
      // ignore
    }
  }
  return collapsed;
}

/**
 * Filter non-questions, rewrite unclear ones with Luna 6, keep already-clear text.
 * Cached per date + source hash so repeat views do not re-bill the model.
 */
export type PolishQuestionListOptions = {
  /** Keep near-duplicate paraphrases (same user/day variants) — exact dedupe only. */
  preserveSimilar?: boolean;
  /** QuestionAllCache row key (default: calendar date or date|preserve-similar). */
  cacheKey?: string;
};

export async function polishQuestionList(
  date: string,
  raw: string[],
  options?: PolishQuestionListOptions,
): Promise<string[]> {
  if (raw.length === 0) return [];

  const cacheDate =
    options?.cacheKey?.trim() ||
    (options?.preserveSimilar ? `${date}${POLISH_PRESERVE_SUFFIX}` : date);
  const hash = sourceHash(cacheDate, raw);
  try {
    const cached = await readQuestionAllCache(cacheDate);
    if (cached?.sourceHash === hash) {
      const parsed = parseCachedQuestions(cached.questions);
      if (parsed) {
        const unique = dedupeQuestionTexts(parsed);
        if (unique.length !== parsed.length) {
          try {
            await writeQuestionAllCache(cacheDate, hash, JSON.stringify(unique));
          } catch {
            // Keep serving the collapsed list even if the write fails.
          }
        }
        return unique;
      }
    }
  } catch (error) {
    console.warn(
      "[question-all] cache read failed:",
      error instanceof Error ? error.message : error,
    );
  }

  const kept: string[] = [];
  const pending: Array<{ index: number; text: string }> = [];
  for (const item of raw) {
    const rawTrim = item.trim();
    const text = stripSttRepetition(rawTrim);
    if (!text || isDefinitelyNotQuestion(rawTrim)) continue;
    if (needsQuestionPolish(text) || hasSttRepetitionLoop(rawTrim)) {
      pending.push({ index: kept.length, text });
      kept.push("");
      continue;
    }
    kept.push(text);
  }

  if (pending.length > 0) {
    const rewritten = await rewriteUnclearWithLuna(pending.map((item) => item.text));
    for (let i = 0; i < pending.length; i++) {
      kept[pending[i].index] = rewritten[i] ?? "";
    }
  }

  const cleaned = dedupeQuestionTexts(cleanQuestionTexts(kept.filter(Boolean))).filter(
    (q) => !isMeaninglessQuestion(q),
  );
  const questions = options?.preserveSimilar
    ? cleaned
    : await collapseSimilarQuestions(cleaned);
  try {
    await writeQuestionAllCache(cacheDate, hash, JSON.stringify(questions));
  } catch (error) {
    console.warn(
      "[question-all] cache write failed:",
      error instanceof Error ? error.message : error,
    );
  }
  return questions;
}

function parseFilterResponse(content: string, count: number): Array<"KEEP" | "DROP" | null> {
  const trimmed = content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
  const start = trimmed.indexOf("[");
  const end = trimmed.lastIndexOf("]");
  if (start < 0 || end <= start) {
    return Array.from({ length: count }, () => null);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed.slice(start, end + 1));
  } catch {
    return Array.from({ length: count }, () => null);
  }
  if (!Array.isArray(parsed)) {
    return Array.from({ length: count }, () => null);
  }
  return Array.from({ length: count }, (_, i) => {
    const item = parsed[i];
    const value = typeof item === "string" ? item.trim().toUpperCase() : "";
    if (value === "KEEP") return "KEEP";
    if (value === "DROP") return "DROP";
    return null;
  });
}

async function lunaFilterBatch(texts: string[]): Promise<Array<"KEEP" | "DROP" | null>> {
  if (texts.length === 0) return [];
  const numbered = texts.map((text, i) => `${i + 1}. ${text}`).join("\n");
  try {
    const content = await lunaComplete(DASHBOARD_FILTER_SYSTEM, numbered, 1200);
    return parseFilterResponse(content, texts.length);
  } catch (error) {
    console.warn(
      "[question-all] Luna filter failed:",
      error instanceof Error ? error.message : error,
    );
    return texts.map(() => null);
  }
}

/** Heuristic drop, then Luna KEEP/DROP for All User Questions category lists. */
export async function filterDashboardQuestionList(questions: string[]): Promise<string[]> {
  const heuristic = dedupeQuestionTexts(questions.filter((q) => q.trim() && !isMeaninglessQuestion(q)));
  if (heuristic.length === 0) return [];

  const config = getAiConfig();
  if (config.demoMode) return heuristic;

  const kept: string[] = [];
  for (let i = 0; i < heuristic.length; i += FILTER_BATCH_SIZE) {
    const batch = heuristic.slice(i, i + FILTER_BATCH_SIZE);
    const flags = await lunaFilterBatch(batch);
    for (let j = 0; j < batch.length; j++) {
      const flag = flags[j];
      if (flag === "DROP") continue;
      kept.push(batch[j]!);
    }
  }
  return kept;
}

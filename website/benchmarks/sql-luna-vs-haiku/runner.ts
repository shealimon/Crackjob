/**
 * Generates SQL & Database benchmark answers for Luna 6 and Haiku using
 * identical prompts, candidate context, dialect settings, and token limits.
 * Stores real token counts only when reported by the provider.
 */
import fs from "node:fs";
import path from "node:path";
import OpenAI from "openai";
import { rejectsCustomTemperature } from "../../src/lib/ai";
import { countSpokenWords } from "../../src/lib/answer-length";
import {
  getChatClientForModel,
  haikuCompletionParams,
  inferChatProvider,
} from "../../src/lib/chat-providers";
import { readCompletionTokenUsage } from "../../src/lib/model-router";
import { streamTextToResult } from "../../src/lib/prompts";
import { estimateCostUsd, type SqlBenchmarkConfig } from "./config";
import type { BuiltSqlPrompt } from "./prompts";
import type { SqlDialect } from "./questions";
import { extractFences } from "./sql-validator";

export type ModelSlot = "luna" | "haiku";

export type SqlGenerationRecord = {
  key: string; // e.g. SQL-01|PostgreSQL|luna
  itemKey: string; // e.g. SQL-01|PostgreSQL
  questionId: string;
  question: string;
  dialect: SqlDialect;
  slot: ModelSlot;
  modelId: string;
  provider: string;
  productionRound: string;
  productionNeedsFence: boolean;
  promptSha256: string;
  maxOutputTokens: number;
  status: "ok" | "error";
  answer: string;
  extractedSql: string | null;
  fenceTags: string[];
  spokenWordCount: number;
  totalWordCount: number;
  ttftMs: number | null;
  latencyMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  cachedInputTokens: number | null;
  totalTokens: number | null;
  estimatedCostUsd: number | null;
  usageReported: boolean;
  retryCount: number;
  error?: string;
  timestamp: string;
};

function isGpt5Or6(model: string): boolean {
  return /^gpt-[56]/i.test(model.trim());
}

function wordCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function isRetryable(err: unknown): boolean {
  if (err instanceof OpenAI.APIError) {
    if (err.status === 429 || err.status === 408 || err.status === 409) return true;
    if (err.status != null && err.status >= 500) return true;
    return /rate limit|overloaded|temporarily unavailable|timeout/i.test(err.message);
  }
  if (err instanceof Error) {
    return /ECONNRESET|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|fetch failed|socket hang up|terminated|aborted|empty response/i.test(
      err.message,
    );
  }
  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitizeError(err: unknown): string {
  const raw =
    err instanceof OpenAI.APIError
      ? `APIError status=${err.status ?? "?"}: ${err.message}`
      : err instanceof Error
        ? err.message
        : String(err);
  return raw
    .replace(/sk-[A-Za-z0-9_-]{10,}/g, "sk-***")
    .replace(/Bearer\s+\S+/gi, "Bearer ***")
    .replace(/\s+/g, " ")
    .slice(0, 400);
}

export function readJsonl<T>(file: string): T[] {
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as T);
}

export function appendJsonl(file: string, record: unknown) {
  fs.appendFileSync(file, JSON.stringify(record) + "\n");
}

export async function callSqlModelOnce(args: {
  slot: ModelSlot;
  modelId: string;
  built: BuiltSqlPrompt;
  cfg: SqlBenchmarkConfig;
  maxRetries?: number;
}): Promise<SqlGenerationRecord> {
  const { slot, modelId, built, cfg } = args;
  const maxRetries = args.maxRetries ?? 4;
  const provider = inferChatProvider(modelId);
  const pricing = slot === "luna" ? cfg.pricing.luna : cfg.pricing.haiku;
  let retryCount = 0;
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const t0 = Date.now();
    let ttftMs: number | null = null;
    try {
      const client = getChatClientForModel(modelId);
      const outputLimit = isGpt5Or6(modelId)
        ? { max_completion_tokens: built.maxOutputTokens }
        : { max_tokens: built.maxOutputTokens };
      // Match production settings: Luna uses reasoning_effort "none" for technical/sql tasks,
      // Haiku uses thinking disabled; temperature 0 wherever supported.
      const tempParams = rejectsCustomTemperature(modelId) ? {} : { temperature: 0 };
      const stream = (await client.chat.completions.create({
        model: modelId,
        ...tempParams,
        ...outputLimit,
        ...(isGpt5Or6(modelId) ? { reasoning_effort: "none" as const } : {}),
        ...haikuCompletionParams(modelId),
        stream: true,
        stream_options: { include_usage: true },
        messages: built.messages,
      })) as AsyncIterable<{
        usage?: Parameters<typeof readCompletionTokenUsage>[0];
        choices?: Array<{ delta?: { content?: string | null } }>;
      }>;

      let rawText = "";
      let inputTokens = 0;
      let outputTokens = 0;
      let cachedInputTokens = 0;
      let sawUsage = false;
      for await (const chunk of stream) {
        if (chunk.usage) {
          sawUsage = true;
          const usage = readCompletionTokenUsage(chunk.usage);
          inputTokens = usage.inputTokens || inputTokens;
          outputTokens = usage.outputTokens || outputTokens;
          cachedInputTokens = usage.cachedInputTokens || cachedInputTokens;
        }
        const delta = chunk.choices?.[0]?.delta?.content ?? "";
        if (!delta) continue;
        if (ttftMs === null && delta.trim()) ttftMs = Date.now() - t0;
        rawText += delta;
      }
      const latencyMs = Date.now() - t0;
      const trimmed = rawText.trim();
      if (!trimmed) throw new Error("empty response from model stream");
      const answer = (streamTextToResult(trimmed).solution || trimmed).trim();
      if (!answer) throw new Error("empty answer after parse");
      const fences = extractFences(answer);
      return {
        key: `${built.itemKey}|${slot}`,
        itemKey: built.itemKey,
        questionId: built.questionId,
        question: built.question,
        dialect: built.dialect,
        slot,
        modelId,
        provider,
        productionRound: built.productionRound,
        productionNeedsFence: built.productionNeedsFence,
        promptSha256: built.promptSha256,
        maxOutputTokens: built.maxOutputTokens,
        status: "ok",
        answer,
        extractedSql: fences[0]?.body ?? null,
        fenceTags: fences.map((f) => f.tag),
        spokenWordCount: countSpokenWords(answer),
        totalWordCount: wordCount(answer),
        ttftMs,
        latencyMs,
        inputTokens: sawUsage ? inputTokens : null,
        outputTokens: sawUsage ? outputTokens : null,
        cachedInputTokens: sawUsage ? cachedInputTokens : null,
        totalTokens: sawUsage ? inputTokens + outputTokens : null,
        estimatedCostUsd: estimateCostUsd(
          sawUsage ? inputTokens : null,
          sawUsage ? outputTokens : null,
          pricing,
        ),
        usageReported: sawUsage,
        retryCount,
        timestamp: new Date().toISOString(),
      };
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries && isRetryable(err)) {
        retryCount += 1;
        const backoff = Math.min(30_000, 1500 * 2 ** attempt + Math.floor(Math.random() * 500));
        await sleep(backoff);
        continue;
      }
      break;
    }
  }

  return {
    key: `${built.itemKey}|${slot}`,
    itemKey: built.itemKey,
    questionId: built.questionId,
    question: built.question,
    dialect: built.dialect,
    slot,
    modelId,
    provider,
    productionRound: built.productionRound,
    productionNeedsFence: built.productionNeedsFence,
    promptSha256: built.promptSha256,
    maxOutputTokens: built.maxOutputTokens,
    status: "error",
    answer: "",
    extractedSql: null,
    fenceTags: [],
    spokenWordCount: 0,
    totalWordCount: 0,
    ttftMs: null,
    latencyMs: 0,
    inputTokens: null,
    outputTokens: null,
    cachedInputTokens: null,
    totalTokens: null,
    estimatedCostUsd: null,
    usageReported: false,
    retryCount,
    error: sanitizeError(lastError),
    timestamp: new Date().toISOString(),
  };
}

export async function runSqlGeneration(args: {
  prompts: BuiltSqlPrompt[];
  cfg: SqlBenchmarkConfig;
  slots: ModelSlot[];
  concurrency: number;
}): Promise<SqlGenerationRecord[]> {
  fs.mkdirSync(args.cfg.resultsDir, { recursive: true });
  const file = path.join(args.cfg.resultsDir, "responses.jsonl");
  const done = new Set(
    readJsonl<SqlGenerationRecord>(file)
      .filter((row) => row.status === "ok")
      .map((row) => row.key),
  );
  const pending: Array<{ built: BuiltSqlPrompt; slot: ModelSlot; modelId: string }> = [];
  for (const built of args.prompts) {
    for (const slot of args.slots) {
      const key = `${built.itemKey}|${slot}`;
      if (done.has(key)) continue;
      pending.push({
        built,
        slot,
        modelId: slot === "luna" ? args.cfg.lunaModel : args.cfg.haikuModel,
      });
    }
  }
  console.log(
    `[sql-bench:${args.cfg.runName}] pending=${pending.length} alreadyDone=${done.size} concurrency=${args.concurrency}`,
  );
  let cursor = 0;
  let completed = 0;
  async function worker() {
    while (cursor < pending.length) {
      const job = pending[cursor];
      cursor += 1;
      if (!job) return;
      const record = await callSqlModelOnce({
        slot: job.slot,
        modelId: job.modelId,
        built: job.built,
        cfg: args.cfg,
      });
      appendJsonl(file, record);
      completed += 1;
      const tokenNote =
        record.inputTokens == null
          ? "usage=n/a"
          : `in=${record.inputTokens} out=${record.outputTokens}`;
      const fenceNote = record.fenceTags.length ? `fence=[${record.fenceTags.join(",")}]` : "no-fence";
      console.log(
        `[${completed}/${pending.length}] ${record.questionId} ${record.dialect.padEnd(20)} ${record.slot.padEnd(5)} ${record.status} ${record.latencyMs}ms ${tokenNote} words=${record.spokenWordCount} ${fenceNote}${record.error ? ` err=${record.error}` : ""}`,
      );
    }
  }
  const workers = Array.from({ length: Math.max(1, args.concurrency) }, () => worker());
  await Promise.all(workers);
  return readJsonl<SqlGenerationRecord>(file);
}

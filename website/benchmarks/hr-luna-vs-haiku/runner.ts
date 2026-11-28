/**
 * Generates one HR answer per model with identical prompts and token limits.
 * Stores real token counts only when the provider returns usage.
 */
import fs from "node:fs";
import path from "node:path";
import OpenAI from "openai";
import { rejectsCustomTemperature } from "../../src/lib/ai";
import { getChatClientForModel, haikuCompletionParams, inferChatProvider } from "../../src/lib/chat-providers";
import { readCompletionTokenUsage } from "../../src/lib/model-router";
import { streamTextToResult } from "../../src/lib/prompts";
import { estimateCostUsd, type HrBenchmarkConfig } from "./config";
import type { BuiltHrPrompt } from "./prompts";

export type ModelSlot = "luna" | "haiku";

export type GenerationRecord = {
  key: string;
  questionId: string;
  slot: ModelSlot;
  modelId: string;
  provider: string;
  productionRound: string;
  retargetedToHr: boolean;
  promptSha256: string;
  maxOutputTokens: number;
  status: "ok" | "error";
  answer: string;
  wordCount: number;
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

export async function callHrModelOnce(args: {
  slot: ModelSlot;
  modelId: string;
  built: BuiltHrPrompt;
  cfg: HrBenchmarkConfig;
  maxRetries?: number;
}): Promise<GenerationRecord> {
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
      return {
        key: `${built.questionId}|${slot}`,
        questionId: built.questionId,
        slot,
        modelId,
        provider,
        productionRound: built.productionRound,
        retargetedToHr: built.retargetedToHr,
        promptSha256: built.promptSha256,
        maxOutputTokens: built.maxOutputTokens,
        status: "ok",
        answer,
        wordCount: wordCount(answer),
        ttftMs,
        latencyMs,
        inputTokens: sawUsage ? inputTokens : null,
        outputTokens: sawUsage ? outputTokens : null,
        cachedInputTokens: sawUsage ? cachedInputTokens : null,
        totalTokens: sawUsage ? inputTokens + outputTokens : null,
        estimatedCostUsd: estimateCostUsd(sawUsage ? inputTokens : null, sawUsage ? outputTokens : null, pricing),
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
    key: `${built.questionId}|${slot}`,
    questionId: built.questionId,
    slot,
    modelId,
    provider,
    productionRound: built.productionRound,
    retargetedToHr: built.retargetedToHr,
    promptSha256: built.promptSha256,
    maxOutputTokens: built.maxOutputTokens,
    status: "error",
    answer: "",
    wordCount: 0,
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

export async function runHrGeneration(args: {
  questions: BuiltHrPrompt[];
  cfg: HrBenchmarkConfig;
  slots: ModelSlot[];
  concurrency: number;
}): Promise<GenerationRecord[]> {
  fs.mkdirSync(args.cfg.resultsDir, { recursive: true });
  const file = path.join(args.cfg.resultsDir, "responses.jsonl");
  const done = new Set(
    readJsonl<GenerationRecord>(file)
      .filter((row) => row.status === "ok")
      .map((row) => row.key),
  );
  const pending: Array<{ built: BuiltHrPrompt; slot: ModelSlot; modelId: string }> = [];
  for (const built of args.questions) {
    for (const slot of args.slots) {
      const key = `${built.questionId}|${slot}`;
      if (done.has(key)) continue;
      pending.push({
        built,
        slot,
        modelId: slot === "luna" ? args.cfg.lunaModel : args.cfg.haikuModel,
      });
    }
  }
  const fresh: GenerationRecord[] = [];
  let cursor = 0;
  async function worker() {
    while (cursor < pending.length) {
      const job = pending[cursor];
      cursor += 1;
      if (!job) return;
      const record = await callHrModelOnce({
        slot: job.slot,
        modelId: job.modelId,
        built: job.built,
        cfg: args.cfg,
      });
      appendJsonl(file, record);
      fresh.push(record);
      const tokenNote =
        record.inputTokens == null ? "usage=n/a" : `in=${record.inputTokens} out=${record.outputTokens}`;
      console.log(
        `${record.questionId} ${record.slot} ${record.status} ${record.latencyMs}ms ${tokenNote} words=${record.wordCount}${record.error ? ` err=${record.error}` : ""}`,
      );
    }
  }
  const workers = Array.from({ length: Math.max(1, args.concurrency) }, () => worker());
  await Promise.all(workers);
  return readJsonl<GenerationRecord>(file);
}

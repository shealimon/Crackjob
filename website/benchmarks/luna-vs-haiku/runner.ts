/**
 * Model execution engine for Luna vs Haiku.
 * Uses ONLY Luna and Haiku via the existing app's provider clients.
 * Supports incremental JSONL storage, rate-limit retries, and resumability.
 */
import fs from "node:fs";
import path from "node:path";
import OpenAI from "openai";
import { rejectsCustomTemperature } from "../../src/lib/ai";
import {
  getChatClientForModel,
  haikuCompletionParams,
  inferChatProvider,
} from "../../src/lib/chat-providers";
import {
  pickReasoningEffortForTask,
  readCompletionTokenUsage,
} from "../../src/lib/model-router";
import { streamTextToResult } from "../../src/lib/prompts";
import { estimateCostUsd, type BenchmarkConfig } from "./config";
import type { BenchmarkQuestion } from "./dataset";
import { buildSharedBenchmarkPrompt, type BuiltBenchmarkPrompt } from "./prompts";

export type ModelSlot = "luna" | "haiku";

export type GenerationRecord = {
  key: string; // `${questionId}|${slot}`
  questionId: string;
  slot: ModelSlot;
  modelId: string;
  provider: string;
  detectedRound: string;
  codeLanguage: string;
  maxOutputTokens: number;
  exampleFenceRequired: boolean;
  status: "ok" | "error";
  answer: string;
  rawText: string;
  ttftMs: number | null;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  totalTokens: number;
  estimatedCostUsd: number | null;
  retryCount: number;
  error?: string;
  timestamp: string;
};

function isGpt5Or6Family(model: string): boolean {
  return /^gpt-[56]/i.test(model.trim());
}

function isRetryableError(err: unknown): boolean {
  if (err instanceof OpenAI.APIError) {
    if (err.status === 429 || err.status === 408 || err.status === 409) return true;
    if (err.status != null && err.status >= 500) return true;
    if (/rate limit|overloaded|temporarily unavailable|timeout/i.test(err.message)) return true;
    return false;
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

function sanitizeErrorMessage(err: unknown): string {
  const raw =
    err instanceof OpenAI.APIError
      ? `APIError status=${err.status ?? "?"}: ${err.message}`
      : err instanceof Error
        ? err.message
        : String(err);
  // Strip any accidental bearer/key substrings before storing
  return raw
    .replace(/sk-[A-Za-z0-9_-]{10,}/g, "sk-***")
    .replace(/Bearer\s+\S+/gi, "Bearer ***")
    .replace(/\s+/g, " ")
    .slice(0, 400);
}

export async function callBenchmarkModelOnce(args: {
  slot: ModelSlot;
  modelId: string;
  built: BuiltBenchmarkPrompt;
  cfg: BenchmarkConfig;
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

      // Same token limit and prompt for both models; provider-required parameter keys only.
      const outputLimitParams = isGpt5Or6Family(modelId)
        ? { max_completion_tokens: built.maxOutputTokens }
        : { max_tokens: built.maxOutputTokens };

      const tempParams = rejectsCustomTemperature(modelId) ? {} : { temperature: 0.2 };

      // Production technical-screening provider params:
      // - GPT-6 Luna uses reasoning_effort: "low" (pickReasoningEffortForTask("technical"))
      // - Claude Haiku uses thinking: { type: "disabled" } (haikuCompletionParams)
      const providerParams = {
        ...(isGpt5Or6Family(modelId)
          ? { reasoning_effort: pickReasoningEffortForTask("technical") }
          : {}),
        ...haikuCompletionParams(modelId),
      };

      const stream = (await client.chat.completions.create({
        model: modelId,
        ...tempParams,
        ...outputLimitParams,
        ...providerParams,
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

      for await (const chunk of stream) {
        if (chunk.usage) {
          const u = readCompletionTokenUsage(chunk.usage);
          inputTokens = u.inputTokens || inputTokens;
          outputTokens = u.outputTokens || outputTokens;
          cachedInputTokens = u.cachedInputTokens || cachedInputTokens;
        }
        const delta = chunk.choices?.[0]?.delta?.content ?? "";
        if (!delta) continue;
        if (ttftMs === null && delta.trim()) {
          ttftMs = Date.now() - t0;
        }
        rawText += delta;
      }

      const latencyMs = Date.now() - t0;
      const trimmed = rawText.trim();
      if (!trimmed) {
        throw new Error("empty response from model stream");
      }

      const parsed = streamTextToResult(trimmed);
      const answer = (parsed.solution || trimmed).trim();
      const totalTokens = inputTokens + outputTokens;

      return {
        key: `${built.questionId}|${slot}`,
        questionId: built.questionId,
        slot,
        modelId,
        provider,
        detectedRound: built.detectedRound,
        codeLanguage: built.codeLanguage,
        maxOutputTokens: built.maxOutputTokens,
        exampleFenceRequired: built.exampleFenceRequired,
        status: "ok",
        answer,
        rawText: trimmed,
        ttftMs,
        latencyMs,
        inputTokens,
        outputTokens,
        cachedInputTokens,
        totalTokens,
        estimatedCostUsd: estimateCostUsd(inputTokens, outputTokens, pricing),
        retryCount,
        timestamp: new Date().toISOString(),
      };
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries && isRetryableError(err)) {
        retryCount += 1;
        const backoffMs = Math.min(30_000, 1500 * Math.pow(2, attempt) + Math.floor(Math.random() * 600));
        await sleep(backoffMs);
        continue;
      }
      const latencyMs = Date.now() - t0;
      return {
        key: `${built.questionId}|${slot}`,
        questionId: built.questionId,
        slot,
        modelId,
        provider,
        detectedRound: built.detectedRound,
        codeLanguage: built.codeLanguage,
        maxOutputTokens: built.maxOutputTokens,
        exampleFenceRequired: built.exampleFenceRequired,
        status: "error",
        answer: "",
        rawText: "",
        ttftMs,
        latencyMs,
        inputTokens: 0,
        outputTokens: 0,
        cachedInputTokens: 0,
        totalTokens: 0,
        estimatedCostUsd: null,
        retryCount,
        error: sanitizeErrorMessage(lastError),
        timestamp: new Date().toISOString(),
      };
    }
  }

  // Unreachable, satisfies TS return analysis
  return {
    key: `${built.questionId}|${slot}`,
    questionId: built.questionId,
    slot,
    modelId,
    provider,
    detectedRound: built.detectedRound,
    codeLanguage: built.codeLanguage,
    maxOutputTokens: built.maxOutputTokens,
    exampleFenceRequired: built.exampleFenceRequired,
    status: "error",
    answer: "",
    rawText: "",
    ttftMs: null,
    latencyMs: 0,
    inputTokens: 0,
    outputTokens: 0,
    cachedInputTokens: 0,
    totalTokens: 0,
    estimatedCostUsd: null,
    retryCount,
    error: sanitizeErrorMessage(lastError),
    timestamp: new Date().toISOString(),
  };
}

export function readJsonl<T>(filePath: string): T[] {
  if (!fs.existsSync(filePath)) return [];
  return fs
    .readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0)
    .map((l) => JSON.parse(l) as T);
}

export function appendJsonl(filePath: string, record: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.appendFileSync(filePath, JSON.stringify(record) + "\n", "utf8");
}

export function latestGenerationMap(filePath: string): Map<string, GenerationRecord> {
  const map = new Map<string, GenerationRecord>();
  for (const rec of readJsonl<GenerationRecord>(filePath)) {
    const prev = map.get(rec.key);
    // Prefer ok over error, otherwise latest timestamp
    if (!prev || rec.status === "ok" || prev.status !== "ok") {
      map.set(rec.key, rec);
    }
  }
  return map;
}

export async function runGenerationBenchmark(args: {
  questions: BenchmarkQuestion[];
  cfg: BenchmarkConfig;
  concurrency?: number;
  retryErrors?: boolean;
}): Promise<{
  totalPlanned: number;
  executed: number;
  okCount: number;
  errorCount: number;
  filePath: string;
}> {
  const { questions, cfg } = args;
  const concurrency = Math.max(1, Math.min(8, args.concurrency ?? 3));
  const retryErrors = args.retryErrors ?? true;
  const filePath = path.join(cfg.resultsDir, "responses.jsonl");
  fs.mkdirSync(cfg.resultsDir, { recursive: true });

  const existing = latestGenerationMap(filePath);

  type Task = { q: BenchmarkQuestion; slot: ModelSlot; modelId: string };
  const tasks: Task[] = [];
  for (const q of questions) {
    for (const [slot, modelId] of [
      ["luna", cfg.lunaModel],
      ["haiku", cfg.haikuModel],
    ] as const) {
      const key = `${q.id}|${slot}`;
      const prev = existing.get(key);
      if (prev && prev.status === "ok") continue;
      if (prev && prev.status === "error" && !retryErrors) continue;
      tasks.push({ q, slot, modelId });
    }
  }

  console.log(
    `[generate] ${tasks.length} pending calls out of ${questions.length * 2} total | luna=${cfg.lunaModel} | haiku=${cfg.haikuModel} | concurrency=${concurrency}`,
  );

  // Cache built prompts per question so Luna and Haiku share the exact same BuiltBenchmarkPrompt object
  const builtCache = new Map<string, BuiltBenchmarkPrompt>();
  for (const q of questions) {
    builtCache.set(q.id, buildSharedBenchmarkPrompt(q, cfg));
  }

  let nextIdx = 0;
  let completed = 0;
  let okRun = 0;
  let errRun = 0;

  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (nextIdx < tasks.length) {
        const task = tasks[nextIdx++]!;
        const built = builtCache.get(task.q.id)!;
        const rec = await callBenchmarkModelOnce({
          slot: task.slot,
          modelId: task.modelId,
          built,
          cfg,
        });
        appendJsonl(filePath, rec);
        completed += 1;
        if (rec.status === "ok") okRun += 1;
        else errRun += 1;
        const statusMark = rec.status === "ok" ? "ok" : "ERR";
        console.log(
          `  [${completed}/${tasks.length}] ${rec.questionId} ${rec.slot.padEnd(5)} ${statusMark} ` +
            `(${rec.latencyMs}ms, in=${rec.inputTokens}, out=${rec.outputTokens}` +
            `${rec.error ? `, err=${rec.error.slice(0, 80)}` : ""})`,
        );
      }
    }),
  );

  const finalMap = latestGenerationMap(filePath);
  const selectedIds = new Set(questions.map((q) => q.id));
  let okCount = 0;
  let errorCount = 0;
  for (const rec of finalMap.values()) {
    if (!selectedIds.has(rec.questionId)) continue;
    if (rec.status === "ok") okCount += 1;
    else errorCount += 1;
  }

  console.log(
    `[generate] finished batch (${okRun} ok, ${errRun} err). Cumulative for selected set: ${okCount}/${questions.length * 2} ok, ${errorCount} errors.`,
  );

  return {
    totalPlanned: questions.length * 2,
    executed: completed,
    okCount,
    errorCount,
    filePath,
  };
}

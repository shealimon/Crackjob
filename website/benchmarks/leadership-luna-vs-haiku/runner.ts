/**
 * One leadership answer per model through runSolveWithForcedModel.
 * That entry point is the production solve path with the model forced and
 * fallback disabled (primary and backup are the same id).
 */
import fs from "node:fs";
import path from "node:path";
import OpenAI from "openai";
import { runSolveWithForcedModel } from "../../src/lib/ai";
import { inferChatProvider } from "../../src/lib/chat-providers";
import { streamTextToResult } from "../../src/lib/prompts";
import { estimateCostUsd, type LeadershipBenchmarkConfig } from "./config";
import type { BuiltLeadershipPrompt } from "./prompts";
import { sharedSolveOptions } from "./prompts";

export type ModelSlot = "luna" | "haiku";

export type GenerationRecord = {
  key: string;
  questionId: string;
  slot: ModelSlot;
  modelId: string;
  provider: string;
  productionRound: string;
  effectiveRound: string;
  promptSha256: string;
  maxOutputTokens: number;
  status: "ok" | "error";
  answer: string;
  wordCount: number;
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
  profileId?: string;
};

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
    return /ECONNRESET|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|fetch failed|socket hang up|terminated|aborted|empty response|empty answer/i.test(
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

export async function callLeadershipModelOnce(args: {
  slot: ModelSlot;
  modelId: string;
  built: BuiltLeadershipPrompt;
  cfg: LeadershipBenchmarkConfig;
  resumeText: string;
  conversationContext?: string;
  profileId?: string;
  maxRetries?: number;
}): Promise<GenerationRecord> {
  const { slot, modelId, built, cfg } = args;
  const maxRetries = args.maxRetries ?? 4;
  const provider = inferChatProvider(modelId);
  const pricing = slot === "luna" ? cfg.pricing.luna : cfg.pricing.haiku;
  let retryCount = 0;
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const result = await runSolveWithForcedModel(
        sharedSolveOptions(built.question, args.resumeText, args.conversationContext),
        modelId,
      );
      const parsed = (streamTextToResult(result.text).solution || result.text).trim();
      if (!parsed) throw new Error("empty answer after parse");
      const sawUsage = result.inputTokens > 0 || result.outputTokens > 0;
      return {
        key: `${built.questionId}|${slot}|${args.profileId ?? "core"}`,
        questionId: built.questionId,
        slot,
        modelId,
        provider,
        productionRound: built.productionRound,
        effectiveRound: built.effectiveRound,
        promptSha256: built.promptSha256,
        maxOutputTokens: built.maxOutputTokens,
        status: "ok",
        answer: parsed,
        wordCount: wordCount(parsed),
        latencyMs: result.latencyMs,
        inputTokens: sawUsage ? result.inputTokens : null,
        outputTokens: sawUsage ? result.outputTokens : null,
        cachedInputTokens: sawUsage ? result.cachedInputTokens : null,
        totalTokens: sawUsage ? result.inputTokens + result.outputTokens : null,
        estimatedCostUsd: estimateCostUsd(
          sawUsage ? result.inputTokens : null,
          sawUsage ? result.outputTokens : null,
          pricing,
        ),
        usageReported: sawUsage,
        retryCount,
        timestamp: new Date().toISOString(),
        profileId: args.profileId,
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
    key: `${built.questionId}|${slot}|${args.profileId ?? "core"}`,
    questionId: built.questionId,
    slot,
    modelId,
    provider,
    productionRound: built.productionRound,
    effectiveRound: built.effectiveRound,
    promptSha256: built.promptSha256,
    maxOutputTokens: built.maxOutputTokens,
    status: "error",
    answer: "",
    wordCount: 0,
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
    profileId: args.profileId,
  };
}

export async function runLeadershipGeneration(args: {
  jobs: Array<{
    built: BuiltLeadershipPrompt;
    slot: ModelSlot;
    modelId: string;
    resumeText: string;
    conversationContext?: string;
    profileId?: string;
  }>;
  cfg: LeadershipBenchmarkConfig;
  concurrency: number;
  fileName?: string;
}): Promise<GenerationRecord[]> {
  fs.mkdirSync(args.cfg.resultsDir, { recursive: true });
  const file = path.join(args.cfg.resultsDir, args.fileName ?? "responses.jsonl");
  const done = new Set(
    readJsonl<GenerationRecord>(file)
      .filter((row) => row.status === "ok")
      .map((row) => row.key),
  );
  const pending = args.jobs.filter(
    (job) => !done.has(`${job.built.questionId}|${job.slot}|${job.profileId ?? "core"}`),
  );
  let cursor = 0;
  async function worker() {
    while (cursor < pending.length) {
      const job = pending[cursor];
      cursor += 1;
      if (!job) return;
      const record = await callLeadershipModelOnce({
        slot: job.slot,
        modelId: job.modelId,
        built: job.built,
        cfg: args.cfg,
        resumeText: job.resumeText,
        conversationContext: job.conversationContext,
        profileId: job.profileId,
      });
      appendJsonl(file, record);
      const tokenNote =
        record.inputTokens == null ? "usage=n/a" : `in=${record.inputTokens} out=${record.outputTokens}`;
      console.log(
        `${record.questionId} ${record.slot}${record.profileId ? ` ${record.profileId}` : ""} ${record.status} ${record.latencyMs}ms ${tokenNote} words=${record.wordCount}${record.error ? ` err=${record.error}` : ""}`,
      );
    }
  }
  const workers = Array.from({ length: Math.max(1, args.concurrency) }, () => worker());
  await Promise.all(workers);
  return readJsonl<GenerationRecord>(file);
}

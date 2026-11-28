/**
 * SQL & Database Luna 6 vs Haiku benchmark configuration.
 * Reuses app model aliases (`getAiConfig()`). Never prints API keys.
 * Dollar cost is computed ONLY when explicit per-million pricing env vars exist.
 */
import path from "node:path";
import { loadTestEnv } from "../../tests/answer-quality/env";
import { getAiConfig } from "../../src/lib/ai";
import { inferChatProvider } from "../../src/lib/chat-providers";

export type ModelPricing = {
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
  source: string;
};

export type SqlBenchmarkConfig = {
  runName: string;
  resultsDir: string;
  lunaModel: string;
  haikuModel: string;
  judgeModel: string;
  pricing: {
    luna: ModelPricing | null;
    haiku: ModelPricing | null;
  };
};

function parseOptionalPricing(inputEnv: string, outputEnv: string): ModelPricing | null {
  const rawIn = process.env[inputEnv]?.trim();
  const rawOut = process.env[outputEnv]?.trim();
  if (!rawIn || !rawOut) return null;
  const inVal = Number(rawIn);
  const outVal = Number(rawOut);
  if (!Number.isFinite(inVal) || !Number.isFinite(outVal) || inVal < 0 || outVal < 0) return null;
  return {
    inputPerMillionUsd: inVal,
    outputPerMillionUsd: outVal,
    source: `env(${inputEnv}, ${outputEnv})`,
  };
}

export function loadSqlBenchmarkConfig(runName = "baseline"): SqlBenchmarkConfig {
  loadTestEnv();
  const ai = getAiConfig();
  const judgeModel = process.env.BENCHMARK_JUDGE_MODEL?.trim() || ai.solModel || "gpt-6.2-sol";
  if (
    judgeModel.toLowerCase() === ai.lunaModel.toLowerCase() ||
    judgeModel.toLowerCase() === ai.haikuModel.toLowerCase()
  ) {
    throw new Error(
      `Judge model (${judgeModel}) must differ from Luna (${ai.lunaModel}) and Haiku (${ai.haikuModel}).`,
    );
  }
  return {
    runName,
    resultsDir: path.join(process.cwd(), "benchmarks", "sql-luna-vs-haiku", "results", runName),
    lunaModel: ai.lunaModel,
    haikuModel: ai.haikuModel,
    judgeModel,
    pricing: {
      luna: parseOptionalPricing("LUNA_INPUT_USD_PER_1M", "LUNA_OUTPUT_USD_PER_1M"),
      haiku: parseOptionalPricing("HAIKU_INPUT_USD_PER_1M", "HAIKU_OUTPUT_USD_PER_1M"),
    },
  };
}

export function estimateCostUsd(
  inputTokens: number | null,
  outputTokens: number | null,
  pricing: ModelPricing | null,
): number | null {
  if (!pricing || inputTokens == null || outputTokens == null) return null;
  return (
    (inputTokens / 1_000_000) * pricing.inputPerMillionUsd +
    (outputTokens / 1_000_000) * pricing.outputPerMillionUsd
  );
}

export function describeProviderReadiness(cfg: SqlBenchmarkConfig) {
  const hasKey = (model: string): boolean => {
    const provider = inferChatProvider(model);
    if (provider === "openai") return Boolean(process.env.OPENAI_API_KEY?.trim());
    if (provider === "anthropic") return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
    if (provider === "moonshot") {
      return Boolean(process.env.MOONSHOT_API_KEY?.trim() || process.env.KIMI_API_KEY?.trim());
    }
    return false;
  };
  return {
    luna: {
      model: cfg.lunaModel,
      provider: inferChatProvider(cfg.lunaModel),
      keyConfigured: hasKey(cfg.lunaModel),
      pricingConfigured: Boolean(cfg.pricing.luna),
    },
    haiku: {
      model: cfg.haikuModel,
      provider: inferChatProvider(cfg.haikuModel),
      keyConfigured: hasKey(cfg.haikuModel),
      pricingConfigured: Boolean(cfg.pricing.haiku),
    },
    judge: {
      model: cfg.judgeModel,
      provider: inferChatProvider(cfg.judgeModel),
      keyConfigured: hasKey(cfg.judgeModel),
    },
  };
}

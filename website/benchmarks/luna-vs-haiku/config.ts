/**
 * Isolated configuration for the Luna vs Haiku 100-question technical benchmark.
 * Reuses existing app config & provider clients without modifying production code.
 * Never prints API keys or sensitive environment values.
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

export type BenchmarkConfig = {
  rootDir: string;
  resultsDir: string;
  lunaModel: string;
  haikuModel: string;
  judgeModel: string;
  wpm: number;
  candidateYears: number;
  candidateBand: "senior";
  pricing: {
    luna: ModelPricing | null;
    haiku: ModelPricing | null;
  };
};

function parseOptionalPricing(
  inputEnv: string,
  outputEnv: string,
): ModelPricing | null {
  const rawIn = process.env[inputEnv]?.trim();
  const rawOut = process.env[outputEnv]?.trim();
  if (!rawIn || !rawOut) return null;
  const inVal = Number(rawIn);
  const outVal = Number(rawOut);
  if (!Number.isFinite(inVal) || !Number.isFinite(outVal) || inVal < 0 || outVal < 0) {
    return null;
  }
  return {
    inputPerMillionUsd: inVal,
    outputPerMillionUsd: outVal,
    source: `env(${inputEnv}, ${outputEnv})`,
  };
}

export function loadBenchmarkConfig(runName = "default"): BenchmarkConfig {
  loadTestEnv();
  const aiCfg = getAiConfig();

  const rootDir = path.join(process.cwd(), "benchmarks", "luna-vs-haiku");
  const resultsDir = path.join(rootDir, "results", runName);

  // Independent judge model — must NOT be Luna or Haiku.
  const judgeModel =
    process.env.BENCHMARK_JUDGE_MODEL?.trim() || aiCfg.solModel || "gpt-6.1-sol";

  if (
    judgeModel.toLowerCase() === aiCfg.lunaModel.toLowerCase() ||
    judgeModel.toLowerCase() === aiCfg.haikuModel.toLowerCase()
  ) {
    throw new Error(
      `Judge model (${judgeModel}) must be independent from Luna (${aiCfg.lunaModel}) and Haiku (${aiCfg.haikuModel}).`,
    );
  }

  const wpmRaw = Number(process.env.ANSWER_WORDS_PER_MINUTE || "140");
  const wpm = Number.isFinite(wpmRaw) && wpmRaw >= 100 && wpmRaw <= 180 ? Math.round(wpmRaw) : 140;

  // Pricing is ONLY computed if explicitly configured via env — never guessed or fabricated.
  const lunaPricing = parseOptionalPricing(
    "LUNA_INPUT_USD_PER_1M",
    "LUNA_OUTPUT_USD_PER_1M",
  );
  const haikuPricing = parseOptionalPricing(
    "HAIKU_INPUT_USD_PER_1M",
    "HAIKU_OUTPUT_USD_PER_1M",
  );

  return {
    rootDir,
    resultsDir,
    lunaModel: aiCfg.lunaModel,
    haikuModel: aiCfg.haikuModel,
    judgeModel,
    wpm,
    candidateYears: 10,
    candidateBand: "senior",
    pricing: {
      luna: lunaPricing,
      haiku: haikuPricing,
    },
  };
}

export function estimateCostUsd(
  inputTokens: number,
  outputTokens: number,
  pricing: ModelPricing | null,
): number | null {
  if (!pricing) return null;
  return (
    (inputTokens / 1_000_000) * pricing.inputPerMillionUsd +
    (outputTokens / 1_000_000) * pricing.outputPerMillionUsd
  );
}

export function describeProviderReadiness(cfg: BenchmarkConfig) {
  const hasKeyFor = (model: string): boolean => {
    const provider = inferChatProvider(model);
    if (provider === "openai") return Boolean(process.env.OPENAI_API_KEY?.trim());
    if (provider === "anthropic") return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
    if (provider === "moonshot") {
      return Boolean(process.env.MOONSHOT_API_KEY?.trim() || process.env.KIMI_API_KEY?.trim());
    }
    if (provider === "google") {
      return Boolean(process.env.GOOGLE_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim());
    }
    return false;
  };

  return {
    luna: {
      model: cfg.lunaModel,
      provider: inferChatProvider(cfg.lunaModel),
      keyConfigured: hasKeyFor(cfg.lunaModel),
      pricingConfigured: Boolean(cfg.pricing.luna),
    },
    haiku: {
      model: cfg.haikuModel,
      provider: inferChatProvider(cfg.haikuModel),
      keyConfigured: hasKeyFor(cfg.haikuModel),
      pricingConfigured: Boolean(cfg.pricing.haiku),
    },
    judge: {
      model: cfg.judgeModel,
      provider: inferChatProvider(cfg.judgeModel),
      keyConfigured: hasKeyFor(cfg.judgeModel),
    },
  };
}

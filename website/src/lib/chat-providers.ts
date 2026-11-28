import OpenAI from "openai";

export type ChatProviderId = "openai" | "moonshot" | "anthropic" | "google";

const clientCache = new Map<ChatProviderId, OpenAI>();

export function inferChatProvider(model: string): ChatProviderId {
  const m = model.trim().toLowerCase();
  if (m.includes("kimi") || m.startsWith("moonshot-")) return "moonshot";
  if (m.includes("claude") || m.includes("sonnet")) return "anthropic";
  if (m.includes("gemini") || m.includes("argon")) return "google";
  return "openai";
}

function resolveProviderCredentials(provider: ChatProviderId): {
  apiKey: string;
  baseUrl: string;
} | null {
  switch (provider) {
    case "openai": {
      const apiKey = process.env.OPENAI_API_KEY?.trim() || "";
      if (!apiKey) return null;
      return {
        apiKey,
        baseUrl: (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, ""),
      };
    }
    case "moonshot": {
      const apiKey =
        process.env.MOONSHOT_API_KEY?.trim() || process.env.KIMI_API_KEY?.trim() || "";
      if (!apiKey) return null;
      return {
        apiKey,
        baseUrl: (process.env.MOONSHOT_BASE_URL || "https://api.moonshot.ai/v1").replace(/\/$/, ""),
      };
    }
    case "anthropic": {
      const apiKey = process.env.ANTHROPIC_API_KEY?.trim() || "";
      if (!apiKey) return null;
      return {
        apiKey,
        baseUrl: (process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com/v1").replace(
          /\/$/,
          "",
        ),
      };
    }
    case "google": {
      const apiKey =
        process.env.GOOGLE_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim() || "";
      if (!apiKey) return null;
      return {
        apiKey,
        baseUrl: (process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai").replace(
          /\/$/,
          "",
        ),
      };
    }
    default:
      return null;
  }
}

/** OpenAI-compatible client for the model's provider (falls back to default OpenAI client). */
export function getChatClientForModel(model: string): OpenAI {
  const provider = inferChatProvider(model);
  if (provider === "openai") {
    return getDefaultOpenAiClient();
  }
  const creds = resolveProviderCredentials(provider);
  if (!creds) {
    return getDefaultOpenAiClient();
  }
  const cached = clientCache.get(provider);
  if (cached) return cached;
  const client = new OpenAI({ apiKey: creds.apiKey, baseURL: creds.baseUrl });
  clientCache.set(provider, client);
  return client;
}

let defaultOpenAiClient: OpenAI | null = null;

/**
 * claude-haiku-5-5 thinks before it speaks, and those hidden tokens count
 * against max_tokens. On the spoken-length cap the request ends before any
 * answer text, which the solve fallback treats as an unusable reply.
 * Turning thinking off keeps that cap on the spoken answer.
 */
export function haikuCompletionParams(model: string): { thinking?: { type: "disabled" } } {
  if (!/haiku/i.test(model.trim())) return {};
  return { thinking: { type: "disabled" } };
}

export function getDefaultOpenAiClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("OpenAI API key is not configured");
  }
  if (!defaultOpenAiClient) {
    defaultOpenAiClient = new OpenAI({
      apiKey,
      baseURL: (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, ""),
    });
  }
  return defaultOpenAiClient;
}

export function shouldRetryWithBackupModel(
  error: unknown,
  primaryModel: string,
  backupModel: string,
): boolean {
  const primary = primaryModel.trim();
  const backup = backupModel.trim();
  if (!backup || backup === primary) return false;
  if (error instanceof OpenAI.APIError) {
    if (error.status === 429 || error.status === 408) return true;
    if (error.status != null && error.status >= 500) return true;
    if (error.status === 404 || error.status === 400) {
      return /model|not found|does not exist|unsupported|access/i.test(error.message);
    }
  }
  if (error instanceof Error && /ECONNRESET|ETIMEDOUT|fetch failed/i.test(error.message)) {
    return true;
  }
  return false;
}

import { resolveDsaCompanyStrategy } from "@/lib/dsa-company-strategy";
import {
  resolveDsaCompanyModelRoute,
  resolveInterviewRoundForModelRouting,
  resolveLldModelRoute,
  resolveProductDesignModelRoute,
} from "@/lib/dsa-model-route";
import {
  detectSolveInterviewRound,
  isTrivialVoiceFollowUp,
  looksLikeCodingDsaQuestion,
  resolveEffectiveSolveInterviewRound,
  type SolveInterviewRound,
  type SolveRoutingInput,
} from "@/lib/solve-routing";

export type StreamModelConfig = {
  /** Luna — tiny follow-ups / summarize */
  lunaModel: string;
  /** Luna 5.6 — Service DSA fallback tier */
  luna56Model: string;
  /** Terra — Service DSA fallback tier */
  terraModel: string;
  /** Haiku — behavioral primary; HR screening backup after the Luna benchmark; technical screening backup */
  haikuModel: string;
  /** Sol — product backups and product HLD primary */
  solModel: string;
  /** Kimi K3.1 Pro — product DSA code steps; LLD design/code backup */
  kimiModel: string;
  /** Claude Sonnet — primary when an LLD stage has interacting state or a real deadlock/race */
  sonnetModel: string;
  /** gpt-6.2-sol — backup when an LLD stage is genuinely hard */
  lldEscalationModel: string;
  /** @deprecated aliases — map to sol/luna for callers still passing getAiConfig() */
  model: string;
  fastModel: string;
  nanoModel: string;
};

export type SolveTaskCategory =
  | "trivial_follow_up"
  | "hr_short"
  | "summarize"
  | "behavioral"
  | "technical"
  | "dsa_standard"
  | "dsa_hard"
  | "system_design"
  | "lld"
  | "project"
  | "leadership"
  | "general";

export type StreamModelRoute = {
  model: string;
  backupModel: string;
  /** Product DSA code steps: Kimi → Sol. Service DSA is Luna 6 → Haiku (no extra tiers). */
  tertiaryBackupModel?: string;
  quaternaryBackupModel?: string;
  taskCategory: SolveTaskCategory;
  interviewRound: SolveInterviewRound;
};

export function normalizeStreamModelConfig(config: {
  model: string;
  fastModel: string;
  nanoModel: string;
  solModel?: string;
  lunaModel?: string;
  luna56Model?: string;
  terraModel?: string;
  haikuModel?: string;
  kimiModel?: string;
  sonnetModel?: string;
  lldEscalationModel?: string;
}): StreamModelConfig {
  const luna =
    config.lunaModel?.trim() ||
    config.nanoModel?.trim() ||
    config.model?.trim() ||
    "gpt-6-luna";
  const luna56 = config.luna56Model?.trim() || "gpt-5.6-luna";
  const terra = config.terraModel?.trim() || "gpt-6.1-terra";
  const haiku = config.haikuModel?.trim() || "claude-haiku-5-5";
  const sol =
    config.solModel?.trim() ||
    config.fastModel?.trim() ||
    "gpt-6.1-sol";
  const kimi = config.kimiModel?.trim() || "kimi-k3.1-pro";
  const sonnet = config.sonnetModel?.trim() || "claude-sonnet-5-5";
  const lldEscalation = config.lldEscalationModel?.trim() || "gpt-6.2-sol";
  return {
    lunaModel: luna,
    luna56Model: luna56,
    terraModel: terra,
    haikuModel: haiku,
    solModel: sol,
    kimiModel: kimi,
    sonnetModel: sonnet,
    lldEscalationModel: lldEscalation,
    model: luna,
    fastModel: sol,
    nanoModel: config.nanoModel?.trim() || luna,
  };
}

/**
 * Service-based round table. Unset company type resolves as service
 * (`resolveDsaCompanyStrategy`). `general` keeps the previous service pair.
 */
function serviceRoundModels(
  round: SolveInterviewRound,
  c: StreamModelConfig,
): { primary: string; backup: string } {
  switch (round) {
    case "technical_screening":
      return { primary: c.lunaModel, backup: c.haikuModel };
    case "sql_database":
      // Benchmark-verified primary: Luna 6 > Haiku across PostgreSQL, Microsoft SQL Server, and MySQL.
      return { primary: c.lunaModel, backup: c.haikuModel };
    case "hr_screening":
      return { primary: c.lunaModel, backup: c.haikuModel };
    case "behavioral":
      // Benchmark-verified primary (100 behavioral questions, Luna 6 vs Haiku):
      // Haiku won on STAR quality, personalization and result quality; Luna 6 is backup.
      return { primary: c.haikuModel, backup: c.lunaModel };
    case "project_deep_dive":
      // Benchmark-verified primary (20 product questions, Luna 6 vs Haiku):
      // Luna 6 won on product understanding, contribution, and factual reliability.
      return { primary: c.lunaModel, backup: c.haikuModel };
    case "leadership":
      // Benchmark-verified primary (20 leadership questions, Luna 6 vs Haiku):
      // Luna 6 won on managerial judgment, ownership, and experience fit.
      return { primary: c.lunaModel, backup: c.haikuModel };
    case "client":
      // Benchmark-verified primary (10 client questions, Luna 6 vs Haiku):
      // Luna 6 won on client communication, expectation management, and experience fit.
      return { primary: c.lunaModel, backup: c.haikuModel };
    case "hiring_manager":
      return { primary: c.haikuModel, backup: c.lunaModel };
    case "coding_dsa":
      return { primary: c.lunaModel, backup: c.haikuModel };
    case "lld":
      return { primary: c.haikuModel, backup: c.kimiModel };
    case "system_design":
      return { primary: c.terraModel, backup: c.kimiModel };
    default:
      return { primary: c.haikuModel, backup: c.terraModel };
  }
}

/**
 * Product-based round table. Rounds 5–11 keep their previous pairs.
 * Live product coding / HLD / LLD turns can still be replaced by the existing
 * discussion-stage routes in `pickRoutedStreamModel`.
 */
function productRoundModels(
  round: SolveInterviewRound,
  c: StreamModelConfig,
): { primary: string; backup: string } {
  switch (round) {
    case "hr_screening":
      return { primary: c.lunaModel, backup: c.haikuModel };
    case "technical_screening":
      return { primary: c.lunaModel, backup: c.haikuModel };
    case "sql_database":
      // Benchmark-verified primary: Luna 6 > Haiku across PostgreSQL, Microsoft SQL Server, and MySQL.
      return { primary: c.lunaModel, backup: c.haikuModel };
    case "behavioral":
      // Benchmark-verified primary (100 behavioral questions, Luna 6 vs Haiku):
      // Haiku primary, Luna 6 backup — same pair as the service table for this round only.
      return { primary: c.haikuModel, backup: c.lunaModel };
    case "coding_dsa":
      return { primary: c.kimiModel, backup: c.solModel };
    case "lld":
      return { primary: c.kimiModel, backup: c.solModel };
    case "system_design":
      return { primary: c.solModel, backup: c.solModel };
    case "project_deep_dive":
      // Same Luna 6 / Haiku pair as the service table. Other product rounds stay on their pairs.
      return { primary: c.lunaModel, backup: c.haikuModel };
    case "leadership":
      return { primary: c.lunaModel, backup: c.haikuModel };
    case "client":
      return { primary: c.lunaModel, backup: c.haikuModel };
    case "hiring_manager":
      // Same Haiku / Luna pair as the service table (hiring-manager Luna vs Haiku benchmark).
      return { primary: c.haikuModel, backup: c.lunaModel };
    default:
      return { primary: c.terraModel, backup: c.solModel };
  }
}

/** Primary + backup model IDs per live interview round and company type. */
export function modelsForInterviewRound(
  round: SolveInterviewRound,
  config: StreamModelConfig,
  companyType?: "product" | "service" | string | null,
): { primary: string; backup: string } {
  const c = normalizeStreamModelConfig(config);
  return resolveDsaCompanyStrategy(companyType) === "product"
    ? productRoundModels(round, c)
    : serviceRoundModels(round, c);
}

function inferPhasedThreadRoundFromContext(
  conversationContext: string,
): "coding_dsa" | "lld" | "system_design" | undefined {
  const firstQ = conversationContext.match(/^Q:\s*(.+?)(?:\n|$)/m)?.[1]?.trim() || "";
  if (!firstQ) return undefined;
  const round = detectSolveInterviewRound(firstQ);
  if (round === "lld" || round === "system_design" || round === "coding_dsa") return round;
  return undefined;
}

function looksLikeSummarizeRequest(question: string): boolean {
  const q = question.trim();
  if (!q || q.length > 160) return false;
  return /\b(summarize|summary|recap|to summarize|in summary|key points|main takeaways|wrap up|short version)\b/i.test(
    q,
  );
}

/** Hard DSA / debugging — used for reasoning depth, not a separate model tier. */
export function looksLikeDifficultDsaQuestion(
  question: string,
  conversationContext?: string,
): boolean {
  const q = question.trim();
  const ctx = conversationContext?.trim() || "";
  const inDsaThread = inferPhasedThreadRoundFromContext(ctx) === "coding_dsa";
  if (!looksLikeCodingDsaQuestion(q) && !inDsaThread) return false;

  if (/\b(very hard|hard difficulty|\bhard\b.*leetcode)\b/i.test(q)) return true;
  if (
    /\b(segment tree|fenwick|binary indexed|tarjan|max flow|min cost flow|bipartite matching|topological sort|strongly connected|matrix chain|traveling salesman|n-?queens|suffix array|KMP|heavy[- ]light|union find with|persistent treap|convex hull|line sweep)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (/\b(debug|fix the bug|find the bug|why (?:is|does) this fail)\b/i.test(q) && q.length > 100) {
    return true;
  }
  if (q.length > 320 && looksLikeCodingDsaQuestion(q)) return true;
  if (
    /\b(optimal|minimize|maximize)\b/i.test(q) &&
    /\b(all pairs|every path|exponential|NP|constraint|multiple constraints)\b/i.test(q)
  ) {
    return true;
  }
  return false;
}

function looksLikeShortHrScreening(question: string, round: ReturnType<typeof detectSolveInterviewRound>): boolean {
  if (round !== "hr_screening") return false;
  const q = question.trim();
  if (/^(tell me about yourself|introduce yourself)\b/i.test(q)) return true;
  return q.length > 0 && q.length <= 120;
}

export function classifySolveTaskCategory(
  options: SolveRoutingInput,
  question: string,
): SolveTaskCategory {
  if (isTrivialVoiceFollowUp(options)) return "trivial_follow_up";
  if (looksLikeSummarizeRequest(question)) return "summarize";

  const baseRound = resolveEffectiveSolveInterviewRound(question, options.conversationContext);
  const round = resolveInterviewRoundForModelRouting(question, options, baseRound);
  if (looksLikeShortHrScreening(question, round)) return "hr_short";

  if (round === "behavioral" || round === "client" || round === "hiring_manager") {
    return "behavioral";
  }
  if (round === "technical_screening" || round === "sql_database") return "technical";
  if (round === "system_design") return "system_design";
  if (round === "lld") return "lld";
  if (round === "project_deep_dive") return "project";
  if (round === "leadership") return "leadership";
  if (round === "coding_dsa") {
    return looksLikeDifficultDsaQuestion(question, options.conversationContext)
      ? "dsa_hard"
      : "dsa_standard";
  }
  if (looksLikeCodingDsaQuestion(question)) {
    return looksLikeDifficultDsaQuestion(question, options.conversationContext)
      ? "dsa_hard"
      : "dsa_standard";
  }
  return "general";
}

const LUNA_CATEGORIES: ReadonlySet<SolveTaskCategory> = new Set([
  "trivial_follow_up",
  "summarize",
]);

function resolveInterviewRoundForModels(
  question: string,
  options: SolveRoutingInput,
  taskCategory: SolveTaskCategory,
): SolveInterviewRound {
  const baseRound = resolveEffectiveSolveInterviewRound(question, options.conversationContext);
  const round = resolveInterviewRoundForModelRouting(question, options, baseRound);
  if (round !== "general") return round;
  const byTask: Partial<Record<SolveTaskCategory, SolveInterviewRound>> = {
    hr_short: "hr_screening",
    technical: "technical_screening",
    behavioral: "behavioral",
    leadership: "leadership",
    project: "project_deep_dive",
    system_design: "system_design",
    lld: "lld",
    dsa_standard: "coding_dsa",
    dsa_hard: "coding_dsa",
  };
  return byTask[taskCategory] ?? "general";
}

/**
 * Interview-round model router — primary + backup per round (see modelsForInterviewRound).
 * Luna is also used for summarize / trivial voice follow-ups. Response mode does not change the model.
 */
export function pickRoutedStreamModel(
  options: SolveRoutingInput,
  config: StreamModelConfig,
): StreamModelRoute {
  const question = options.questionText?.trim() || "";
  const normalized = normalizeStreamModelConfig(config);
  const taskCategory = classifySolveTaskCategory(options, question);

  if (LUNA_CATEGORIES.has(taskCategory)) {
    return {
      model: normalized.lunaModel,
      backupModel: normalized.lunaModel,
      taskCategory,
      interviewRound: "general",
    };
  }

  const interviewRound = resolveInterviewRoundForModels(question, options, taskCategory);
  // Service screenshots outside coding/DSA: Luna 6, Haiku backup.
  // Service coding/DSA (voice, text, and screenshot) uses that same pair from the round table.
  // Product keeps its own round routes, including product DSA discussion vs code.
  if (
    options.imageBase64 &&
    interviewRound !== "coding_dsa" &&
    resolveDsaCompanyStrategy(options.companyType) !== "product"
  ) {
    return {
      model: normalized.lunaModel,
      backupModel: normalized.haikuModel,
      taskCategory,
      interviewRound,
    };
  }
  const { primary, backup } = modelsForInterviewRound(
    interviewRound,
    normalized,
    options.companyType,
  );
  if (interviewRound === "coding_dsa") {
    const dsaModels = resolveDsaCompanyModelRoute(options, question, normalized);
    if (dsaModels) {
      return {
        model: dsaModels.primary,
        backupModel: dsaModels.backup,
        tertiaryBackupModel: dsaModels.tertiaryBackup,
        quaternaryBackupModel: dsaModels.quaternaryBackup,
        taskCategory,
        interviewRound,
      };
    }
  }
  if (interviewRound === "lld") {
    const lldModels = resolveLldModelRoute(options, question, normalized);
    return {
      model: lldModels.primary,
      backupModel: lldModels.backup,
      taskCategory,
      interviewRound,
    };
  }
  if (interviewRound === "system_design") {
    const designModels = resolveProductDesignModelRoute(
      options,
      interviewRound,
      question,
      normalized,
    );
    if (designModels) {
      return {
        model: designModels.primary,
        backupModel: designModels.backup,
        tertiaryBackupModel: designModels.tertiaryBackup,
        quaternaryBackupModel: designModels.quaternaryBackup,
        taskCategory,
        interviewRound,
      };
    }
  }
  return {
    model: primary,
    backupModel: backup,
    taskCategory,
    interviewRound,
  };
}

export function pickStreamModel(
  options: SolveRoutingInput,
  config: StreamModelConfig,
): string {
  return pickRoutedStreamModel(options, config).model;
}

export function pickStreamModelRoute(
  options: SolveRoutingInput,
  config: StreamModelConfig,
): StreamModelRoute {
  return pickRoutedStreamModel(options, config);
}

/** Values the current GPT-6 family accepts (`minimal` is rejected with 400). */
export type ReasoningEffort = "none" | "low" | "medium" | "high" | "xhigh";

export function pickReasoningEffortForTask(
  taskCategory: SolveTaskCategory,
  options?: { design?: boolean },
): ReasoningEffort {
  if (taskCategory === "dsa_hard") return "high";
  if (taskCategory === "trivial_follow_up" || taskCategory === "summarize" || taskCategory === "hr_short") {
    return "none";
  }
  // Voice/text technical screening: none for sub‑second Luna TTFT; Haiku backup on failures.
  if (taskCategory === "technical") return "none";
  if (
    taskCategory === "system_design" ||
    taskCategory === "lld" ||
    taskCategory === "dsa_standard" ||
    options?.design
  ) {
    return "medium";
  }
  if (taskCategory === "behavioral") return "none";
  if (taskCategory === "leadership" || taskCategory === "project") {
    return "low";
  }
  return "low";
}

export function readCompletionTokenUsage(usage: {
  prompt_tokens?: number;
  completion_tokens?: number;
  prompt_tokens_details?: { cached_tokens?: number };
} | null | undefined): {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
} {
  if (!usage) {
    return { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 };
  }
  return {
    inputTokens: usage.prompt_tokens ?? 0,
    outputTokens: usage.completion_tokens ?? 0,
    cachedInputTokens: usage.prompt_tokens_details?.cached_tokens ?? 0,
  };
}

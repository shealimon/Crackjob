import {
  resolveCodingInterviewTurn,
  resolveLldInterviewTurn,
  resolveSystemDesignInterviewTurn,
  type PhasedInterviewTurn,
} from "@/lib/interview-round-strategy";
import {
  classifyLldQuestionCategory,
  detectLldComplexitySignals,
  extractLldDesignContext,
  type LldModelStage,
} from "@/lib/lld-engine";
import {
  resolveDsaCompanyStrategy,
  resolveProductDsaIntent,
  type ProductDsaIntent,
} from "@/lib/dsa-company-strategy";
import {
  detectSolveInterviewRound,
  looksLikeCodingProceedSignal,
  looksLikeHldFollowUpUtterance,
  type SolveInterviewRound,
  type SolveRoutingInput,
} from "@/lib/solve-routing";

export type DsaModelIds = {
  lunaModel: string;
  luna56Model: string;
  terraModel: string;
  haikuModel: string;
  solModel: string;
  kimiModel: string;
  /** Claude Sonnet — primary when an LLD stage has interacting state or a real deadlock/race. */
  sonnetModel: string;
  /** gpt-6.2-sol — backup when an LLD stage is genuinely hard. */
  lldEscalationModel: string;
};

export type { LldModelStage };

/** Intents where this reply is expected to emit or materially rewrite fenced code. */
const CODE_INTENT: ReadonlySet<ProductDsaIntent> = new Set(["code_request", "code_question"]);

function codeIntentWithImplementationAsk(intent: ProductDsaIntent, question: string): boolean {
  if (intent !== "optimization_request" && intent !== "problem_change" && intent !== "challenge") {
    return false;
  }
  return /\b(write|implement|code|show (?:me )?the code|rewrite|update the code)\b/i.test(question);
}

function lastAnswerInContext(conversationContext: string | undefined): string {
  const ctx = conversationContext?.trim() ?? "";
  if (!ctx) return "";
  const aMatch = ctx.match(/\nA:\s*([\s\S]*)$/) ?? ctx.match(/^A:\s*([\s\S]*)$/);
  return aMatch?.[1]?.trim() ?? "";
}

/** Product continue turn: likely emits a full code fence this reply. */
export function productDsaContinueExpectsCode(
  question: string,
  conversationContext?: string,
): boolean {
  const lastA = lastAnswerInContext(conversationContext);
  if (/```[\s\S]*```/.test(lastA)) return false;
  if (
    /\b(hash\s*map|two\s*pointer|sliding\s*window|binary\s*search|bfs|dfs|dynamic\s*programming|brute\s*force|approach|algorithm|data\s*structure|O\([^)]+\))\b/i.test(
      lastA,
    ) &&
    !/\?\s*$/.test(lastA.trim())
  ) {
    return true;
  }
  if (looksLikeCodingProceedSignal(question, conversationContext)) {
    if (
      /\b(approach|algorithm|complexity|hash|map|pointer|window|recursion|iterate)\b/i.test(lastA) &&
      !/```/.test(lastA)
    ) {
      return true;
    }
  }
  return false;
}

export function productDsaTurnNeedsCodeModel(
  question: string,
  conversationContext: string | undefined,
  turn: PhasedInterviewTurn,
): boolean {
  if (turn === "first_clarify") return false;
  if (turn === "continue") {
    return productDsaContinueExpectsCode(question, conversationContext);
  }
  const intent = resolveProductDsaIntent(question, conversationContext);
  if (CODE_INTENT.has(intent)) return true;
  return codeIntentWithImplementationAsk(intent, question);
}

const PREMIUM_HLD_RE =
  /\b(trade-?offs?|bottlenecks?|high[- ]level architecture|overall architecture|system architecture|architect(?:ure)?|data (?:model|flow)|api(?:s)? design|sharding|replication|consistency model|cache layer|message queue|load balancer|deep dive|reliability|security (?:design|layer)|diagram|how (?:would|do) you scale)\b/i;

const HLD_DISCUSSION_RE =
  /\b(scope|in[- ]scope|out[- ]scope|clarif|requirements?|assumptions?|how many users|qps|rps|storage|bandwidth|growth|functional|non[- ]functional|latency target|availability target|read.?write)\b/i;

/** Product HLD: cheap for scope/requirements; Terra for architecture/trade-offs. */
export function productHldTurnNeedsPremiumModel(
  question: string,
  turn: PhasedInterviewTurn,
): boolean {
  if (turn === "first_clarify") return false;
  const q = question.trim();
  if (PREMIUM_HLD_RE.test(q)) return true;
  if (looksLikeCodingProceedSignal(q) && turn === "continue") return true;
  if (turn === "follow_up") {
    if (looksLikeHldFollowUpUtterance(q) && HLD_DISCUSSION_RE.test(q) && !PREMIUM_HLD_RE.test(q)) {
      return false;
    }
    return PREMIUM_HLD_RE.test(q);
  }
  if (turn === "continue") {
    if (HLD_DISCUSSION_RE.test(q) && q.length < 220 && !PREMIUM_HLD_RE.test(q)) return false;
    return true;
  }
  return false;
}

/**
 * LLD stage for model routing. Same step-based table for product and service companies.
 * Basic requirement clarification & entity identification stay on Luna + Haiku.
 * Class responsibilities/relationships/interfaces/workflows, patterns/SOLID/trade-offs,
 * code/modification/review, and concurrency/failure handling use Terra + Kimi.
 * Escalates to Sonnet + gpt-6.2-sol ONLY when multiple real complexity signals justify it
 * (never based on question length alone).
 */
export function classifyLldModelStage(
  question: string,
  conversationContext: string | undefined,
  turn: PhasedInterviewTurn,
): LldModelStage {
  if (turn === "first_clarify") return "requirements";
  const classification = classifyLldQuestionCategory({
    question,
    conversationContext,
    turn,
  });
  return classification.modelStage;
}

/**
 * Escalate to Sonnet + lldEscalationModel only when this reply has more than one
 * hard engineering signal (interacting state machines, deadlock, distributed locking,
 * optimistic vs pessimistic locking, concurrent race implementation, transactional
 * failure rollback + concurrency). Length alone never escalates.
 */
export function lldStageNeedsEscalation(
  question: string,
  stage: LldModelStage,
  conversationContext?: string,
): boolean {
  if (stage !== "code" && stage !== "concurrency" && stage !== "relationships" && stage !== "patterns") {
    return false;
  }
  const designContext = conversationContext?.trim()
    ? extractLldDesignContext({ question, conversationContext })
    : undefined;
  const signals = detectLldComplexitySignals(question, designContext);
  return signals.length >= 2;
}

/** LLD model pair for this stage. Both company types use this cost-optimized step table. */
export function resolveLldModelRoute(
  options: SolveRoutingInput,
  question: string,
  ids: DsaModelIds,
): DsaCompanyModelRoute {
  const turn = resolveLldInterviewTurn(question, options.conversationContext);
  const stage = classifyLldModelStage(question, options.conversationContext, turn);
  if (lldStageNeedsEscalation(question, stage, options.conversationContext)) {
    return { primary: ids.sonnetModel, backup: ids.lldEscalationModel };
  }
  if (stage === "requirements" || stage === "entities") {
    return { primary: ids.lunaModel, backup: ids.haikuModel };
  }
  return { primary: ids.terraModel, backup: ids.kimiModel };
}

function cheapOpenAiDiscussionRoute(ids: DsaModelIds): DsaCompanyModelRoute {
  return { primary: ids.lunaModel, backup: ids.luna56Model };
}

export type DsaCompanyModelRoute = {
  primary: string;
  backup: string;
  tertiaryBackup?: string;
  quaternaryBackup?: string;
};

/**
 * Company-type model override on an active coding_dsa solve only (prompts unchanged).
 * Service: no override — the interview-round table owns primary and backup.
 * Product: Luna → Luna 5.6 for clarify/discussion; Kimi → Sol on code turns.
 */
export function resolveDsaCompanyModelRoute(
  options: SolveRoutingInput,
  question: string,
  ids: DsaModelIds,
): DsaCompanyModelRoute | null {
  const strategy = resolveDsaCompanyStrategy(options.companyType);
  if (strategy === "service") return null;

  const turn = resolveCodingInterviewTurn(question, options.conversationContext);
  if (productDsaTurnNeedsCodeModel(question, options.conversationContext, turn)) {
    return { primary: ids.kimiModel, backup: ids.solModel };
  }
  return cheapOpenAiDiscussionRoute(ids);
}

/** Product HLD — cheap Luna tiers for clarify/discussion; Terra for architecture/trade-offs. LLD uses {@link resolveLldModelRoute}. */
export function resolveProductDesignModelRoute(
  options: SolveRoutingInput,
  round: "system_design",
  question: string,
  ids: DsaModelIds,
): DsaCompanyModelRoute | null {
  if (resolveDsaCompanyStrategy(options.companyType) !== "product") return null;
  if (round !== "system_design") return null;

  const turn = resolveSystemDesignInterviewTurn(question, options.conversationContext);
  if (productHldTurnNeedsPremiumModel(question, turn)) {
    return { primary: ids.terraModel, backup: ids.solModel };
  }
  return cheapOpenAiDiscussionRoute(ids);
}

/** Screenshot / fused image with no transcript: assume live coding capture for model tiering. */
export function resolveInterviewRoundForModelRouting(
  question: string,
  options: SolveRoutingInput,
  baseRound: SolveInterviewRound,
): SolveInterviewRound {
  if (baseRound !== "general") return baseRound;
  const q = question.trim();
  if (q) return baseRound;
  if (!options.imageBase64) return baseRound;

  // Combined audio+image (and screenshot) follow-ups: an active phased thread
  // in the context wins over the capture source, whatever the source is.
  const ctx = options.conversationContext?.trim();
  if (ctx) {
    const firstQ = ctx.match(/^Q:\s*(.+?)(?:\n|$)/m)?.[1]?.trim() || "";
    if (firstQ) {
      const fromFirst = detectSolveInterviewRound(firstQ);
      if (fromFirst === "coding_dsa" || fromFirst === "lld" || fromFirst === "system_design") {
        return fromFirst;
      }
    }
  }
  // Voice-labelled image with no transcript and no thread: only Service DSA
  // assumes a coding capture (so image answers stay on Luna like audio/text);
  // other company types keep today's general routing.
  if (options.source === "voice" && options.companyType !== "service") return baseRound;
  return "coding_dsa";
}

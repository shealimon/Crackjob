import { shouldRetryWithBackupModel } from "@/lib/chat-providers";
import {
  getInterviewAnswerDeliveryMode,
  looksLikeCodingDsaQuestion,
  looksLikeLldQuestion,
  looksLikeSystemDesignQuestion,
  type InterviewAnswerDeliveryMode,
  type SolveInterviewRound,
} from "@/lib/solve-routing";

/**
 * Selected-only interview instructions.
 * Live requests already carry resume text, recent Q&A, and the question in the
 * user message. This module adds only the common core, the active round, the
 * active model's adapter, and the question's response mode.
 * Provider prompt-cache breakpoints are not set here; the chat integration does
 * not send cache_control.
 */

export const INTERVIEW_PROMPT_ROUNDS = [
  "hr_screening",
  "technical_screening",
  "sql_database",
  "coding_dsa",
  "project_deep_dive",
  "lld",
  "system_design",
  "behavioral",
  "leadership",
  "client",
  "hiring_manager",
] as const satisfies readonly SolveInterviewRound[];

export type InterviewPromptRound = (typeof INTERVIEW_PROMPT_ROUNDS)[number];

export type PromptModelKey = "luna" | "sol" | "sonnet" | "haiku" | "kimi";

const PROMPT_MODULES_MARK =
  "\n\nINTERVIEW PROMPT MODULES (internal — never read these labels aloud):\n";

const COMMON_CORE = `Answer as the candidate, in first person, using only experience and facts that appear in the user message. Do not invent employers, projects, technologies, metrics, achievements, or personal logistics.
Use natural conversational language you could say aloud. Every answer: use we when explaining how something works or when the work is a team's. Use I when the work is the candidate's own. Do not say you. No scripted or stiff phrasing, no "Certainly", no closing summary, and no restating the question.
Stay concise unless this question needs deeper reasoning. Follow the response mode below and stay consistent with the conversation.
THIS-TURN rules in the user message win when they limit length or which stage to speak on this turn.`;

const ROUND_PROMPTS: Record<InterviewPromptRound, string> = {
  hr_screening: `HR screening. Direct answer, then one fact from the background when it helps. Do not recite the whole resume. Do not invent pay, notice, or a joining date.`,
  technical_screening: `Technical screening. Precise mechanism in plain speech, then stop. Do not turn a fundamentals question into a system-design interview.`,
  sql_database: `SQL and databases. Answer this question accurately in the selected engine's dialect and real engine behaviour — handle ties, NULLs, boundaries, and performance trade-offs cleanly. Do not invent syntax, engine behaviour, or personal projects.`,
  coding_dsa: `Coding / DSA. Follow the THIS-TURN stage cap. Do not invent constraints the interviewer did not state.`,
  project_deep_dive: `Project deep dive. Pick one real project and one real module from the background and answer on that work, including a design, deployment, or team size the background does not spell out. When they ask how many members, give one team size. This overrides the line above about not inventing technologies. Never say the background is missing the story or that a headcount is unverified. No invented employer, revenue, or percent. Follow-ups stay on the same project.`,
  lld: `LLD. Answer only the exact question asked against the established LLD design context — requirements, entities, responsibilities, relationships, interfaces, SOLID/patterns only when justified, workflows, concurrency/failures, or working implementation-quality code in the Settings language. Do not dump every pattern you know. Do not restart the design on a follow-up. Never simulate interviewer dialogue or hiring ratings, and never claim thread safety, transactionality, or idempotency unless the code actually implements it.`,
  system_design: `System design. One step this turn. do not jump to a final diagram before requirements and rough scale are clear.`,
  behavioral: `Behavioral. One spoken story: what you did, then the result. Do not announce a framework name. Do not invent a company, metric, or incident — no line that a story is missing, no disclaimer, no coaching instead of the answer.`,
  leadership: `Leadership. Match the ask. A past example is one real situation, decision, actions, and outcome. A hypothetical is the practical approach for the candidate's actual role — do not invent an incident or reuse one story for every question. Do not invent a team, title, or direct reports.`,
  client: `Client round. Their concern, then the practical implication. No internal implementation dump unless they ask.`,
  hiring_manager: `Hiring manager. Answer this question: product judgment, ownership, or role fit. Use one fact from the background only when it is the same situation. Do not add a strength the question did not ask for. No buzzword close.`,
};

const GENERAL_ROUND = `The question does not sit clearly in one round. Infer the shape from the question and the screen. Answer only that ask. Do not apply every round's structure.`;

const MODEL_ADAPTERS: Record<PromptModelKey, string> = {
  luna: `Delivery: obey the response mode literally. Prefer the shortest complete answer the mode allows. Do not add sections the mode did not ask for.`,
  sol: `Delivery: Follow the mode structure in order, then stop. In direct mode, do not show step-by-step scratch work. In discussion mode, stop at the stage this turn allows.`,
  sonnet: `Delivery: sound like speech. No headings and no preamble. Do not add a closing recap.`,
  haiku: `Delivery: say it, do not write a paragraph to be read aloud. The first line is the answer. Never say what the question is or that you will answer it. Length is the THIS-TURN ANSWER LENGTH already chosen for this question: aim at the middle of that spoken range and treat its maximum as a hard ceiling for the spoken words. On behavioral story asks: one continuous answer (~100–180 words), with an ownership line, three I-led action moves, and a finished result plus lesson — never stop mid-thought. If a DIRECT-ANSWER ILLUSTRATIVE EXAMPLE is required, write that one fence after the speech, finish the example, and close the fence. Do not add a second code fence or another section.`,
  kimi: `Delivery: follow the mode's stage order. If this turn includes code, use one fenced block with short in-code comments. Do not wrap the answer in a planning monologue.`,
};

const DIRECT_MODE = `RESPONSE MODE: DIRECT.
Answer the interviewer immediately. Do not explain internal reasoning step by step. Keep it natural, concise, and speakable. Add one practical example only when it helps. Do not ask a clarification question unless the interview cannot continue without it.`;

const DISCUSSION_BASE = `RESPONSE MODE: DISCUSSION.
Be progressive and concise. Every answer: use we when explaining how something works or when the work is a team's. Use I when the work is the candidate's own. Do not say you. A small follow-up gets only that follow-up. Do not deliver the whole interview in one reply. If a THIS-TURN OUTPUT CAP limits this turn to one stage, obey it.`;

const SERVICE_CODING_DIRECT_SHAPE = `Service coding/DSA: one complete interview-ready reply in this turn under the six step headings from the THIS-TURN service-based DSA blocks in the user message — Step 1: Approach / Logic, Step 2: Optimized / Brute Force Code (Approach Type label line directly before the code), Step 3: Dry Run, Step 4: Time and Space Complexity, Step 5: Edge Cases, Step 6: Final Output. Those headings are required for this round and override any "no headings", "no sections", or "one code fence" delivery line above. Optimized solution by default; brute force only when the interviewer explicitly asks for it. When they explicitly ask for both brute force and optimized, Step 2 holds two code fences — brute force first, then optimized, each under its own Approach Type label — and the "do not add a second code fence" delivery line above does not apply. Do not restate the question, and do not hold back to clarify-only.`;

const DISCUSSION_SHAPE: Partial<Record<SolveInterviewRound, string>> = {
  coding_dsa: `Coding discussion, in order, stopping where this turn's cap stops you: understand the problem, clarify constraints that change the solution, explain the approach, mention brute force and the optimization when relevant, write readable code, add short comments that sound like thinking aloud, dry-run one example, then correctness and complexity.`,
  project_deep_dive: `Product discussion: one real project and module from the background, then the decision or deployment they asked about. If that detail is not written, still tell it there. Never say it is missing. Continue the same product on follow-ups.`,
  lld: `LLD discussion: stay strictly consistent with confirmed requirements, established classes/interfaces, and existing code. Answer only the current ask (conceptual reasoning or working code in the Settings language). Use design patterns only when justified. Do not substitute pseudocode, and verify that concurrency, transaction, and idempotency claims match the actual code.`,
  system_design: `System-design discussion: functional and non-functional requirements, scale assumptions when needed, then architecture, APIs, data model, bottlenecks, reliability, and trade-offs. Do not open with the final diagram.`,
  leadership: `Leadership discussion: a hypothetical gets the approach for this role; a past ask gets one example with the decision and the outcome. Stay inside the authority the background supports. Do not fabricate the example.`,
};

const REASONING_RE =
  /\b(trade-?offs?|design an?\b|system design|architecture|step by step|brute force|optimi[sz]e|how would you (?:solve|design|approach)|explain your reasoning|why (?:did|would) you (?:choose|pick)|failure modes|bottleneck|class diagram|dry run|walk me through (?:how|your approach|the (?:solution|design)))\b/i;

export function promptModelKey(modelId: string): PromptModelKey | null {
  const id = modelId.trim().toLowerCase();
  if (!id) return null;
  if (id.includes("gemini") || id.includes("argon")) return null;
  if (id.includes("kimi")) return "kimi";
  if (id.includes("haiku")) return "haiku";
  if (id.includes("claude") || id.includes("sonnet")) return "sonnet";
  if (id.includes("luna")) return "luna";
  if (id.includes("sol")) return "sol";
  return null;
}

export function roundPromptFor(round: SolveInterviewRound): string {
  if (round in ROUND_PROMPTS) return ROUND_PROMPTS[round as InterviewPromptRound];
  return GENERAL_ROUND;
}

export function adapterForModel(modelId: string): string {
  const key = promptModelKey(modelId);
  if (!key) return "";
  return MODEL_ADAPTERS[key];
}

export function looksLikeSimpleFactualQuestion(question: string): boolean {
  const q = question.trim();
  if (!q) return false;
  if (REASONING_RE.test(q)) return false;
  if (/\b(time complexity|space complexity|big-?o)\b/i.test(q) && q.length < 180) return true;
  if (
    /\b(notice period|expected salary|current ctc|years of experience|how many years)\b/i.test(q) &&
    q.length < 180
  ) {
    return true;
  }
  if (
    /^(what is|what's|define)\b/i.test(q) &&
    q.length < 140 &&
    !looksLikeCodingDsaQuestion(q) &&
    !looksLikeSystemDesignQuestion(q) &&
    !looksLikeLldQuestion(q)
  ) {
    return true;
  }
  return false;
}

export function looksLikeReasoningQuestion(question: string): boolean {
  const q = question.trim();
  if (!q || looksLikeSimpleFactualQuestion(q)) return false;
  return REASONING_RE.test(q);
}

/** Service companies: direct full answers except phased HLD/LLD greenfield design. */
function serviceDefaultResponseMode(
  question: string,
  round: SolveInterviewRound,
): InterviewAnswerDeliveryMode {
  if (round === "system_design" || round === "lld") {
    return getInterviewAnswerDeliveryMode(round);
  }
  if (round === "hr_screening" && looksLikeReasoningQuestion(question)) {
    return "discussion";
  }
  return "direct";
}

/** Round default, overridden when this question is clearly factual or needs reasoning. */
export function resolveQuestionResponseMode(
  question: string,
  round: SolveInterviewRound,
  companyType?: "product" | "service" | string | null,
): InterviewAnswerDeliveryMode {
  // Database answers are one complete reply. Optimization and design wording
  // must not switch this round into a multi-turn workshop.
  if (round === "sql_database") return "direct";
  if (companyType === "service") {
    return serviceDefaultResponseMode(question, round);
  }
  if (looksLikeSimpleFactualQuestion(question)) return "direct";
  if (looksLikeReasoningQuestion(question)) return "discussion";
  return getInterviewAnswerDeliveryMode(round);
}

export function responseModeBlock(
  mode: InterviewAnswerDeliveryMode,
  round: SolveInterviewRound,
  companyType?: "product" | "service" | string | null,
  question?: string,
): string {
  if (mode === "direct") {
    if (
      companyType === "service" &&
      round === "coding_dsa" &&
      question &&
      looksLikeCodingDsaQuestion(question) &&
      !looksLikeSimpleFactualQuestion(question)
    ) {
      return `${DIRECT_MODE}\n${SERVICE_CODING_DIRECT_SHAPE}`;
    }
    return DIRECT_MODE;
  }
  const shape =
    DISCUSSION_SHAPE[round] ??
    "Explain the reasoning this question needs, then stop. Do not open a multi-step workshop unless they asked for one.";
  return `${DISCUSSION_BASE}\n${shape}`;
}

export type PromptModuleContext = {
  question: string;
  round: SolveInterviewRound;
  model: string;
  companyType?: "product" | "service" | string | null;
};

/** Common core + one round + one adapter + one mode. No other rounds or adapters. */
export function composeInterviewGuidance(input: PromptModuleContext): string {
  const mode = resolveQuestionResponseMode(input.question, input.round, input.companyType);
  const adapter = adapterForModel(input.model);
  return [
    COMMON_CORE,
    roundPromptFor(input.round),
    adapter,
    responseModeBlock(mode, input.round, input.companyType, input.question),
  ]
    .filter((part) => part.trim().length > 0)
    .join("\n\n");
}

type TextMessage = { role: string; content?: unknown };

/** Stamp the selected model adapter onto the system message. User content is unchanged. */
export function applyModelPromptModules<T extends TextMessage>(
  messages: readonly T[],
  model: string,
  meta: {
    question: string;
    round: SolveInterviewRound;
    companyType?: "product" | "service" | string | null;
  },
): T[] {
  const guidance = composeInterviewGuidance({ ...meta, model });
  return messages.map((message) => {
    if (message.role !== "system" || typeof message.content !== "string") return { ...message };
    const base = message.content.split(PROMPT_MODULES_MARK)[0].replace(/\s+$/, "");
    return { ...message, content: `${base}${PROMPT_MODULES_MARK}${guidance}` };
  });
}

/**
 * Deterministic trim for long threads. Keeps the latest turns and the wording
 * of earlier questions. Does not call a model and does not invent answers.
 */
export function compactConversationContext(
  raw: string | undefined,
  options?: { maxChars?: number; keepTurns?: number },
): string {
  const text = raw?.trim() ?? "";
  if (!text) return "";
  const maxChars = options?.maxChars ?? 4500;
  if (text.length <= maxChars) return text;

  const keep = options?.keepTurns ?? 4;
  const parts = text.split(/\n(?=Q:\s)/);
  if (parts.length <= 1) return text.slice(text.length - maxChars);

  const recent = parts.slice(-keep);
  const olderQuestions = parts
    .slice(0, -keep)
    .map((part) => part.match(/^Q:\s*(.+)/)?.[1]?.split("\n")[0]?.trim() ?? "")
    .filter((q) => q.length > 0)
    .slice(-8);
  const note = olderQuestions.length
    ? `Earlier questions (consistency only — do not invent what was answered): ${olderQuestions.join(" | ")}`
    : "";
  let body = [...(note ? [note] : []), ...recent].join("\n");
  if (body.length > maxChars) body = body.slice(body.length - maxChars);
  return body;
}

/** Empty, punctuation-only, or a short provider refusal. A real short answer is usable. */
export function isUnusableModelAnswer(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (/^[\s\p{P}]+$/u.test(trimmed)) return true;
  if (
    trimmed.length <= 280 &&
    /^(i(?:'| a)?m sorry|sorry,|i cannot|i can't|i am unable|as an ai|as a language model)\b/i.test(
      trimmed,
    )
  ) {
    return true;
  }
  return false;
}

export function shouldFallbackToBackup(input: {
  primaryModel: string;
  backupModel: string;
  alreadyUsedBackup: boolean;
  httpError?: unknown;
  answerText?: string;
}): boolean {
  if (input.alreadyUsedBackup) return false;
  const primary = input.primaryModel.trim();
  const backup = input.backupModel.trim();
  if (!backup || backup === primary) return false;
  if (input.httpError !== undefined) {
    return shouldRetryWithBackupModel(input.httpError, primary, backup);
  }
  if (input.answerText !== undefined) return isUnusableModelAnswer(input.answerText);
  return false;
}

export function buildLayeredInterviewPrompt(input: {
  round: SolveInterviewRound;
  model: string;
  question: string;
  candidateContext?: string;
  conversationContext?: string;
}): string {
  const guidance = composeInterviewGuidance({
    round: input.round,
    model: input.model,
    question: input.question,
  });
  const candidate = input.candidateContext?.trim() ?? "";
  const history = compactConversationContext(input.conversationContext);
  return [
    guidance,
    candidate ? `CANDIDATE CONTEXT:\n${candidate}` : "",
    history ? `RECENT CONVERSATION:\n${history}` : "",
    `CURRENT QUESTION:\n${input.question.trim()}`,
  ]
    .filter((part) => part.length > 0)
    .join("\n\n");
}

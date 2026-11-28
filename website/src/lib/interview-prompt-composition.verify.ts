/**
 * Run: npx tsx src/lib/interview-prompt-composition.verify.ts
 */
import OpenAI from "openai";
import { haikuCompletionParams, shouldRetryWithBackupModel } from "./chat-providers";
import {
  INTERVIEW_PROMPT_ROUNDS,
  adapterForModel,
  applyModelPromptModules,
  buildLayeredInterviewPrompt,
  compactConversationContext,
  composeInterviewGuidance,
  isUnusableModelAnswer,
  promptModelKey,
  resolveQuestionResponseMode,
  roundPromptFor,
  shouldFallbackToBackup,
} from "./interview-prompt-composition";
import { modelsForInterviewRound } from "./model-router";
import { ROUTE_MODELS } from "./model-router.verify-fixtures";
import { getInterviewAnswerDeliveryMode, type SolveInterviewRound } from "./solve-routing";

function assert(c: unknown, msg: string): asserts c {
  if (!c) throw new Error(msg);
}

const ROUND_MARK: Record<(typeof INTERVIEW_PROMPT_ROUNDS)[number], string> = {
  hr_screening: "Do not recite the whole resume.",
  technical_screening: "Do not turn a fundamentals question into a system-design interview.",
  sql_database: "Do not invent syntax, engine behaviour, or personal projects.",
  coding_dsa: "Do not invent constraints the interviewer did not state.",
  project_deep_dive: "Follow-ups stay on the same project.",
  lld: "Do not dump every pattern you know.",
  system_design: "do not jump to a final diagram before requirements",
  behavioral: "Do not announce a framework name.",
  leadership: "Do not invent a team, title, or direct reports.",
  client: "No internal implementation dump unless they ask.",
  hiring_manager: "No buzzword close.",
};

const ADAPTER_MARK = {
  luna: "Prefer the shortest complete answer the mode allows.",
  sol: "Follow the mode structure in order, then stop.",
  sonnet: "No headings and no preamble.",
  haiku: "treat its maximum as a hard ceiling",
  kimi: "use one fenced block with short in-code comments.",
} as const;

const MODEL_BY_KEY = {
  luna: ROUTE_MODELS.lunaModel,
  sol: ROUTE_MODELS.solModel,
  sonnet: "claude-sonnet-5-5",
  haiku: ROUTE_MODELS.haikuModel,
  kimi: ROUTE_MODELS.kimiModel,
} as const;

assert(INTERVIEW_PROMPT_ROUNDS.length === 11, "11 interview rounds");
const seen = new Set<string>();
for (const round of INTERVIEW_PROMPT_ROUNDS) {
  const prompt = roundPromptFor(round);
  assert(prompt.trim().length > 40, `${round} has a prompt`);
  assert(!seen.has(prompt), `${round} prompt is distinct`);
  seen.add(prompt);
  assert(prompt.includes(ROUND_MARK[round]), `${round} mark`);
}

for (const key of Object.keys(ADAPTER_MARK) as Array<keyof typeof ADAPTER_MARK>) {
  const text = adapterForModel(MODEL_BY_KEY[key]);
  assert(text.includes(ADAPTER_MARK[key]), `${key} adapter`);
  assert(promptModelKey(MODEL_BY_KEY[key]) === key, `${key} model key`);
}

const defaults: Array<[SolveInterviewRound, string, "direct" | "discussion"]> = [
  ["hr_screening", "Tell me about yourself", "direct"],
  ["technical_screening", "What is the difference between TCP and UDP?", "direct"],
  ["sql_database", "What is a clustered index?", "direct"],
  [
    "coding_dsa",
    "Given an array of integers and a target return the indices of two numbers whose sum equals the target.",
    "discussion",
  ],
  ["project_deep_dive", "Tell me about your current project", "discussion"],
  ["lld", "Design a parking lot and its classes", "discussion"],
  ["system_design", "Design a URL shortener at global scale", "discussion"],
  ["behavioral", "Tell me about a time you missed a deadline", "direct"],
  ["leadership", "How did you handle conflict with a stakeholder?", "discussion"],
  ["client", "The client reports the delivery date is at risk. What do you tell them?", "direct"],
  ["hiring_manager", "Why should we hire you for this role?", "direct"],
];

for (const [round, question, mode] of defaults) {
  assert(getInterviewAnswerDeliveryMode(round) === mode, `${round} default mode ${mode}`);
  assert(resolveQuestionResponseMode(question, round) === mode, `${round} question keeps ${mode}`);
}

assert(
  resolveQuestionResponseMode("What is the time complexity?", "coding_dsa") === "direct",
  "DSA complexity follow-up switches to direct",
);
assert(
  resolveQuestionResponseMode(
    "Why are you leaving your current company? Explain the trade-offs you considered.",
    "hr_screening",
  ) === "discussion",
  "HR trade-off question switches to discussion",
);
assert(
  resolveQuestionResponseMode("What is your notice period?", "hr_screening") === "direct",
  "HR notice stays direct",
);

const hrLuna = composeInterviewGuidance({
  round: "hr_screening",
  model: ROUTE_MODELS.lunaModel,
  question: "Tell me about yourself",
});
assert(hrLuna.includes(ROUND_MARK.hr_screening), "selected HR prompt");
assert(hrLuna.includes(ADAPTER_MARK.luna), "selected Luna adapter");
assert(hrLuna.includes("RESPONSE MODE: DIRECT."), "HR intro mode");
assert(!hrLuna.includes("RESPONSE MODE: DISCUSSION."), "direct block only");
for (const round of INTERVIEW_PROMPT_ROUNDS) {
  if (round === "hr_screening") continue;
  assert(!hrLuna.includes(ROUND_MARK[round]), `HR prompt excludes ${round}`);
}
for (const key of ["sol", "sonnet", "haiku", "kimi"] as const) {
  assert(!hrLuna.includes(ADAPTER_MARK[key]), `HR prompt excludes ${key} adapter`);
}

const dsaKimi = composeInterviewGuidance({
  round: "coding_dsa",
  model: ROUTE_MODELS.kimiModel,
  question:
    "Given an array of integers and a target return the indices of two numbers whose sum equals the target.",
});
assert(dsaKimi.includes(ADAPTER_MARK.kimi), "DSA uses Kimi adapter");
assert(dsaKimi.includes("Coding discussion, in order"), "DSA discussion shape");
assert(!dsaKimi.includes("Continue the same project on follow-ups."), "DSA excludes project discussion");
assert(!dsaKimi.includes(ADAPTER_MARK.sol), "DSA excludes Sol adapter");

const complexity = composeInterviewGuidance({
  round: "coding_dsa",
  model: ROUTE_MODELS.kimiModel,
  question: "What is the time complexity?",
});
assert(complexity.includes("RESPONSE MODE: DIRECT."), "complexity is direct");
assert(!complexity.includes("Coding discussion, in order"), "complexity omits the full coding workshop");

const layered = buildLayeredInterviewPrompt({
  round: "project_deep_dive",
  model: ROUTE_MODELS.solModel,
  question: "What database did you use?",
  candidateContext: "Built the billing service at Northwind. PostgreSQL.",
  conversationContext: "Q: What did you own?\nA: I owned billing.",
});
assert(layered.includes("Northwind"), "provided employer is kept");
assert(layered.includes("PostgreSQL"), "provided technology is kept");
assert(layered.includes("CURRENT QUESTION:\nWhat database did you use?"), "current question included");
assert(layered.includes("I owned billing."), "recent conversation included");
assert(layered.includes(ROUND_MARK.project_deep_dive), "project round only");
assert(!layered.includes(ROUND_MARK.coding_dsa), "layered prompt excludes DSA");
assert(!/Acme Corp|I worked at Google|10 years at/i.test(layered), "no fabricated career facts");

const bare = composeInterviewGuidance({
  round: "behavioral",
  model: ROUTE_MODELS.terraModel,
  question: "Tell me about a time you missed a deadline",
});
assert(!/Northwind|Acme|Google/i.test(bare), "guidance does not invent a candidate");

const baseMessages = [
  { role: "system" as const, content: "BASE SYSTEM" },
  {
    role: "user" as const,
    content: "Question:\nWhat is your notice period?\n\nQ: Tell me about yourself\nA: I build billing.",
  },
];
const meta = { question: "What is your notice period?", round: "hr_screening" as const };
const primaryMessages = applyModelPromptModules(baseMessages, ROUTE_MODELS.lunaModel, meta);
const backupMessages = applyModelPromptModules(baseMessages, ROUTE_MODELS.solModel, meta);
assert(primaryMessages[1]?.content === backupMessages[1]?.content, "fallback keeps the user message");
assert(
  String(primaryMessages[1]?.content).includes("What is your notice period?"),
  "fallback keeps the question",
);
assert(
  String(primaryMessages[1]?.content).includes("I build billing."),
  "fallback keeps conversation",
);
const primarySystem = String(primaryMessages[0]?.content);
const backupSystem = String(backupMessages[0]?.content);
assert(primarySystem.includes("RESPONSE MODE: DIRECT."), "primary keeps direct mode");
assert(backupSystem.includes("RESPONSE MODE: DIRECT."), "backup keeps direct mode");
assert(primarySystem.includes(ADAPTER_MARK.luna), "primary adapter");
assert(backupSystem.includes(ADAPTER_MARK.sol), "backup adapter");
assert(!backupSystem.includes(ADAPTER_MARK.luna), "backup does not keep the primary adapter");
assert(primarySystem.startsWith("BASE SYSTEM"), "base system preserved");

const turns = Array.from(
  { length: 8 },
  (_, i) => `Q: Older topic ${i}\nA: answer-${i}${" word".repeat(180)}`,
).join("\n");
const compact = compactConversationContext(turns, { maxChars: 4500, keepTurns: 4 });
assert(compact.length <= 4500, "long conversation is compacted");
assert(!compact.includes("answer-0"), "oldest answer is not copied in full");
assert(compact.includes("answer-7"), "latest answer is kept");
assert(compact.includes("Earlier questions"), "older questions are listed without their answers");
assert(compact.includes("Older topic 0"), "older question wording is kept");
assert(
  compactConversationContext("Q: Short\nA: Still short.") === "Q: Short\nA: Still short.",
  "short thread unchanged",
);

assert(!isUnusableModelAnswer("Two weeks."), "a real short answer is usable");
assert(isUnusableModelAnswer("   "), "blank answer is unusable");
assert(isUnusableModelAnswer("I cannot help with that."), "refusal is unusable");
assert(
  !shouldFallbackToBackup({
    primaryModel: "primary",
    backupModel: "backup",
    alreadyUsedBackup: false,
    answerText: "I am a backend engineer and I build billing APIs.",
  }),
  "backup is not used after a usable answer",
);
assert(
  shouldFallbackToBackup({
    primaryModel: "primary",
    backupModel: "backup",
    alreadyUsedBackup: false,
    answerText: "",
  }),
  "backup is used after an empty answer",
);
assert(
  shouldFallbackToBackup({
    primaryModel: "primary",
    backupModel: "backup",
    alreadyUsedBackup: false,
    answerText: "I cannot help with that.",
  }),
  "backup is used after an invalid refusal",
);
assert(
  !shouldFallbackToBackup({
    primaryModel: "primary",
    backupModel: "backup",
    alreadyUsedBackup: true,
    answerText: "",
  }),
  "backup is not called twice",
);
assert(
  !shouldFallbackToBackup({
    primaryModel: "same",
    backupModel: "same",
    alreadyUsedBackup: false,
    answerText: "",
  }),
  "no backup when primary and backup are the same model",
);

const rateLimit = new OpenAI.APIError(429, { message: "rate limit exceeded" }, "rate limit exceeded", undefined);
const timeout = new OpenAI.APIError(408, { message: "request timeout" }, "request timeout", undefined);
const server = new OpenAI.APIError(500, { message: "upstream error" }, "upstream error", undefined);
const missing = new OpenAI.APIError(404, { message: "model not found" }, "model not found", undefined);
const badRequest = new OpenAI.APIError(400, { message: "invalid parameter" }, "invalid parameter", undefined);
const timedOut = new Error("connect ETIMEDOUT 1.2.3.4");
assert(shouldRetryWithBackupModel(rateLimit, "primary", "backup"), "rate limit retries");
assert(shouldRetryWithBackupModel(timeout, "primary", "backup"), "timeout retries");
assert(shouldRetryWithBackupModel(server, "primary", "backup"), "server error retries");
assert(shouldRetryWithBackupModel(missing, "primary", "backup"), "missing model retries");
assert(shouldRetryWithBackupModel(timedOut, "primary", "backup"), "connection timeout retries");
assert(!shouldRetryWithBackupModel(badRequest, "primary", "backup"), "unrelated 400 does not retry");
assert(
  !shouldRetryWithBackupModel(new Error("the answer looks wrong"), "primary", "backup"),
  "a disliked answer is not an API failure",
);
for (const error of [rateLimit, timeout, server, missing, timedOut]) {
  assert(
    shouldFallbackToBackup({
      primaryModel: "primary",
      backupModel: "backup",
      alreadyUsedBackup: false,
      httpError: error,
    }),
    "configured failure uses the backup",
  );
}

assert(promptModelKey("gemini-4-argon") === null, "Gemini 4 Argon has no adapter");
assert(promptModelKey("gemini-2.5-pro") === null, "Gemini has no adapter");
const configured = JSON.stringify({
  rounds: INTERVIEW_PROMPT_ROUNDS.map((round) => roundPromptFor(round)),
  adapters: Object.values(MODEL_BY_KEY).map((model) => adapterForModel(model)),
});
assert(!/\bgemini\b|\bargon\b/i.test(configured), "prompt text does not add Gemini");
for (const round of INTERVIEW_PROMPT_ROUNDS) {
  const route = modelsForInterviewRound(round, ROUTE_MODELS, "product");
  assert(!/gemini|argon/i.test(`${route.primary} ${route.backup}`), `${round} route has no Gemini`);
  const configuredModels: string[] = [
    ROUTE_MODELS.lunaModel,
    ROUTE_MODELS.luna56Model,
    ROUTE_MODELS.terraModel,
    ROUTE_MODELS.haikuModel,
    ROUTE_MODELS.solModel,
    ROUTE_MODELS.kimiModel,
  ];
  assert(configuredModels.includes(route.primary), `${round} primary is a configured model`);
}

assert(
  haikuCompletionParams("claude-haiku-5-5").thinking?.type === "disabled",
  "Haiku completion leaves the spoken token cap for the answer",
);
assert(haikuCompletionParams("gpt-6-luna").thinking === undefined, "Luna completion params stay empty");

console.log("interview-prompt-composition.verify: all checks passed");

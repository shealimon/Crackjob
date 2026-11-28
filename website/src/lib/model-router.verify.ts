/**
 * Run: npx tsx src/lib/model-router.verify.ts
 */
import {
  classifySolveTaskCategory,
  looksLikeDifficultDsaQuestion,
  modelsForInterviewRound,
  pickReasoningEffortForTask,
  pickRoutedStreamModel,
} from "./model-router";
import { ROUTE_MODELS } from "./model-router.verify-fixtures";

function assert(c: unknown, msg: string): asserts c {
  if (!c) throw new Error(msg);
}

const { lunaModel, luna56Model, terraModel, haikuModel, solModel, kimiModel } = ROUTE_MODELS;

const TWO_SUM =
  "Given an array of integers and a target return the indices of two numbers whose sum equals the target.";

assert(
  pickRoutedStreamModel(
    { source: "screenshot", questionText: TWO_SUM, companyType: "service" },
    ROUTE_MODELS,
  ).model === lunaModel &&
    pickRoutedStreamModel(
      { source: "screenshot", questionText: TWO_SUM, companyType: "service" },
      ROUTE_MODELS,
    ).backupModel === haikuModel,
  "service screenshot DSA → Luna 6 + Haiku",
);
assert(
  pickRoutedStreamModel(
    { source: "screenshot", questionText: TWO_SUM, companyType: "product" },
    ROUTE_MODELS,
  ).model === lunaModel,
  "product screenshot DSA → Luna",
);
assert(
  pickRoutedStreamModel(
    { source: "voice", questionText: TWO_SUM, companyType: "service" },
    ROUTE_MODELS,
  ).model === lunaModel &&
    pickRoutedStreamModel(
      { source: "voice", questionText: TWO_SUM, companyType: "service" },
      ROUTE_MODELS,
    ).backupModel === haikuModel,
  "service voice DSA → Luna 6 + Haiku",
);
assert(
  pickRoutedStreamModel(
    { source: "voice", questionText: TWO_SUM, companyType: "product" },
    ROUTE_MODELS,
  ).model === lunaModel,
  "product voice DSA opening → Luna",
);
assert(
  pickRoutedStreamModel(
    { source: "voice", questionText: "Tell me about yourself" },
    ROUTE_MODELS,
  ).model === lunaModel,
  "HR intro (service default) → Luna",
);
assert(
  pickRoutedStreamModel(
    {
      source: "voice",
      questionText: "can you summarize",
      conversationContext: "Q: What is TCP?\nA: TCP is reliable…",
    },
    ROUTE_MODELS,
  ).model === lunaModel,
  "summarize follow-up → Luna",
);
assert(
  pickRoutedStreamModel(
    {
      source: "voice",
      questionText: "Tell me about a time you missed a deadline",
    },
    ROUTE_MODELS,
  ).model === haikuModel,
  "behavioral (service default) → Haiku",
);
const behavioralShot = pickRoutedStreamModel(
  {
    source: "screenshot",
    questionText: "Tell me about a time you missed a deadline",
    imageBase64: "fake",
    companyType: "service",
  },
  ROUTE_MODELS,
);
assert(
  behavioralShot.model === lunaModel &&
    behavioralShot.backupModel === haikuModel &&
    behavioralShot.interviewRound === "behavioral",
  "behavioral screenshot → Luna 6 + Haiku",
);
const behavioralShotProduct = pickRoutedStreamModel(
  {
    source: "screenshot",
    questionText: "Tell me about a time you missed a deadline",
    imageBase64: "fake",
    companyType: "product",
  },
  ROUTE_MODELS,
);
assert(
  behavioralShotProduct.model === haikuModel && behavioralShotProduct.backupModel === lunaModel,
  "product behavioral screenshot stays Haiku + Luna",
);
assert(
  pickRoutedStreamModel(
    { source: "text", questionText: "What is the difference between TCP and UDP?" },
    ROUTE_MODELS,
  ).model === lunaModel,
  "technical screening → Luna",
);

const hardDsa =
  "Hard: Given a weighted graph find the minimum cost max flow between s and t with capacity constraints on every edge.";
assert(looksLikeDifficultDsaQuestion(hardDsa), "hard DSA detect");
assert(
  pickRoutedStreamModel(
    { source: "text", questionText: hardDsa, companyType: "service" },
    ROUTE_MODELS,
  ).model === lunaModel,
  "service hard DSA → Luna 6",
);

function expectRound(
  round: Parameters<typeof modelsForInterviewRound>[0],
  company: "product" | "service",
  primary: string,
  backup: string,
): void {
  const route = modelsForInterviewRound(round, ROUTE_MODELS, company);
  assert(
    route.primary === primary && route.backup === backup,
    `${company} ${round} → ${primary} / ${backup} (got ${route.primary} / ${route.backup})`,
  );
}

const serviceTable: Array<[Parameters<typeof modelsForInterviewRound>[0], string, string]> = [
  ["hr_screening", lunaModel, haikuModel],
  ["technical_screening", lunaModel, haikuModel],
  ["sql_database", lunaModel, haikuModel],
  ["behavioral", haikuModel, lunaModel],
  ["coding_dsa", lunaModel, haikuModel],
  ["lld", haikuModel, kimiModel],
  ["system_design", terraModel, kimiModel],
  ["project_deep_dive", lunaModel, haikuModel],
  ["leadership", lunaModel, haikuModel],
  ["client", lunaModel, haikuModel],
  ["hiring_manager", haikuModel, lunaModel],
];
for (const [round, primary, backup] of serviceTable) {
  expectRound(round, "service", primary, backup);
}

const productTable: Array<[Parameters<typeof modelsForInterviewRound>[0], string, string]> = [
  ["hr_screening", lunaModel, haikuModel],
  ["technical_screening", lunaModel, haikuModel],
  ["sql_database", lunaModel, haikuModel],
  ["behavioral", haikuModel, lunaModel],
  ["coding_dsa", kimiModel, solModel],
  ["lld", kimiModel, solModel],
  ["system_design", solModel, solModel],
  ["project_deep_dive", lunaModel, haikuModel],
  ["leadership", lunaModel, haikuModel],
  ["client", lunaModel, haikuModel],
  ["hiring_manager", haikuModel, lunaModel],
];
for (const [round, primary, backup] of productTable) {
  expectRound(round, "product", primary, backup);
}
expectRound("general", "service", haikuModel, terraModel);
expectRound("general", "product", terraModel, solModel);
assert(
  modelsForInterviewRound("coding_dsa", ROUTE_MODELS).backup === haikuModel &&
    modelsForInterviewRound("hr_screening", ROUTE_MODELS).primary === lunaModel,
  "unset company type follows the service table",
);
const hldProduct = pickRoutedStreamModel(
  {
    source: "text",
    questionText: "Design a URL shortener for millions of users globally.",
    companyType: "product",
  },
  ROUTE_MODELS,
);
assert(
  hldProduct.model === lunaModel &&
    hldProduct.backupModel === luna56Model &&
    hldProduct.interviewRound === "system_design",
  "product HLD opening → Luna + Luna 5.6",
);
const hldProductArch = pickRoutedStreamModel(
  {
    source: "text",
    questionText:
      "Walk me through the high-level architecture and trade-offs for caching and database sharding.",
    companyType: "product",
    conversationContext:
      "Q: Design a URL shortener for millions of users globally.\nA: Rough scale is 100M URLs per day. What latency target do you need?",
  },
  ROUTE_MODELS,
);
assert(
  hldProductArch.model === terraModel && hldProductArch.backupModel === solModel,
  "product HLD architecture → Terra + Sol",
);
const lldProduct = pickRoutedStreamModel(
  {
    source: "text",
    questionText: "Design a parking lot with multiple floors and spot types — LLD.",
    companyType: "product",
  },
  ROUTE_MODELS,
);
assert(
  lldProduct.model === lunaModel &&
    lldProduct.backupModel === haikuModel &&
    lldProduct.interviewRound === "lld",
  "product LLD opening → Luna + Haiku",
);
const hldService = pickRoutedStreamModel(
  {
    source: "text",
    questionText: "Design a URL shortener for millions of users globally.",
    companyType: "service",
  },
  ROUTE_MODELS,
);
assert(
  hldService.model === terraModel && hldService.backupModel === kimiModel,
  "service HLD Terra + Kimi",
);
const hldServiceShot = pickRoutedStreamModel(
  {
    source: "screenshot",
    questionText: "Design a URL shortener for millions of users globally.",
    imageBase64: "fake",
    companyType: "service",
  },
  ROUTE_MODELS,
);
assert(
  hldServiceShot.model === lunaModel &&
    hldServiceShot.backupModel === haikuModel &&
    hldServiceShot.interviewRound === "system_design",
  "service HLD screenshot → Luna 6 + Haiku",
);
assert(
  pickRoutedStreamModel(
    {
      source: "text",
      questionText: "Design a parking lot with multiple floors — LLD.",
      companyType: "service",
    },
    ROUTE_MODELS,
  ).model === lunaModel &&
    pickRoutedStreamModel(
      {
        source: "text",
        questionText: "Design a parking lot with multiple floors — LLD.",
        companyType: "service",
      },
      ROUTE_MODELS,
    ).backupModel === haikuModel,
  "service LLD opening → Luna + Haiku",
);
const clientQuestion = "How do you measure success on a client engagement?";
const clientService = pickRoutedStreamModel(
  { source: "text", questionText: clientQuestion, companyType: "service" },
  ROUTE_MODELS,
);
const clientProduct = pickRoutedStreamModel(
  { source: "text", questionText: clientQuestion, companyType: "product" },
  ROUTE_MODELS,
);
assert(
  clientService.model === lunaModel &&
    clientService.backupModel === haikuModel &&
    clientService.interviewRound === "client" &&
    clientProduct.model === lunaModel &&
    clientProduct.backupModel === haikuModel &&
    clientProduct.interviewRound === "client",
  "client round uses Luna 6 with Haiku backup for both company types",
);
const hrTradeoff = pickRoutedStreamModel(
  {
    source: "voice",
    questionText: "Why are you leaving your current company? Explain the trade-offs you considered.",
  },
  ROUTE_MODELS,
);
assert(
  hrTradeoff.model === lunaModel && hrTradeoff.interviewRound === "hr_screening",
  "HR discussion-shaped question stays on the HR round",
);

assert(
  classifySolveTaskCategory(
    { source: "voice", questionText: "Design a URL shortener for millions of users" },
    "Design a URL shortener for millions of users",
  ) === "system_design",
  "HLD task category",
);

assert(pickReasoningEffortForTask("project") === "low", "project reasoning low (TTFT)");
assert(pickReasoningEffortForTask("behavioral") === "none", "behavioral reasoning none (TTFT)");
assert(pickReasoningEffortForTask("leadership") === "low", "leadership reasoning low");
assert(pickReasoningEffortForTask("dsa_standard") === "medium", "DSA reasoning preserved");
assert(pickReasoningEffortForTask("system_design") === "medium", "HLD reasoning preserved");
assert(pickReasoningEffortForTask("dsa_hard") === "high", "hard DSA reasoning preserved");
assert(pickReasoningEffortForTask("technical") === "none", "technical screening uses none (TTFT)");
assert(pickReasoningEffortForTask("hr_short") === "none", "hr_short uses none");
assert(pickReasoningEffortForTask("trivial_follow_up") === "none", "trivial follow-up uses none");
assert(pickReasoningEffortForTask("summarize") === "none", "summarize uses none");

console.log("model-router.verify: all checks passed");

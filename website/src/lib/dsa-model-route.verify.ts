/**
 * Run: npx tsx src/lib/dsa-model-route.verify.ts
 */
import { pickRoutedStreamModel } from "./model-router";
import { resolveLldModelRoute, resolveProductDesignModelRoute } from "./dsa-model-route";
import { ROUTE_MODELS } from "./model-router.verify-fixtures";
import {
  productDsaContinueExpectsCode,
  productDsaTurnNeedsCodeModel,
} from "./dsa-model-route";
import { resolveCodingInterviewTurn } from "./interview-round-strategy";

function assert(c: unknown, msg: string): asserts c {
  if (!c) throw new Error(msg);
}

const { lunaModel, luna56Model, terraModel, haikuModel, solModel, kimiModel, sonnetModel, lldEscalationModel } =
  ROUTE_MODELS;
const SONNET_ID = "claude-sonnet-5-5";

const TWO_SUM =
  "Given an array of integers and a target return the indices of two numbers whose sum equals the target.";

const approachThread = `Q: ${TWO_SUM}
A: I'd use a hash map so each lookup stays O(1). Overall time is O(n).`;

assert(
  pickRoutedStreamModel(
    { source: "screenshot", imageBase64: "fake", companyType: "service" },
    ROUTE_MODELS,
  ).model === lunaModel &&
    pickRoutedStreamModel(
      { source: "screenshot", imageBase64: "fake", companyType: "service" },
      ROUTE_MODELS,
    ).backupModel === haikuModel,
  "service screenshot-only → Luna 6 + Haiku",
);
assert(
  pickRoutedStreamModel(
    { source: "screenshot", imageBase64: "fake", companyType: "product" },
    ROUTE_MODELS,
  ).model === lunaModel,
  "product screenshot-only (new problem) → Luna clarify",
);
assert(
  pickRoutedStreamModel(
    { source: "text", questionText: TWO_SUM, companyType: "product" },
    ROUTE_MODELS,
  ).model === lunaModel,
  "product new DSA text → Luna",
);
assert(
  pickRoutedStreamModel(
    { source: "text", questionText: TWO_SUM, companyType: "service" },
    ROUTE_MODELS,
  ).model === lunaModel &&
    pickRoutedStreamModel(
      { source: "text", questionText: TWO_SUM, companyType: "service" },
      ROUTE_MODELS,
    ).backupModel === haikuModel,
  "service new DSA text → Luna 6 + Haiku",
);

// ── Service DSA: round table Luna 6 → Haiku (no discussion-stage override).
const solvedThread = `Q: ${TWO_SUM}\nA: I will use a hash map of value to index and scan once.\n\`\`\`python\ndef two_sum(nums, target):\n    return []\n\`\`\``;
const serviceCases: Array<[string, Parameters<typeof pickRoutedStreamModel>[0]]> = [
  ["text new problem", { source: "text", questionText: TWO_SUM, companyType: "service" }],
  ["voice new problem", { source: "voice", questionText: TWO_SUM, companyType: "service" }],
  ["screenshot with text", { source: "screenshot", questionText: TWO_SUM, imageBase64: "fake", companyType: "service" }],
  ["screenshot-only image", { source: "screenshot", imageBase64: "fake", companyType: "service" }],
  ["voice + image with text", { source: "voice", questionText: TWO_SUM, imageBase64: "fake", companyType: "service" }],
  ["voice + image, DSA thread, no text", { source: "voice", imageBase64: "fake", conversationContext: solvedThread, companyType: "service" }],
  ["voice + image, no text, no thread", { source: "voice", imageBase64: "fake", companyType: "service" }],
  ["text code follow-up", { source: "text", questionText: "Can you implement this approach now?", conversationContext: approachThread, companyType: "service" }],
  ["voice complexity follow-up", { source: "voice", questionText: "What is the time complexity of your solution?", conversationContext: solvedThread, companyType: "service" }],
  ["voice optimization follow-up", { source: "voice", questionText: "Can you optimize this and write the code?", conversationContext: solvedThread, companyType: "service" }],
  ["text hard DSA", { source: "text", questionText: "Hard: Given a weighted graph find the minimum cost max flow between s and t with capacity constraints on every edge.", companyType: "service" }],
  ["voice go-ahead continue", { source: "voice", questionText: "Yes, exactly one solution. Go ahead.", conversationContext: `Q: ${TWO_SUM}\nA: Is exactly one solution guaranteed?`, companyType: "service" }],
];
for (const [label, opts] of serviceCases) {
  const route = pickRoutedStreamModel(opts, ROUTE_MODELS);
  assert(route.model === lunaModel, `service primary Luna 6: ${label} (got ${route.model})`);
  assert(route.backupModel === haikuModel, `service backup Haiku: ${label} (got ${route.backupModel})`);
  const serviceTiers = [
    route.model,
    route.backupModel,
    route.tertiaryBackupModel,
    route.quaternaryBackupModel,
  ];
  assert(
    !serviceTiers.includes(SONNET_ID),
    `service never Sonnet: ${label}`,
  );
  assert(route.tertiaryBackupModel === undefined, `service: no tertiary tier: ${label}`);
  assert(route.quaternaryBackupModel === undefined, `service: no quaternary tier: ${label}`);
  assert(route.interviewRound === "coding_dsa", `service route stays coding_dsa: ${label} (got ${route.interviewRound})`);
}
const HLD_PROMPT = "Design a URL shortener for millions of users globally.";
const LLD_PROMPT = "Design a parking lot with multiple floors and spot types — LLD.";
assert(
  resolveProductDesignModelRoute(
    { companyType: "product" },
    "system_design",
    HLD_PROMPT,
    ROUTE_MODELS,
  )?.primary === lunaModel,
  "product HLD opening → Luna (cheap)",
);
assert(
  resolveLldModelRoute({ companyType: "product" }, LLD_PROMPT, ROUTE_MODELS)?.primary === lunaModel &&
    resolveLldModelRoute({ companyType: "product" }, LLD_PROMPT, ROUTE_MODELS)?.backup === haikuModel,
  "LLD opening → Luna + Haiku",
);
assert(
  resolveLldModelRoute({ companyType: "service" }, LLD_PROMPT, ROUTE_MODELS)?.primary === lunaModel,
  "service LLD opening uses the same Luna pair",
);
const lldThread = `Q: ${LLD_PROMPT}\nA: Multiple floors, one vehicle per spot. In memory, no payment yet.`;
assert(
  resolveLldModelRoute(
    { companyType: "product", conversationContext: lldThread },
    "What classes would you create?",
    ROUTE_MODELS,
  )?.primary === lunaModel,
  "LLD entities → Luna",
);
assert(
  resolveLldModelRoute(
    { companyType: "service", conversationContext: lldThread },
    "How do the classes relate — composition or aggregation?",
    ROUTE_MODELS,
  )?.primary === terraModel &&
    resolveLldModelRoute(
      { companyType: "service", conversationContext: lldThread },
      "How do the classes relate — composition or aggregation?",
      ROUTE_MODELS,
    )?.backup === kimiModel,
  "LLD relationships → Terra + Kimi",
);
assert(
  resolveLldModelRoute(
    { companyType: "product", conversationContext: lldThread },
    "How would you support different pricing strategies?",
    ROUTE_MODELS,
  )?.primary === terraModel,
  "LLD patterns → Terra",
);
assert(
  resolveLldModelRoute(
    { companyType: "service", conversationContext: lldThread },
    "Write the code for spot allocation.",
    ROUTE_MODELS,
  )?.backup === kimiModel,
  "LLD code backup → Kimi",
);
assert(
  resolveLldModelRoute(
    { companyType: "product", conversationContext: lldThread },
    "Implement reservation. Two state machines interact, and taking the locks in either order can deadlock.",
    ROUTE_MODELS,
  )?.primary === sonnetModel &&
    resolveLldModelRoute(
      { companyType: "product", conversationContext: lldThread },
      "Implement reservation. Two state machines interact, and taking the locks in either order can deadlock.",
      ROUTE_MODELS,
    )?.backup === lldEscalationModel,
  "interacting state plus deadlock → Sonnet + gpt-6.2-sol",
);
assert(
  resolveLldModelRoute(
    { companyType: "product", conversationContext: lldThread },
    `What classes would you create? ${"Please be concrete. ".repeat(40)}`,
    ROUTE_MODELS,
  )?.primary === lunaModel,
  "a long entity question does not escalate",
);
assert(
  resolveProductDesignModelRoute(
    { companyType: "product" },
    "system_design",
    "Explain the high-level architecture, data flow, and trade-offs for sharding the database.",
    ROUTE_MODELS,
  )?.primary === terraModel,
  "product HLD architecture/trade-offs → Terra",
);
assert(
  resolveProductDesignModelRoute(
    { companyType: "service" },
    "system_design",
    HLD_PROMPT,
    ROUTE_MODELS,
  ) === null,
  "service: no product design override",
);
// Product screenshot-only new DSA: Luna + Luna 5.6 (clarify opening).
const prodShot = pickRoutedStreamModel(
  { source: "screenshot", imageBase64: "fake", companyType: "product" },
  ROUTE_MODELS,
);
assert(
  prodShot.model === lunaModel && prodShot.backupModel === luna56Model,
  "product screenshot-only → Luna + Luna 5.6",
);
assert(
  pickRoutedStreamModel(
    { source: "text", questionText: TWO_SUM, companyType: "product" },
    ROUTE_MODELS,
  ).backupModel === luna56Model,
  "product DSA clarify backup → Luna 5.6",
);

const codeFollow = pickRoutedStreamModel(
  {
    source: "voice",
    questionText: "Can you implement this approach in Python now?",
    conversationContext: approachThread,
    companyType: "product",
  },
  ROUTE_MODELS,
);
assert(codeFollow.model === kimiModel, "product code_request → Kimi");
assert(codeFollow.backupModel === solModel, "product code backup → Sol");
assert(codeFollow.tertiaryBackupModel === undefined, "product code: no tertiary (was Sonnet)");

assert(
  pickRoutedStreamModel(
    {
      source: "voice",
      questionText: "What is the time complexity of your solution?",
      conversationContext: `${approachThread}\n\`\`\`python\npass\n\`\`\``,
      companyType: "product",
    },
    ROUTE_MODELS,
  ).model === lunaModel,
  "product complexity follow-up → Luna",
);

assert(
  productDsaTurnNeedsCodeModel(
    "go ahead",
    approachThread,
    resolveCodingInterviewTurn("go ahead", approachThread),
  ),
  "continue after approach expects code model",
);
assert(
  productDsaContinueExpectsCode("yes go ahead", approachThread),
  "proceed after approach thread → code stage",
);

console.log("dsa-model-route.verify.ts: all assertions passed");

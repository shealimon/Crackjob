/**
 * Run: npx tsx src/lib/solve-routing.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import { resolveCodingInterviewTurn } from "./interview-round-strategy";
import { TECHNICAL_INTERVIEW_FIXTURES } from "./interview-round-fixtures";
import {
  detectSolveInterviewRound,
  getAnswerMaxTokens,
  getInterviewAnswerDeliveryMode,
  looksLikeCodingProceedSignal,
  isQualitySolvePath,
  resolveEffectiveSolveInterviewRound,
  looksLikeBehavioralQuestion,
  looksLikeClientRoundQuestion,
  looksLikeCodingDsaQuestion,
  looksLikeStandaloneCodingProblem,
  looksLikeHiringManagerQuestion,
  looksLikeLeadershipQuestion,
  looksLikeLldQuestion,
  looksLikeProjectDeepDive,
  looksLikeSystemDesignQuestion,
  shouldGroundAnswerInResume,
} from "./solve-routing";
import { pickStreamModel } from "./model-router";
import { ROUTE_MODELS as MODELS } from "./model-router.verify-fixtures";

function assert(c: unknown, msg: string): asserts c {
  if (!c) throw new Error(msg);
}

const TWO_SUM =
  "Given an array of integers and a target return the indices of two numbers whose sum equals the target.";

const DUPLICATE_TX =
  "Suppose you're processing transactions for a payment system. You receive a list of transaction IDs, and sometimes the same transaction ID can appear more than once. We need to identify whether there is any duplicate transaction. How would you approach this?";

const { kimiModel, lunaModel, haikuModel } = MODELS;

assert(looksLikeCodingDsaQuestion(TWO_SUM), "two sum detected");
assert(looksLikeCodingDsaQuestion(DUPLICATE_TX), "narrative duplicate-tx is DSA");
assert(looksLikeStandaloneCodingProblem(DUPLICATE_TX), "duplicate-tx is standalone coding");
assert(!looksLikeCodingDsaQuestion(""), "empty question is not DSA");

for (const fx of TECHNICAL_INTERVIEW_FIXTURES) {
  assert(detectSolveInterviewRound(fx.question) === fx.round, `${fx.id} round detection`);
}

assert(
  looksLikeSystemDesignQuestion("Design a URL shortener for millions of users"),
  "HLD detect",
);
assert(looksLikeLldQuestion("Design a parking lot LLD"), "LLD detect");
assert(!looksLikeLldQuestion(TWO_SUM), "two sum not LLD");
assert(
  looksLikeProjectDeepDive("Walk me through your latest project architecture"),
  "project detect",
);
assert(
  looksLikeProjectDeepDive("Explain the architecture."),
  "STT-truncated architecture ask is still project deep dive",
);
assert(
  shouldGroundAnswerInResume("Explain the architecture."),
  "truncated architecture ask loads resume",
);
assert(
  looksLikeBehavioralQuestion("Tell me about a time you missed a deadline on a project"),
  "behavioral detect",
);
assert(
  detectSolveInterviewRound("Tell me about a time you mentored a junior developer") === "behavioral",
  "STAR mentoring routes behavioral not leadership",
);
assert(
  detectSolveInterviewRound("Describe a situation where you underestimated the complexity of a task.") ===
    "behavioral",
  "STAR complexity task is behavioral not coding_dsa",
);
assert(
  detectSolveInterviewRound("Tell me about a project where you made a significant impact.") === "behavioral",
  "STAR impact project is behavioral not project_deep_dive",
);
assert(
  detectSolveInterviewRound("Tell me about a successful team project you contributed to.") === "behavioral",
  "successful team project is behavioral not project_deep_dive",
);
assert(
  detectSolveInterviewRound("Tell me about a new skill you learned to solve a work problem.") === "behavioral",
  "new skill story is behavioral not project_deep_dive",
);
assert(
  detectSolveInterviewRound("Describe your most meaningful contribution to your previous organization.") ===
    "behavioral",
  "meaningful contribution is behavioral not technical_screening",
);
assert(!looksLikeBehavioralQuestion("Tell me about yourself"), "intro not behavioral");
assert(looksLikeLeadershipQuestion("How did you handle conflict with a stakeholder?"), "leadership detect");
assert(
  looksLikeClientRoundQuestion("The partner promised the client a dashboard tomorrow — what do you do?"),
  "client detect",
);
assert(looksLikeHiringManagerQuestion("Why should we hire you for this role?"), "HM detect");
assert(
  shouldGroundAnswerInResume("Tell me about your current project."),
  "current project attaches resume grounding",
);
assert(
  shouldGroundAnswerInResume("What kind of projects have you worked on?"),
  "projects-worked-on attaches resume grounding (CV must reach the prompt)",
);
assert(
  detectSolveInterviewRound("What kind of projects have you worked on?") === "hr_screening",
  "projects-worked-on routes to HR experience overview",
);
const userProjects = assembleSolveUserText({
  mode: "auto",
  questionText: "What kind of projects have you worked on?",
  source: "text",
  extraContext:
    "Senior Backend Engineer. Projects: Built a payment reconciliation dashboard in Node.js and PostgreSQL; led migration of a reporting API to Go.",
});
assert(/FULL RESUME TEXT/i.test(userProjects), "projects question: resume text in assembled prompt");
assert(/payment reconciliation dashboard/i.test(userProjects), "projects question: actual CV project reaches model");
assert(/HR \/ RECRUITER SCREENING/i.test(userProjects), "projects question: HR mandatory block");

assert(
  !isQualitySolvePath({ source: "voice", questionText: TWO_SUM, mode: "dsa" }),
  "voice DSA first clarify uses speed path (not quality)",
);
assert(
  pickStreamModel(
    { source: "voice", questionText: TWO_SUM, mode: "dsa", companyType: "service" },
    MODELS,
  ) === lunaModel,
  "service voice DSA uses Luna 6",
);
assert(
  pickStreamModel(
    { source: "voice", questionText: TWO_SUM, mode: "dsa", companyType: "product" },
    MODELS,
  ) === lunaModel,
  "product voice DSA opening uses Luna",
);
assert(
  !isQualitySolvePath({
    source: "voice",
    questionText: TWO_SUM,
    mode: "dsa",
    conversationContext: `Q: prior\nA: clarify only?`,
  }),
  "voice-only DSA thread stays speed path (not quality)",
);
assert(
  pickStreamModel(
    {
      source: "voice",
      questionText: "Can you implement that approach in Python now?",
      conversationContext: `Q: ${TWO_SUM}\nA: I'd use a hash map for O(n) time.`,
      companyType: "product",
    },
    MODELS,
  ) === kimiModel,
  "product DSA code follow-up uses Kimi",
);
assert(
  pickStreamModel(
    {
      source: "voice",
      questionText: "optimize it",
      conversationContext: `Q: ${TWO_SUM}\nA: I'd clarify index base…`,
      companyType: "product",
    },
    MODELS,
  ) === lunaModel,
  "product DSA optimization talk uses Luna until code",
);
assert(
  pickStreamModel(
    { source: "screenshot", questionText: TWO_SUM, mode: "dsa", companyType: "service" },
    MODELS,
  ) === lunaModel,
  "service screenshot uses Luna 6",
);
assert(
  pickStreamModel(
    {
      source: "voice",
      questionText: TWO_SUM,
      mode: "dsa",
      imageBase64: "abc",
      companyType: "service",
    },
    MODELS,
  ) === lunaModel,
  "service voice + screenshot uses Luna 6",
);

const userVoiceService = assembleSolveUserText({
  mode: "dsa",
  questionText: TWO_SUM,
  source: "voice",
  codeLanguage: "Python",
  companyType: "service",
  liveExperience: { years: 8, band: "senior", source: "profile" },
});
assert(/SERVICE-BASED DIRECT SOLUTION/i.test(userVoiceService), "voice service: direct solution block");
const userVoiceProduct = assembleSolveUserText({
  mode: "dsa",
  questionText: TWO_SUM,
  source: "voice",
  codeLanguage: "Python",
  companyType: "product",
  liveExperience: { years: 8, band: "senior", source: "profile" },
});
assert(/CANDIDATE-LED OPENING/i.test(userVoiceProduct), "voice product: candidate-led opening");
assert(/Then STOP\. No approach/i.test(userVoiceProduct), "voice product: opening stops before the solution");

const userFused = assembleSolveUserText({
  mode: "dsa",
  questionText: TWO_SUM,
  source: "voice",
  imageBase64: "fakejpeg",
  companyType: "product",
});
assert(/CANDIDATE-LED OPENING/i.test(userFused), "voice+screenshot product: candidate-led opening");

const userShotOnly = assembleSolveUserText({
  mode: "auto",
  source: "screenshot",
  imageBase64: "fakejpeg",
});
assert(!/CANDIDATE-LED OPENING/i.test(userShotOnly), "screenshot-only: round block after question extract");

const userPaste = assembleSolveUserText({
  mode: "dsa",
  questionText: TWO_SUM,
  source: "text",
  companyType: "product",
});
assert(/CANDIDATE-LED OPENING/i.test(userPaste), "pasted text product: candidate-led opening");

const userDupTx = assembleSolveUserText({
  mode: "auto",
  questionText: DUPLICATE_TX,
  source: "text",
  companyType: "product",
});
assert(/CANDIDATE-LED OPENING/i.test(userDupTx), "duplicate-tx: candidate-led opening");
assert(/Then STOP\. No approach/i.test(userDupTx), "duplicate-tx: stop when requirements are ambiguous");
assert(/THIS-TURN OUTPUT CAP/i.test(userDupTx), "duplicate-tx: output cap after question");

const userStaleCtx = assembleSolveUserText({
  mode: "auto",
  questionText: TWO_SUM,
  source: "text",
  companyType: "product",
  conversationContext: "Q: What is a database index?\nA: An index speeds up lookups…",
});
assert(/CANDIDATE-LED OPENING/i.test(userStaleCtx), "stale SQL context product: still a new coding opening");
assert(
  !/CANDIDATE CONTINUES/i.test(userStaleCtx),
  "stale context must not skip to continue turn",
);

const userHld = assembleSolveUserText({
  mode: "system_design",
  questionText: "Design a distributed rate limiter at scale",
  source: "text",
});
assert(/SYSTEM DESIGN \(HLD\) — STEP 1 ONLY/i.test(userHld), "HLD mandatory block on text path");
assert(looksLikeSystemDesignQuestion("Design Instagram news feed at scale"), "Instagram HLD detect");

const userProject = assembleSolveUserText({
  mode: "project",
  questionText: "Walk me through the system you built at your last company",
  source: "text",
});
assert(/PROJECT \/ TECHNICAL DEEP DIVE — OPEN WALKTHROUGH/i.test(userProject), "project mandatory block");
const userProjectArch = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: "Tell me about your project architecture.",
});
assert(/FOCUSED DIRECT ANSWER/i.test(userProjectArch), "architecture ask uses focused project block");
assert(/DIRECT ANSWER round/i.test(userProjectArch), "project architecture gets direct-answer output cap");
assert(/THIS-TURN ANSWER LENGTH/.test(userProjectArch) && /project-architecture/.test(userProjectArch), "architecture dynamic length");
assert(/THIS-TURN ANSWER LENGTH/.test(userProject) && /project-overview/.test(userProject), "project overview dynamic length");

const userBehavioral = assembleSolveUserText({
  mode: "auto",
  questionText: "Tell me about a time you made a mistake in production",
  source: "text",
});
assert(/BEHAVIORAL — COMPLETE ONE-SHOT STORY/i.test(userBehavioral), "behavioral mandatory block");
assert(/THIS-TURN ANSWER LENGTH/.test(userBehavioral) && /behavioral/.test(userBehavioral), "behavioral dynamic length");
const behavioralTokens = getAnswerMaxTokens(
  { source: "text" },
  "Tell me about a time you made a mistake in production",
);
assert(
  behavioralTokens === 780,
  `behavioral story capped at 780 tokens (got ${behavioralTokens})`,
);
assert(
  getAnswerMaxTokens({ source: "text" }, "How do you handle stress?") === 420,
  "behavioral simple ask stays short token cap",
);
assert(
  pickStreamModel({ source: "text", questionText: "Tell me about a time you failed" }, MODELS) ===
    haikuModel,
  "behavioral (service default) uses Haiku",
);

const userLeadership = assembleSolveUserText({
  mode: "auto",
  questionText: "Describe how you mentored junior engineers under delivery pressure",
  source: "text",
});
assert(/LEADERSHIP \/ MANAGERIAL — COMPLETE ONE-SHOT ANSWER/i.test(userLeadership), "leadership mandatory block");
assert(/THIS-TURN ANSWER LENGTH/.test(userLeadership) && /leadership/.test(userLeadership), "leadership dynamic length");

const userHm = assembleSolveUserText({
  mode: "auto",
  questionText: "Why should we hire you for this senior backend role?",
  source: "text",
});
assert(/HIRING MANAGER \/ FINAL — FULL ANSWER TURN/i.test(userHm), "HM mandatory block");

const userTech = assembleSolveUserText({
  mode: "auto",
  questionText: "What is the difference between TCP and UDP?",
  source: "text",
});
assert(
  detectSolveInterviewRound("What is the difference between TCP and UDP?") === "technical_screening",
  "technical screening detect",
);
assert(/TECHNICAL SCREENING — COMPLETE ONE-SHOT ANSWER/i.test(userTech), "technical screening mandatory block");
assert(/THIS-TURN OUTPUT CAP[\s\S]*Technical screening/i.test(userTech), "technical screening output cap");
assert(/precise behaviour/i.test(userTech) && /core difference/i.test(userTech), "technical screening checklist in user text");

const userHr = assembleSolveUserText({
  mode: "auto",
  questionText: "Tell me about yourself",
  source: "text",
});
assert(detectSolveInterviewRound("Tell me about yourself") === "hr_screening", "HR intro detect");
assert(/HR \/ RECRUITER SCREENING — FULL ANSWER TURN/i.test(userHr), "HR mandatory block");

// Simulates desktop session history (prior Q/A turns), not hardcoded audio — latest line is whatever STT returns.
const TWO_SUM_CTX = `Q: ${TWO_SUM}
A: Can I confirm the array is 0-indexed and we return any valid pair if multiple exist?`;
const GARBLED_VOICE_LINE = "यस गोअ है।"; // sample STT output — routing uses session context, not string whitelist
assert(looksLikeCodingProceedSignal("yes go ahead"), "proceed: english");
assert(looksLikeCodingProceedSignal("Yes"), "proceed: bare yes");
assert(!looksLikeCodingProceedSignal(GARBLED_VOICE_LINE), "garbled without context → no proceed");
assert(
  looksLikeCodingProceedSignal(GARBLED_VOICE_LINE, TWO_SUM_CTX),
  "garbled + DSA clarify context → proceed",
);
assert(
  resolveEffectiveSolveInterviewRound(GARBLED_VOICE_LINE, TWO_SUM_CTX) === "coding_dsa",
  "proceed keeps DSA thread",
);
assert(
  resolveCodingInterviewTurn(GARBLED_VOICE_LINE, TWO_SUM_CTX) === "continue",
  "proceed → DSA continue turn",
);
const userProceed = assembleSolveUserText({
  mode: "auto",
  questionText: GARBLED_VOICE_LINE,
  source: "voice",
  conversationContext: TWO_SUM_CTX,
  companyType: "product",
});
assert(/CANDIDATE CONTINUES/i.test(userProceed), "proceed assembles product DSA continue block");
assert(/NEVER reply "I did not understand"/i.test(userProceed), "proceed forbids confusion reply");
const proceedModel = pickStreamModel(
  {
    source: "voice",
    questionText: "yes go ahead",
    conversationContext: TWO_SUM_CTX,
    companyType: "product",
  },
  MODELS,
);
assert(proceedModel === MODELS.lunaModel, "product voice proceed after clarify uses Luna");

assert(getInterviewAnswerDeliveryMode("hr_screening") === "direct", "HR direct");
assert(getInterviewAnswerDeliveryMode("technical_screening") === "direct", "tech screen direct");
assert(getInterviewAnswerDeliveryMode("behavioral") === "direct", "behavioral direct");
assert(getInterviewAnswerDeliveryMode("client") === "direct", "client direct");
assert(getInterviewAnswerDeliveryMode("hiring_manager") === "direct", "HM direct");
assert(getInterviewAnswerDeliveryMode("coding_dsa") === "discussion", "DSA discussion");
assert(getInterviewAnswerDeliveryMode("leadership") === "discussion", "leadership discussion");

console.log("solve-routing.verify: all checks passed");

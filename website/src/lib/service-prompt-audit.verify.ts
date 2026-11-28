/**
 * Service-only prompt alignment audit (Settings company type = service).
 * Documents known conflict zones and asserts fixes stay in place.
 * Run: npx tsx src/lib/service-prompt-audit.verify.ts
 */
import { buildServiceDsaDirectBlock } from "./dsa-company-strategy";
import {
  applyModelPromptModules,
  composeInterviewGuidance,
  resolveQuestionResponseMode,
} from "./interview-prompt-composition";
import { buildInterviewResponseIntelligenceSection } from "./interview-intelligence";
import { buildInterviewRoundStrategySection as buildRoundStrategy } from "./interview-round-strategy";
import { ROUTE_MODELS } from "./model-router.verify-fixtures";
import { detectSolveInterviewRound } from "./solve-routing";
import { assembleSolveUserText } from "./ai";
import type { SolveOptions } from "./ai";

function assert(c: unknown, msg: string): asserts c {
  if (!c) throw new Error(msg);
}

const TWO_SUM =
  "Given an array of integers and a target, return indices of two numbers such that they add up to target.";
const SOLID = "Can you explain solid principles and how you would apply them in a project?";
const HLD = "Design a URL shortener at global scale for millions of users.";
const TECH = "What is the difference between TCP and UDP?";

// --- Round detection (routing must land direct-answer rounds for service FAQs) ---
assert(detectSolveInterviewRound(SOLID) === "technical_screening", "SOLID → technical_screening");
assert(detectSolveInterviewRound(TECH) === "technical_screening", "TCP/UDP → technical_screening");
assert(detectSolveInterviewRound(TWO_SUM) === "coding_dsa", "two sum → coding_dsa");
assert(detectSolveInterviewRound(HLD) === "system_design", "URL shortener → HLD");

// --- System modules: service DSA must not stamp product "Coding discussion, in order" ---
const serviceDsaGuidance = composeInterviewGuidance({
  round: "coding_dsa",
  model: ROUTE_MODELS.lunaModel,
  question: TWO_SUM,
  companyType: "service",
});
assert(
  resolveQuestionResponseMode(TWO_SUM, "coding_dsa", "service") === "direct",
  "service DSA mode is direct",
);
assert(serviceDsaGuidance.includes("RESPONSE MODE: DIRECT."), "service DSA guidance is direct mode");
assert(
  serviceDsaGuidance.includes("one complete interview-ready reply"),
  "service DSA one-shot shape",
);
assert(
  !serviceDsaGuidance.includes("Coding discussion, in order"),
  "service DSA must not include product phased coding workshop",
);

const productDsaGuidance = composeInterviewGuidance({
  round: "coding_dsa",
  model: ROUTE_MODELS.kimiModel,
  question: TWO_SUM,
  companyType: "product",
});
assert(productDsaGuidance.includes("Coding discussion, in order"), "product DSA unchanged");

// --- Service project / technical: direct mode (not discussion default) ---
assert(
  resolveQuestionResponseMode(
    "Explain the architecture of your current project.",
    "project_deep_dive",
    "service",
  ) === "direct",
  "service project deep dive → direct",
);
assert(
  resolveQuestionResponseMode(TECH, "technical_screening", "service") === "direct",
  "service technical → direct",
);

// --- Intelligence section: service DSA direct, HLD/LLD still scoped ---
const intel = buildInterviewResponseIntelligenceSection({ companyType: "service" });
assert(intel.includes("direct solution with code"), "service intelligence: DSA direct");
assert(intel.includes("step 1 only"), "service intelligence: HLD step 1 (unchanged)");

// --- Round strategy: compact fallback for screenshot-only service ---
const ambStrategy = buildRoundStrategy(undefined, undefined, null, "service");
assert(
  ambStrategy.includes("direct one-shot solution"),
  "service ambiguous round strategy cites one-shot DSA",
);
assert(!ambStrategy.includes("progressive multi-turn style for new coding/DSA"), "service fallback drops product DSA progressive line");

const svcDsaSteps = buildRoundStrategy(TWO_SUM, undefined, null, "service");
assert(svcDsaSteps.includes("SERVICE-BASED ONE-SHOT"), "focused service DSA steps");
assert(svcDsaSteps.includes("SERVICE COMPANY-TYPE OVERRIDE"), "service DSA override in focused strategy");

// --- User message: service blocks on DSA + technical ---
const dsaUser = assembleSolveUserText({
  questionText: TWO_SUM,
  companyType: "service",
  source: "voice",
} as SolveOptions);
assert(/SERVICE-BASED DIRECT SOLUTION/.test(dsaUser), "user message: service DSA direct block");
assert(/SERVICE ONE-SHOT OUTPUT FORMAT/.test(dsaUser), "user message: service one-shot cap");

const techUser = assembleSolveUserText({
  questionText: TECH,
  companyType: "service",
  source: "voice",
} as SolveOptions);
assert(/DIRECT ANSWER round/.test(techUser), "technical: direct answer output cap");
assert(!/LLD stage 1/.test(techUser), "technical: no LLD cap");

// --- applyModelPromptModules passes companyType through ---
const [stamped] = applyModelPromptModules(
  [{ role: "system", content: "BASE" }],
  ROUTE_MODELS.lunaModel,
  { question: TWO_SUM, round: "coding_dsa", companyType: "service" },
);
const sys = typeof stamped.content === "string" ? stamped.content : "";
assert(sys.includes("one complete interview-ready reply"), "stamped system includes service DSA shape");

// --- Direct block still builds (smoke) ---
assert(buildServiceDsaDirectBlock({ tier: 1 }).includes("SERVICE-BASED DIRECT"), "service direct block");

console.log("service-prompt-audit.verify: all checks passed");
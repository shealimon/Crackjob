/**
 * Hiring-manager benchmark routing and dataset checks. Does not call a model.
 * Run: npx tsx src/lib/hiring-manager-benchmark.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import {
  HIRING_MANAGER_CORE_QUESTIONS,
  HIRING_MANAGER_DEDUP_ROWS,
} from "./hiring-manager-benchmark-questions";
import { PROJECT_CORE_QUESTIONS } from "./project-deep-dive-benchmark-questions";
import { LEADERSHIP_CORE_QUESTIONS } from "./leadership-benchmark-questions";
import { CLIENT_CORE_QUESTIONS } from "./client-benchmark-questions";
import { resolveCandidateExperience } from "./live-experience";
import { modelsForInterviewRound } from "./model-router";
import { ROUTE_MODELS } from "./model-router.verify-fixtures";
import { detectSolveInterviewRound } from "./solve-routing";
import { ADAPT_PROFILES, HIRING_MANAGER_PROFILE } from "../../benchmarks/hiring-manager-luna-vs-haiku/profile";

function assert(c: unknown, msg: string): asserts c {
  if (!c) throw new Error(msg);
}

assert(HIRING_MANAGER_CORE_QUESTIONS.length === 10, "exactly 10 core questions");
const ids = new Set(HIRING_MANAGER_CORE_QUESTIONS.map((q) => q.id));
assert(ids.size === 10, "core ids are unique");
const texts = new Set(HIRING_MANAGER_CORE_QUESTIONS.map((q) => q.question.toLowerCase()));
assert(texts.size === 10, "core questions are unique");
assert(
  HIRING_MANAGER_DEDUP_ROWS.filter((row) => row.decision === "skipped").length >= 10,
  "overlapping candidates were skipped",
);
assert(
  HIRING_MANAGER_DEDUP_ROWS.filter((row) => row.decision === "retained").length === 10,
  "ten retained questions",
);

for (const question of HIRING_MANAGER_CORE_QUESTIONS) {
  const round = detectSolveInterviewRound(question.question);
  assert(round === "hiring_manager", `${question.id} routes to hiring_manager, got ${round}`);
}

for (const question of PROJECT_CORE_QUESTIONS) {
  const round = detectSolveInterviewRound(question.question);
  assert(round === "project_deep_dive", `${question.id} stays project_deep_dive, got ${round}`);
}
for (const question of LEADERSHIP_CORE_QUESTIONS) {
  const round = detectSolveInterviewRound(question.question);
  assert(round === "leadership", `${question.id} stays leadership, got ${round}`);
}
for (const question of CLIENT_CORE_QUESTIONS) {
  const round = detectSolveInterviewRound(question.question);
  assert(round === "client", `${question.id} stays client, got ${round}`);
}

const core = resolveCandidateExperience({ resumeText: HIRING_MANAGER_PROFILE });
assert(core.years === 8 && core.band === "senior", `core profile is 8 years senior, got ${core.years} ${core.band}`);

const expected: Record<string, { years: number; band: string }> = {
  early: { years: 2, band: "early" },
  mid: { years: 5, band: "mid" },
  senior: { years: 8, band: "senior" },
  manager: { years: 14, band: "staff" },
};
for (const profile of ADAPT_PROFILES) {
  const resolved = resolveCandidateExperience({ resumeText: profile.text });
  const want = expected[profile.id];
  assert(
    resolved.years === want.years && resolved.band === want.band,
    `${profile.id} experience ${resolved.years} ${resolved.band}`,
  );
}

const prompt = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: HIRING_MANAGER_CORE_QUESTIONS[0]!.question,
  extraContext: HIRING_MANAGER_PROFILE,
  companyType: "service",
  liveExperience: core,
});
assert(/HIRING MANAGER \/ FINAL — FULL ANSWER TURN/i.test(prompt), "hiring-manager block present");
assert(/JORDAN LEE/i.test(prompt), "profile reaches the hiring-manager prompt");
assert(/hiring-manager question/i.test(prompt), "hiring-manager grounding line present");
assert(/Does not own the product roadmap/i.test(prompt), "roadmap boundary reaches the prompt");
assert(/Senior: you can recommend a product trade-off/i.test(prompt), "senior band reaches the prompt");
assert(/Do not retell one product story/i.test(prompt), "unrelated product story is forbidden");

const early = resolveCandidateExperience({ resumeText: ADAPT_PROFILES[0]!.text });
const earlyPrompt = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: HIRING_MANAGER_CORE_QUESTIONS[8]!.question,
  extraContext: ADAPT_PROFILES[0]!.text,
  companyType: "service",
  liveExperience: early,
});
assert(/Early career:/i.test(earlyPrompt), "early band reaches the hiring-manager prompt");
assert(
  !/Senior: you can recommend a product trade-off/i.test(earlyPrompt),
  "early prompt does not use the senior hiring-manager line",
);

assert(
  modelsForInterviewRound("hiring_manager", ROUTE_MODELS, "service").primary === ROUTE_MODELS.haikuModel,
  "service hiring manager primary stays Haiku",
);
assert(
  modelsForInterviewRound("hiring_manager", ROUTE_MODELS, "service").backup === ROUTE_MODELS.lunaModel,
  "service hiring manager backup stays Luna",
);
assert(
  modelsForInterviewRound("hiring_manager", ROUTE_MODELS, "product").primary === ROUTE_MODELS.haikuModel,
  "product hiring manager primary is Haiku",
);
assert(
  modelsForInterviewRound("hiring_manager", ROUTE_MODELS, "product").backup === ROUTE_MODELS.lunaModel,
  "product hiring manager backup is Luna",
);
assert(
  modelsForInterviewRound("client", ROUTE_MODELS, "service").primary === ROUTE_MODELS.lunaModel,
  "client primary untouched",
);
assert(
  modelsForInterviewRound("leadership", ROUTE_MODELS, "service").primary === ROUTE_MODELS.lunaModel,
  "leadership primary untouched",
);
assert(
  modelsForInterviewRound("behavioral", ROUTE_MODELS, "service").primary === ROUTE_MODELS.haikuModel,
  "behavioral primary untouched",
);
assert(
  modelsForInterviewRound("project_deep_dive", ROUTE_MODELS, "service").primary === ROUTE_MODELS.lunaModel,
  "project primary untouched",
);

assert(detectSolveInterviewRound("Why should we hire you?") === "hiring_manager", "hire-you stays hiring manager");
assert(
  detectSolveInterviewRound("Tell me about a time you took ownership of a critical issue.") === "behavioral",
  "ownership STAR stays behavioral",
);
assert(
  detectSolveInterviewRound("How did you balance customer requests against the product roadmap?") === "project_deep_dive",
  "roadmap balance stays project",
);
assert(
  detectSolveInterviewRound(
    "How do you decide what to move when product priorities conflict with the team's available capacity?",
  ) === "leadership",
  "team capacity stays leadership",
);
assert(
  detectSolveInterviewRound("The client wants a feature delivered in two days, but your estimate is one week. What would you do?") ===
    "client",
  "client date stays client",
);

console.log("hiring-manager-benchmark.verify: all checks passed");

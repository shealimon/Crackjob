/**
 * Leadership benchmark routing and dataset checks. Does not call a model.
 * Run: npx tsx src/lib/leadership-benchmark.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import { experienceBandForYears, resolveCandidateExperience } from "./live-experience";
import {
  LEADERSHIP_BENCHMARK_QUESTIONS,
  LEADERSHIP_CORE_QUESTIONS,
  LEADERSHIP_DEDUP_ROWS,
} from "./leadership-benchmark-questions";
import { modelsForInterviewRound } from "./model-router";
import { ROUTE_MODELS } from "./model-router.verify-fixtures";
import { detectSolveInterviewRound, resolveEffectiveSolveInterviewRound } from "./solve-routing";
import { ADAPT_PROFILES, ADAPT_QUESTION, LEADERSHIP_PROFILE } from "../../benchmarks/leadership-luna-vs-haiku/profile";

function assert(c: unknown, msg: string): asserts c {
  if (!c) throw new Error(msg);
}

assert(LEADERSHIP_CORE_QUESTIONS.length === 20, "exactly 20 core questions");
assert(LEADERSHIP_DEDUP_ROWS.length === 20, "dedup covers the original 20");
const ids = new Set(LEADERSHIP_CORE_QUESTIONS.map((q) => q.id));
assert(ids.size === 20, "core ids are unique");
const texts = new Set(LEADERSHIP_CORE_QUESTIONS.map((q) => q.question.toLowerCase()));
assert(texts.size === 20, "core questions are unique");
assert(LEADERSHIP_DEDUP_ROWS.filter((row) => row.decision === "skipped").length === 5, "five overlapping originals replaced");

for (const question of LEADERSHIP_CORE_QUESTIONS) {
  assert(detectSolveInterviewRound(question.question) === "leadership", `${question.id} routes to leadership, got ${detectSolveInterviewRound(question.question)}`);
}

const follow = LEADERSHIP_BENCHMARK_QUESTIONS.find((q) => q.id === "FU-01");
assert(follow, "follow-up exists");
const history = `Q: ${LEADERSHIP_CORE_QUESTIONS.find((q) => q.id === "LD-06")!.question}\nA: I would move the new payout type.`;
assert(
  resolveEffectiveSolveInterviewRound(follow!.question, history) === "leadership",
  "follow-up stays on the leadership thread",
);

const core = resolveCandidateExperience({ resumeText: LEADERSHIP_PROFILE });
assert(core.years === 8 && core.band === "senior", `core profile is 8 years senior, got ${core.years} ${core.band}`);

const expected: Record<string, { years: number; band: ReturnType<typeof experienceBandForYears> }> = {
  early: { years: 2, band: "early" },
  mid: { years: 5, band: "mid" },
  senior: { years: 8, band: "senior" },
  lead: { years: 11, band: "senior" },
  manager: { years: 14, band: "staff" },
};
for (const profile of ADAPT_PROFILES) {
  const resolved = resolveCandidateExperience({ resumeText: profile.text });
  const want = expected[profile.id];
  assert(resolved.years === want.years && resolved.band === want.band, `${profile.id} experience ${resolved.years} ${resolved.band}`);
}

assert(detectSolveInterviewRound("Tell me about a time you disagreed with your manager.") === "behavioral", "STAR stays behavioral");
assert(detectSolveInterviewRound("How did you decide which product features should be developed first?") === "project_deep_dive", "product feature order stays project");
assert(detectSolveInterviewRound("How do you communicate project delays to a client?") === "client", "client delay stays client");
assert(detectSolveInterviewRound("Why should we hire you?") === "hiring_manager", "hire-you stays hiring manager");
assert(modelsForInterviewRound("leadership", ROUTE_MODELS, "product").primary === ROUTE_MODELS.lunaModel, "leadership product primary is Luna 6");
assert(modelsForInterviewRound("leadership", ROUTE_MODELS, "product").backup === ROUTE_MODELS.haikuModel, "leadership product backup is Haiku");
assert(modelsForInterviewRound("leadership", ROUTE_MODELS, "service").primary === ROUTE_MODELS.lunaModel, "leadership service primary is Luna 6");
assert(modelsForInterviewRound("leadership", ROUTE_MODELS, "service").backup === ROUTE_MODELS.haikuModel, "leadership service backup is Haiku");
assert(modelsForInterviewRound("client", ROUTE_MODELS, "product").primary === ROUTE_MODELS.lunaModel, "product client primary is Luna 6");
assert(modelsForInterviewRound("client", ROUTE_MODELS, "product").backup === ROUTE_MODELS.haikuModel, "product client backup is Haiku");
assert(modelsForInterviewRound("hiring_manager", ROUTE_MODELS, "product").primary === ROUTE_MODELS.haikuModel, "product hiring manager primary is Haiku");
assert(modelsForInterviewRound("hiring_manager", ROUTE_MODELS, "product").backup === ROUTE_MODELS.lunaModel, "product hiring manager backup is Luna");
assert(modelsForInterviewRound("project_deep_dive", ROUTE_MODELS, "service").primary === ROUTE_MODELS.lunaModel, "project primary untouched");
assert(modelsForInterviewRound("behavioral", ROUTE_MODELS, "service").primary === ROUTE_MODELS.haikuModel, "behavioral primary untouched");

const seniorPrompt = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: LEADERSHIP_CORE_QUESTIONS[1]!.question,
  extraContext: LEADERSHIP_PROFILE,
  companyType: "service",
  liveExperience: core,
});
assert(/Hypothetical or "how do you/i.test(seniorPrompt), "hypothetical leadership shape");
assert(/Senior: influence the delivery call/i.test(seniorPrompt), "senior band reaches the leadership prompt");
assert(/Do NOT invent direct reports/i.test(seniorPrompt), "no invented reports");
const early = resolveCandidateExperience({ resumeText: ADAPT_PROFILES[0]!.text });
const earlyPrompt = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: ADAPT_QUESTION,
  extraContext: ADAPT_PROFILES[0]!.text,
  companyType: "service",
  liveExperience: early,
});
assert(/Early career:/i.test(earlyPrompt), "early band reaches the leadership prompt");
assert(
  !/Senior: influence the delivery call/i.test(
    assembleSolveUserText({
      mode: "auto",
      source: "text",
      questionText: "What is the difference between TCP and UDP?",
      companyType: "service",
    }),
  ),
  "leadership experience block stays out of technical screening",
);

console.log("leadership-benchmark.verify: all checks passed");

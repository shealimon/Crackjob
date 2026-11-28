/**
 * Client benchmark routing and dataset checks. Does not call a model.
 * Run: npx tsx src/lib/client-benchmark.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import { CLIENT_CORE_QUESTIONS, CLIENT_DEDUP_ROWS } from "./client-benchmark-questions";
import { resolveCandidateExperience } from "./live-experience";
import { modelsForInterviewRound } from "./model-router";
import { ROUTE_MODELS } from "./model-router.verify-fixtures";
import { detectSolveInterviewRound } from "./solve-routing";
import { ADAPT_PROFILES, CLIENT_PROFILE } from "../../benchmarks/client-luna-vs-haiku/profile";

function assert(c: unknown, msg: string): asserts c {
  if (!c) throw new Error(msg);
}

assert(CLIENT_CORE_QUESTIONS.length === 10, "exactly 10 core questions");
const ids = new Set(CLIENT_CORE_QUESTIONS.map((q) => q.id));
assert(ids.size === 10, "core ids are unique");
const texts = new Set(CLIENT_CORE_QUESTIONS.map((q) => q.question.toLowerCase()));
assert(texts.size === 10, "core questions are unique");
assert(CLIENT_DEDUP_ROWS.filter((row) => row.decision === "skipped").length >= 10, "overlapping candidates were skipped");
assert(CLIENT_DEDUP_ROWS.filter((row) => row.decision === "retained").length === 10, "ten retained questions");

for (const question of CLIENT_CORE_QUESTIONS) {
  const round = detectSolveInterviewRound(question.question);
  assert(round === "client", `${question.id} routes to client, got ${round}`);
}

const core = resolveCandidateExperience({ resumeText: CLIENT_PROFILE });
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
  questionText: CLIENT_CORE_QUESTIONS[0]!.question,
  extraContext: CLIENT_PROFILE,
  companyType: "service",
  liveExperience: core,
});
assert(/CLIENT ROUND — COMPLETE DIRECT ANSWER/i.test(prompt), "client block present");
assert(/JORDAN LEE/i.test(prompt), "profile reaches the client prompt");
assert(/client-round question/i.test(prompt), "client grounding line present");
assert(/Does not own the client account/i.test(prompt), "account boundary reaches the prompt");
assert(/Senior: you can join the client conversation/i.test(prompt), "senior client band reaches the prompt");
assert(/Do not retell one old client moment/i.test(prompt), "unrelated client story is forbidden");
const early = resolveCandidateExperience({ resumeText: ADAPT_PROFILES[0]!.text });
const earlyPrompt = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: CLIENT_CORE_QUESTIONS[2]!.question,
  extraContext: ADAPT_PROFILES[0]!.text,
  companyType: "service",
  liveExperience: early,
});
assert(/Early career:/i.test(earlyPrompt), "early band reaches the client prompt");
assert(
  !/Senior: you can join the client conversation/i.test(earlyPrompt),
  "early prompt does not use the senior client line",
);

assert(modelsForInterviewRound("client", ROUTE_MODELS, "service").primary === ROUTE_MODELS.lunaModel, "service client primary is Luna 6");
assert(modelsForInterviewRound("client", ROUTE_MODELS, "service").backup === ROUTE_MODELS.haikuModel, "service client backup is Haiku");
assert(modelsForInterviewRound("client", ROUTE_MODELS, "product").primary === ROUTE_MODELS.lunaModel, "product client primary is Luna 6");
assert(modelsForInterviewRound("client", ROUTE_MODELS, "product").backup === ROUTE_MODELS.haikuModel, "product client backup is Haiku");
assert(modelsForInterviewRound("hiring_manager", ROUTE_MODELS, "service").primary === ROUTE_MODELS.haikuModel, "service hiring manager primary untouched");
assert(modelsForInterviewRound("hiring_manager", ROUTE_MODELS, "product").primary === ROUTE_MODELS.haikuModel, "product hiring manager primary is Haiku");
assert(modelsForInterviewRound("hiring_manager", ROUTE_MODELS, "product").backup === ROUTE_MODELS.lunaModel, "product hiring manager backup is Luna");
assert(modelsForInterviewRound("leadership", ROUTE_MODELS, "service").primary === ROUTE_MODELS.lunaModel, "leadership primary untouched");
assert(modelsForInterviewRound("behavioral", ROUTE_MODELS, "service").primary === ROUTE_MODELS.haikuModel, "behavioral primary untouched");

assert(
  detectSolveInterviewRound("Tell me about a time you handled an unhappy client.") === "behavioral",
  "unhappy-client STAR stays behavioral",
);
assert(
  detectSolveInterviewRound("How do you handle a stakeholder who asks for extra scope close to a release the team has already committed to?") ===
    "leadership",
  "late extra scope stays leadership",
);
assert(
  detectSolveInterviewRound("How did you balance customer requests against the product roadmap?") === "project_deep_dive",
  "roadmap balance stays project",
);

console.log("client-benchmark.verify: all checks passed");

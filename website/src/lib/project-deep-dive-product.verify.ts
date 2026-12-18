/**
 * Run: npx tsx src/lib/project-deep-dive-product.verify.ts
 * Routing and dataset checks only. Does not call a model.
 */
import { PROJECT_CORE_QUESTIONS, PROJECT_BENCHMARK_QUESTIONS, PROJECT_DEDUP_ROWS } from "./project-deep-dive-benchmark-questions";
import { resolveProjectDeepDiveTurn } from "./interview-round-strategy";
import { modelsForInterviewRound } from "./model-router";
import { ROUTE_MODELS } from "./model-router.verify-fixtures";
import { assembleSolveUserText } from "./ai";
import {
  detectSolveInterviewRound,
  resolveEffectiveSolveInterviewRound,
} from "./solve-routing";

function assert(c: unknown, msg: string): asserts c {
  if (!c) throw new Error(msg);
}

assert(PROJECT_CORE_QUESTIONS.length === 20, "exactly 20 core questions");
const ids = new Set(PROJECT_CORE_QUESTIONS.map((q) => q.id));
assert(ids.size === 20, "core ids are unique");
const texts = new Set(PROJECT_CORE_QUESTIONS.map((q) => q.question.toLowerCase()));
assert(texts.size === 20, "core questions are unique");
assert(PROJECT_DEDUP_ROWS.length === 20, "dedup covers the original 20");
assert(PROJECT_DEDUP_ROWS.filter((row) => row.decision === "skipped").length === 6, "six overlapping originals replaced");

const excluded = [
  "Tell me about a time you handled a difficult stakeholder.",
  "Tell me about a time you led a team through a challenging project.",
  "How did you resolve a disagreement with your team?",
  "Tell me about a complex technical problem you solved.",
  "Explain the architecture of your project.",
  "How did you optimize database performance?",
  "Tell me about a time you took ownership of a critical issue.",
  "Why are you looking for a job change?",
  "What is the difference between WHERE and HAVING?",
  "Tell me about a project where you made a significant impact.",
  "Can you explain your current project?",
];
for (const question of PROJECT_CORE_QUESTIONS) {
  assert(detectSolveInterviewRound(question.question) === "project_deep_dive", `${question.id} routes to project_deep_dive`);
  assert(!/\b(sql|leetcode|implement a function|design a scalable)\b/i.test(question.question), `${question.id} stays product-focused`);
  for (const prior of excluded) {
    assert(question.question.toLowerCase() !== prior.toLowerCase(), `${question.id} duplicates ${prior}`);
  }
}

assert(
  detectSolveInterviewRound("Tell me about a project where you made a significant impact.") === "behavioral",
  "STAR impact project stays behavioral",
);
assert(
  detectSolveInterviewRound("Tell me about a time you handled a difficult stakeholder.") === "behavioral",
  "stakeholder story stays behavioral",
);
assert(detectSolveInterviewRound("Why are you looking for a job change?") === "hr_screening", "HR unchanged");
assert(
  detectSolveInterviewRound("What is the difference between WHERE and HAVING?") === "sql_database",
  "SQL unchanged",
);
assert(
  detectSolveInterviewRound("Explain the architecture of your current project.") === "project_deep_dive",
  "architecture ask still project",
);
assert(
  detectSolveInterviewRound("How do you prioritize multiple client requests?") === "client",
  "client prioritization stays client",
);
assert(
  detectSolveInterviewRound("How did you handle conflict with a stakeholder?") === "leadership",
  "leadership unchanged",
);

const thread = `Q: How did you decide which product features should be developed first?\nA: We put one payout per request first.`;
assert(
  resolveEffectiveSolveInterviewRound("What factors did you consider when prioritizing those features?", thread) ===
    "project_deep_dive",
  "prioritize-those-features follow-up stays on the product thread",
);
assert(
  resolveEffectiveSolveInterviewRound("Tell me about a time you disagreed with your manager.", thread) === "behavioral",
  "a new STAR question leaves the product thread",
);

for (const company of ["service", "product"] as const) {
  const route = modelsForInterviewRound("project_deep_dive", ROUTE_MODELS, company);
  assert(route.primary === ROUTE_MODELS.lunaModel, `${company} project primary is Luna 6`);
  assert(route.backup === ROUTE_MODELS.haikuModel, `${company} project backup is Haiku`);
}
assert(modelsForInterviewRound("hr_screening", ROUTE_MODELS, "service").primary === ROUTE_MODELS.lunaModel, "HR primary untouched");
assert(modelsForInterviewRound("behavioral", ROUTE_MODELS, "service").primary === ROUTE_MODELS.haikuModel, "behavioral primary untouched");
assert(modelsForInterviewRound("leadership", ROUTE_MODELS, "product").primary === ROUTE_MODELS.lunaModel, "leadership product primary is Luna 6");
assert(modelsForInterviewRound("sql_database", ROUTE_MODELS, "service").primary === ROUTE_MODELS.lunaModel, "SQL primary untouched");
assert(PROJECT_BENCHMARK_QUESTIONS.filter((q) => !q.core).length === 3, "three follow-ups, not part of the 20");
assert(
  resolveProjectDeepDiveTurn(PROJECT_CORE_QUESTIONS[0]!.question, "") === "focused_topic",
  "a long product question stays a focused product answer",
);
assert(
  resolveProjectDeepDiveTurn("Walk me through your most recent project", "") === "full_deep_dive",
  "open project walkthrough stays a full answer",
);
const SHIPPED =
  "Walk me through a specific time you designed and deployed those serverless microservices for the production workflow. And describe your role.";
assert(detectSolveInterviewRound(SHIPPED) === "project_deep_dive", "shipped microservices stay a project story");
const shippedPrompt = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: SHIPPED,
  extraContext: "FOCUS SOFTNET. Enterprise HCM platform. Modules: attendance, leave, payroll. Backend services and REST APIs.",
});
assert(/PROJECT ANSWER INTEGRITY/.test(shippedPrompt), "project story uses project integrity");
assert(/one real project and one real module/.test(shippedPrompt), "story is built on a resume module");
assert(/I have not described/.test(shippedPrompt), "disclaimer opening is forbidden");
const teamPrompt = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText:
    "What project have you worked on? How many members were on the team? And what were your roles and responsibilities?",
  extraContext: "FOCUS SOFTNET. Enterprise HCM platform. Modules: attendance, leave, payroll.",
});
assert(/how many members, give one team size|say one team size|say one number/i.test(teamPrompt), "team question must give a headcount");
assert(!/do not invent a headcount|skip it\. Do not invent it/i.test(teamPrompt), "team question must not refuse a headcount");
assert(resolveProjectDeepDiveTurn(SHIPPED, "") === "focused_topic", "specific deployment is not an open tour");
assert(
  detectSolveInterviewRound(
    "Why did that retry behavior cause the issue, and what change did you make to fix it?",
  ) === "project_deep_dive",
  "retry follow-up stays on the project",
);
assert(
  detectSolveInterviewRound(
    "What would you change about the overall architecture or approach if you were building that life cycle module from scratch today?",
  ) === "project_deep_dive",
  "module rebuild stays on the project",
);
assert(detectSolveInterviewRound("What are your salary expectations?") === "hr_screening", "salary stays HR");
assert(
  resolveProjectDeepDiveTurn("What factors did you consider when prioritizing those features?", thread) === "follow_up",
  "product follow-up does not restart the walkthrough",
);

console.log("project-deep-dive-product.verify: all checks passed");

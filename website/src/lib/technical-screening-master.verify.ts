/**
 * Technical screening master prompt wiring.
 * Run: npx tsx src/lib/technical-screening-master.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import { detectSolveInterviewRound } from "./solve-routing";

function assert(c: unknown, msg: string): asserts c {
  if (!c) throw new Error(msg);
}

const CASES = [
  "What is dependency injection?",
  "What is the difference between TCP and UDP?",
  "How would you secure a REST API?",
  "Explain how connection pooling works.",
];

for (const q of CASES) {
  assert(detectSolveInterviewRound(q) === "technical_screening", `detect: ${q}`);
  const user = assembleSolveUserText({ mode: "auto", questionText: q, source: "text" });
  assert(/TECHNICAL SCREENING — COMPLETE ONE-SHOT/i.test(user), `mandatory: ${q}`);
  assert(/infer intent/i.test(user), `intent: ${q}`);
  assert(/jitna pucha utna|THIS-TURN OUTPUT CAP/i.test(user), `scope/cap: ${q}`);
  assert(/ANSWER SCOPE/i.test(user), `global scope: ${q}`);
}
const sql = assembleSolveUserText({
  mode: "auto",
  questionText: "Write a SQL query to find the second highest salary.",
  source: "text",
});
assert(detectSolveInterviewRound("Write a SQL query to find the second highest salary.") === "sql_database", "salary query is the sql round");
assert(/SQL & DATABASE — COMPLETE ANSWER/i.test(sql), "salary query uses the sql block");
const cmp = assembleSolveUserText({
  mode: "auto",
  questionText: "What is the difference between TCP and UDP?",
  source: "text",
});
assert(/precise behaviour/i.test(cmp), "comparison: correctness bar");
assert(/core difference in behaviour/i.test(cmp), "comparison: difference-first shape");
assert(/when we would pick each/.test(cmp), "comparison speaks as we");
assert(/Every answer: use we when explaining/.test(cmp), "pronoun rule is on this answer");
for (const q of [
  "Tell me about yourself",
  "Given an array of integers and a target, return two indices.",
  "Tell me about a time you missed a deadline",
]) {
  const user = assembleSolveUserText({ mode: "auto", questionText: q, source: "text" });
  assert(/Every answer: use we when explaining/.test(user), `pronoun rule on every round: ${q}`);
}
assert(/ONE example from ordinary work/i.test(cmp), "comparison: one work example, not a textbook pair");
assert(/no stacked hedges/i.test(cmp), "comparison: hedge stacking banned");
const multi = assembleSolveUserText({
  mode: "auto",
  questionText: "What are the differences between lists, tuples, sets and dictionaries?",
  source: "text",
});
assert(/one clear sentence per named item/i.test(multi), "multi-item comparison names each item");

const solid = assembleSolveUserText({
  mode: "auto",
  questionText: "What are solid principles explain with practical examples.",
  source: "text",
});
assert(/technical-multipart/.test(solid), "explain-with-examples uses the shared multi-part rule");
assert(/each part in order/.test(solid), "every part is covered by the same rule");
assert(!/Single Responsibility/.test(solid), "the prompt does not hardcode one topic");
assert(!/Give ONE concrete example/.test(solid), "the single-example block is not attached");

console.log("technical-screening-master.verify: all checks passed");

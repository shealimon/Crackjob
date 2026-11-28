/**
 * Candidate-led DSA progression — prompt assembly only, two different problems.
 * Run: npx tsx src/lib/dsa-progressive-interview.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import { resolveCodingInterviewTurn } from "./interview-round-strategy";
import { looksLikeCodingProceedSignal, resolveEffectiveSolveInterviewRound } from "./solve-routing";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function user(
  question: string,
  opts: { ctx?: string; codeLanguage?: string } = {},
) {
  return assembleSolveUserText({
    mode: "auto",
    questionText: question,
    source: "text",
    conversationContext: opts.ctx,
    codeLanguage: opts.codeLanguage ?? "Python",
    companyType: "product",
  });
}

const PROBLEM_A = "Given an array of integers, compute the required result.";
const PROBLEM_B = "Given a directed graph with n nodes, determine the required property.";

const clarifyA = `Q: ${PROBLEM_A}
A: I understand the task. What should I return when the array does not contain a valid answer?`;

const clarifyB = `Q: ${PROBLEM_B}
A: I understand the task. Are the nodes numbered from zero, and is the result a boolean?`;

const solvedA = `Q: ${PROBLEM_A}
A: I will scan the array once.
\`\`\`python
def solve(nums):
    return None
\`\`\`
Time O(n), auxiliary space O(1).`;

for (const [label, q] of [
  ["array", PROBLEM_A],
  ["graph", PROBLEM_B],
] as const) {
  const opening = user(q);
  assert(/CANDIDATE-LED OPENING/.test(opening), `${label}: opening turn`);
  assert(/This reply is not the solution/.test(opening), `${label}: opening is not the full solution`);
  assert(/Do not use a fixed list of questions/.test(opening), `${label}: no hardcoded questions`);
  assert(/Then STOP\. No approach/.test(opening), `${label}: stop before the approach`);
  assert(/Do not invent a return value/.test(opening), `${label}: do not invent a return value`);
  assert(/no code fence/i.test(opening), `${label}: no code on the opening`);
  assert(!/daily sales|second-largest|second largest/i.test(opening), `${label}: no sample problem in the prompt`);
  assert(/Never say "Step 1"/.test(opening), `${label}: forbids speaking stage numbers`);
  assert(resolveCodingInterviewTurn(q, "") === "first_clarify", `${label}: new problem is an opening`);
}

const constraints =
  "Duplicates are allowed. If there is no valid answer, return null. The input size can be up to one million.";
assert(looksLikeCodingProceedSignal(constraints, clarifyA), "constraint answer continues the thread");
assert(
  resolveEffectiveSolveInterviewRound(constraints, clarifyA) === "coding_dsa",
  "constraint answer stays on coding",
);
assert(resolveCodingInterviewTurn(constraints, clarifyA) === "continue", "constraint answer is a continue turn");
const afterConstraints = user(constraints, { ctx: clarifyA });
assert(/CANDIDATE CONTINUES/.test(afterConstraints), "continue block after constraints");
assert(/ONE next stage only/.test(afterConstraints), "one stage after constraints");
assert(/approach only/i.test(afterConstraints), "next stage is the approach");
assert(/No code fence/.test(afterConstraints), "code waits until the approach is in the thread");
assert(/LIVE CODING COMMENTS/.test(afterConstraints), "code stage explains while writing");
assert(
  /on the right side of each important logical line/.test(afterConstraints),
  "comments sit on the right side of important lines",
);
assert(
  /do not count toward the spoken word ceiling/i.test(afterConstraints),
  "spoken comments are not cut to the word ceiling",
);
assert(/No dry run and no complexity/.test(afterConstraints), "dry run stays a later stage");
assert(!/LIVE CODING COMMENTS/.test(user(PROBLEM_A)), "opening turn does not ask for code comments");

const graphConstraints = "Nodes are 0 to n-1. Return true when a cycle exists, otherwise false. n can be up to 100000.";
assert(
  resolveCodingInterviewTurn(graphConstraints, clarifyB) === "continue",
  "graph constraint answer is a continue turn",
);
const afterGraph = user(graphConstraints, { ctx: clarifyB });
assert(/CANDIDATE CONTINUES/.test(afterGraph), "graph problem uses the same continue rules");
assert(!/daily sales|second-largest|second largest/i.test(afterGraph), "graph continue names no sample problem");

const freshOther =
  "Return the count of matching pairs in an integer array. The array length can be large.";
assert(
  resolveCodingInterviewTurn(freshOther, clarifyA) === "first_clarify",
  "a different problem does not continue the previous one",
);
const otherRestart = user(freshOther, { ctx: clarifyA });
assert(/CANDIDATE-LED OPENING/.test(otherRestart), "different problem opens fresh");
assert(!/CANDIDATE CONTINUES/.test(otherRestart), "different problem drops the old thread");

const changed = "What if we also need the answer in O(1) auxiliary space and n can be 10^6?";
assert(resolveCodingInterviewTurn(changed, solvedA) === "follow_up", "constraint change after code is a follow-up");
const adapted = user(changed, { ctx: solvedA });
assert(/reassess the approach/.test(adapted), "requirement change reassesses the approach");

const challenge = "That result is wrong for this input.";
const challenged = user(challenge, { ctx: solvedA });
assert(/Do not agree blindly/.test(challenged), "challenge is evaluated");
assert(/CODING \/ DSA FOLLOW-UP/.test(challenged), "challenge stays on the coding follow-up");
assert(/LIVE CODING COMMENTS/.test(challenged), "a code rewrite still explains while writing");
assert(/slice that is not code stays spoken prose/.test(challenged), "non-code follow-ups stay prose");

const hld = user("Design a URL shortener that must work at global scale for millions of users.");
assert(/STEP 1 ONLY/.test(hld), "HLD opening unchanged");
assert(!/CANDIDATE-LED OPENING/.test(hld), "HLD is not the DSA opening");

console.log("dsa-progressive-interview.verify: all checks passed");

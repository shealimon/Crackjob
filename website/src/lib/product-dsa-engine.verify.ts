/**
 * Product-Based DSA interview answer engine — prompt assembly + intent routing
 * (no live model calls). Run: npx tsx src/lib/product-dsa-engine.verify.ts
 *
 * Maps the spec's acceptance criteria to deterministic prompt contracts:
 * lifecycle stages, interviewer-intent → candidate-response routing,
 * universal categories, follow-ups/hints/changes, experience depth,
 * candidate-side-only output, and Service/other-round preservation.
 */
import { assembleSolveUserText } from "./ai";
import {
  resolveProductDsaIntent,
  type ProductDsaIntent,
} from "./dsa-company-strategy";
import { detectSolveInterviewRound } from "./solve-routing";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const TWO_SUM =
  "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.";
const clarifyThread = `Q: ${TWO_SUM}\nA: So, if I understand correctly, we need to return the indices of a pair that adds up to the target. Is exactly one solution guaranteed?`;
const approachThread = `Q: ${TWO_SUM}\nA: I will scan once with a hash map from value to index, checking the complement for each element.`;
const solvedThread = `Q: ${TWO_SUM}\nA: I will scan once with a hash map.\n\`\`\`python\ndef two_sum(nums, target):\n    seen = {}\n    for i, x in enumerate(nums):\n        if target - x in seen:\n            return [seen[target - x], i]\n        seen[x] = i\n\`\`\``;

function user(
  question: string,
  opts: { ctx?: string; companyType?: "product" | "service"; years?: number } = {},
) {
  return assembleSolveUserText({
    mode: "auto",
    questionText: question,
    source: "text",
    conversationContext: opts.ctx,
    codeLanguage: "Python",
    companyType: opts.companyType ?? "product",
    liveExperience:
      opts.years === undefined
        ? undefined
        : { years: opts.years, band: opts.years <= 2 ? "early" : opts.years <= 9 ? "mid" : "senior", source: "profile" },
  });
}

// ── §3 Interviewer intent → candidate response routing ─────────────────────
const INTENT_CASES: Array<[string, string, ProductDsaIntent]> = [
  ["new problem", TWO_SUM, "new_problem"],
  ["explain in own words", "Can you explain the problem in your own words?", "new_problem"],
  ["pure confirmation", "Yes, that's correct.", "confirmation"],
  ["go ahead", "Go ahead.", "confirmation"],
  ["constraint: duplicates", "The array can contain duplicates.", "constraint_answer"],
  ["constraint: assume valid", "Assume all inputs are valid.", "constraint_answer"],
  ["constraint: large input", "The input can be up to 10^6 elements.", "constraint_answer"],
  ["hint", "Try using a sliding window here.", "hint"],
  ["hint considered", "Have you considered a hash map for this?", "hint"],
  ["challenge wrong", "That solution is wrong for duplicate values.", "challenge"],
  ["challenge sure", "Are you sure that works?", "challenge"],
  ["code request", "Can you implement this approach now?", "code_request"],
  ["code request write", "Let's write the code.", "code_request"],
  ["code question variable", "Why are you using this variable here?", "code_question"],
  ["code question condition", "What does this condition do?", "code_question"],
  ["code question simplify", "Can you simplify this implementation?", "code_question"],
  ["optimization further", "Can you optimize this further?", "optimization_request"],
  ["optimization O(1) space", "Can you solve it with O(1) extra space?", "optimization_request"],
  ["optimization no recursion", "Can you do this without recursion, using an iterative approach?", "optimization_request"],
  ["optimization alternative", "Can you suggest an alternative algorithm?", "optimization_request"],
  ["complexity time", "What is the time complexity of your solution?", "complexity_question"],
  ["complexity why", "Why is the time complexity O(n) here?", "complexity_question"],
  ["complexity stack", "What is the recursion stack space?", "complexity_question"],
  ["variation return all", "Return all valid solutions instead of just one.", "problem_change"],
  ["variation what-if need", "What if we also need the answer sorted by start time?", "problem_change"],
  ["dry run", "Can you dry-run this input through your code?", "dry_run_request"],
  ["dry run value", "What is the value of left at this point in the next iteration?", "dry_run_request"],
  ["edge empty", "What if the input array is empty?", "edge_case_question"],
  ["edge duplicates", "What if all values are negative?", "edge_case_question"],
  ["edge cases ask", "Can you identify any edge cases for this?", "edge_case_question"],
  ["correctness invariant", "What is the invariant your algorithm maintains?", "correctness_question"],
  ["correctness why works", "Why does this algorithm always work?", "correctness_question"],
  ["example walkthrough", "Can you walk me through this example?", "example_or_observation"],
  ["approach why DS", "Why did you choose this data structure?", "approach_question"],
  ["approach intuition", "Can you explain the intuition behind this approach?", "approach_question"],
  ["approach brute force", "Can you think of a brute-force solution first?", "approach_question"],
  ["approach trade-offs", "What are the trade-offs of this approach?", "approach_question"],
];
for (const [label, q, expected] of INTENT_CASES) {
  const got = resolveProductDsaIntent(q, solvedThread);
  assert(got === expected, `intent ${label}: expected ${expected}, got ${got} ("${q}")`);
}

// ── Lifecycle prompt contracts (assembled user text, Product) ───────────────
const first = user(TWO_SUM);
assert(/PRODUCT-BASED PROBLEM-SOLVING/.test(first), "product lifecycle block on first turn");
assert(/understand and clarify → examples and observations/.test(first), "lifecycle stages present (internal)");
assert(/straightforward approach when it helps/.test(first) && /problem variations/.test(first), "full lifecycle incl. optimization/variations");
assert(/INTENT FOR THIS TURN \(new_problem/.test(first), "first turn intent = new_problem");
assert(/Restate it naturally/.test(first) && /Is exactly one|clarifications whose answers would change/.test(first), "step 1: restate + material clarifications only");
assert(/Then STOP\. No approach/.test(first), "first turn still does not jump to code");
assert(/Pattern vocabulary/.test(first) && /sliding window/.test(first) && /union find/.test(first) && /never category scripts/i.test(first), "universal patterns, no category scripts");
assert(/Never generate interviewer lines/.test(first) && /Never restart the framework/.test(first), "candidate-side only, no simulation, no restart");
assert(!/SERVICE-BASED/.test(first), "product turn has no service block");

const afterConfirm = user("Yes, that's correct.", { ctx: clarifyThread });
assert(/INTENT FOR THIS TURN \(confirmation/.test(afterConfirm), "confirmation intent in prompt");
assert(/do not re-ask, do not restart/.test(afterConfirm), "confirmation moves one stage forward");
assert(/CANDIDATE CONTINUES/.test(afterConfirm), "confirmation continues the phased thread");

const afterConstraint = user("Duplicates are allowed and n can be up to 100000.", { ctx: clarifyThread });
assert(/INTENT FOR THIS TURN \(constraint_answer/.test(afterConstraint), "constraint intent in prompt");
assert(/confirmed fact/.test(afterConstraint), "constraint folded in, not re-litigated");

const hintTurn = user("Try using a hash map here.", { ctx: approachThread });
assert(/INTENT FOR THIS TURN \(hint/.test(hintTurn) && /Incorporate the hint visibly/.test(hintTurn), "hint incorporated, not restarted");

const codeTurn = user("Can you implement this approach now?", { ctx: approachThread });
assert(/INTENT FOR THIS TURN \(code_request/.test(codeTurn), "code request intent in prompt");
assert(/complete executable code now/.test(codeTurn) && /do not substitute an approach-only reply/.test(codeTurn), "code request yields code, not approach");

const codeQ = user("Why are you using this variable here?", { ctx: solvedThread });
assert(/INTENT FOR THIS TURN \(code_question/.test(codeQ) && /Preserve the code context/.test(codeQ), "code question answered against existing code");

const dryRun = user("Can you dry-run this input through your code?", { ctx: solvedThread });
assert(/INTENT FOR THIS TURN \(dry_run_request/.test(dryRun) && /initial values/.test(dryRun) && /state changes/.test(dryRun), "dry run traces state");

const complexity = user("What is the time complexity of your solution?", { ctx: solvedThread });
assert(/INTENT FOR THIS TURN \(complexity_question/.test(complexity) && /derive it from the actual implementation/.test(complexity), "complexity from actual code");
assert(/CODING \/ DSA FOLLOW-UP/.test(complexity), "complexity is a follow-up slice, not a re-solve");

const optimize = user("Can you optimize this further?", { ctx: solvedThread });
assert(/INTENT FOR THIS TURN \(optimization_request/.test(optimize), "optimization intent");
assert(/never invent an optimization/.test(optimize) && /recalculate complexity/.test(optimize), "honest optimization + recalculated complexity");

const variation = user("Return all valid solutions instead of just one.", { ctx: solvedThread });
assert(/INTENT FOR THIS TURN \(problem_change/.test(variation) && /modify only those parts/.test(variation) && /Do not solve the original problem again/.test(variation), "variation modifies, does not restart");

const challenge = user("That solution is wrong for duplicate values.", { ctx: solvedThread });
assert(/INTENT FOR THIS TURN \(challenge/.test(challenge) && /before agreeing/.test(challenge), "challenge evaluated, not blindly accepted");

const correctness = user("What is the invariant your algorithm maintains?", { ctx: solvedThread });
assert(/INTENT FOR THIS TURN \(correctness_question/.test(correctness) && /no formal mathematical proof unless/i.test(correctness), "concise correctness, no forced proof");

const edge = user("What if the input array is empty?", { ctx: solvedThread });
assert(/INTENT FOR THIS TURN \(edge_case_question/.test(edge) && /whether the current code already handles it/.test(edge), "edge case checked against code");

// ── Universal categories: same engine, no per-category scripts ─────────────
const CATEGORY_PROBLEMS = [
  "Given a string, find the first non-repeating character using hashing.",
  "Given a sorted array, use two pointers to find a pair with the given sum.",
  "Find the maximum sum subarray of size k using a sliding window.",
  "Given a binary tree, return its inorder traversal.",
  "Given a graph with n nodes and edges, find the shortest path using BFS.",
  "Implement a function to compute the nth Fibonacci number using dynamic programming with memoization.",
  "Given k sorted linked lists, merge them into one sorted list using a min heap and return its head.",
  "Implement a trie with insert, search, and startsWith operations.",
  "Given edges between nodes, use union find to detect a cycle in the graph.",
  "Given an integer, count the number of set bits using bit manipulation.",
  "Given a matrix of 0s and 1s, find the largest square of 1s.",
  "Implement a stack that supports push, pop, top, and retrieving the minimum element in O(1) time.",
  "Given a string, generate all permutations using backtracking.",
  "Given an array of activities with start and end times, find the maximum number that can be performed using a greedy approach.",
];
for (const q of CATEGORY_PROBLEMS) {
  assert(detectSolveInterviewRound(q) === "coding_dsa", `category routes to DSA: ${q.slice(0, 44)}`);
  const t = user(q);
  assert(/PRODUCT-BASED PROBLEM-SOLVING/.test(t) && /Pattern vocabulary/.test(t), `universal engine (no category script): ${q.slice(0, 44)}`);
}

// ── Experience depth adapts reasoning, not length/system-design ────────────
assert(/0–2y calibration/.test(user(TWO_SUM, { years: 1 })), "0-2y depth in prompt");
assert(/3–5y calibration/.test(user(TWO_SUM, { years: 4 })), "3-5y depth in prompt");
assert(/6–9y calibration/.test(user(TWO_SUM, { years: 8 })), "6-9y depth in prompt");
assert(/10\+y calibration/.test(user(TWO_SUM, { years: 12 })), "10+y depth in prompt");
assert(/Never pull system design/.test(user(TWO_SUM, { years: 12 })), "senior depth never imports system design");

// ── Service strategy + other rounds preserved ────────────────────────────────
const svc = user(TWO_SUM, { companyType: "service" });
assert(/SERVICE-BASED DIRECT SOLUTION/.test(svc) && !/PRODUCT-BASED PROBLEM-SOLVING/.test(svc), "service strategy preserved, no product engine");
const hr = user("Tell me about yourself.", { companyType: "product" });
assert(/HR \/ RECRUITER SCREENING/.test(hr) && !/PRODUCT-BASED PROBLEM-SOLVING/.test(hr), "HR unaffected by product DSA engine");
const hld = user("Design a URL shortener that must work at global scale for millions of users.", { companyType: "product" });
assert(/STEP 1 ONLY/.test(hld) && !/PRODUCT-BASED PROBLEM-SOLVING/.test(hld), "HLD unaffected");

console.log("product-dsa-engine.verify: all checks passed");

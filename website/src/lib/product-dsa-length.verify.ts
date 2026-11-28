/**
 * Product-Based DSA response length + inline code comments — prompt assembly
 * only (no live model calls). Run: npx tsx src/lib/product-dsa-length.verify.ts
 *
 * Acceptance mapping: first response 25–45 words / ≤2 questions, stage word
 * targets, no premature code, focused follow-ups, right-side 3–10 word code
 * comments with executable code, concise bold-label complexity, dry-run table,
 * experience = depth not length, Service + other rounds preserved.
 */
import { assembleSolveUserText } from "./ai";
import {
  buildProductDsaLengthBlock,
  resolveProductDsaIntent,
} from "./dsa-company-strategy";
import {
  buildDsaCodingInterviewStepsSection,
  buildServiceDsaInterviewStepsSection,
} from "./interview-round-strategy";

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
        : { years: opts.years, band: opts.years <= 2 ? "early" : "senior", source: "profile" },
  });
}

// ── First response ───────────────────────────────────────────────────────────
const first = user(TWO_SUM);
assert(/First response to a new problem: 25–45 words total/.test(first), "first response 25-45 words");
assert(/at most 2 short clarification questions/.test(first), "max 2 clarification questions");
assert(/No algorithms, no brute force, no complexity, no code/.test(first), "first response: no algorithm/code/complexity");
assert(/overrides the generic seconds-based THIS-TURN ANSWER LENGTH/.test(first), "product length overrides generic seconds target");
assert(/Then STOP\. No approach/.test(first), "no premature solution on first turn");
assert(!/PRODUCT INLINE CODE COMMENTS/.test(first), "no code-comment block before code exists");

// ── Continue (one stage, stage rows) ─────────────────────────────────────────
const cont = user("Yes, exactly one solution. Any order is fine.", { ctx: clarifyThread });
assert(/Deliver ONE stage only and use only its row/.test(cont), "continue delivers one stage");
assert(/acknowledging a confirmation or constraint answer 10–25 words/.test(cont), "acknowledgement 10-25");
assert(/initial\/brute-force approach 30–60 words/.test(cont), "brute force 30-60 (+complexity sub-row)");
assert(/optimized approach 40–70 words/.test(cont), "optimized approach 40-70");
assert(/algorithm-selection justification 20–40 words/.test(cont), "justification 20-40");
assert(/correctness explanation 30–60 words/.test(cont), "correctness 30-60");
assert(/dry run 30–70 words/.test(cont), "dry run 30-70");
assert(/time complexity 15–30 words and auxiliary space 15–30 words/.test(cont), "complexity rows 15-30 each");
assert(/PRODUCT INLINE CODE COMMENTS/.test(cont), "inline comment rules present when code may be written");
assert(/SAME line, on the right side/.test(cont) && /3–10 words/.test(cont), "right-side inline comments 3-10 words");
assert(/code stays executable/.test(cont) && /identical in behaviour with the comments removed/.test(cont), "comments never change logic; code executable");
assert(/5–15 words per logical block/.test(cont), "while-coding spoken lead-ins 5-15 words per block");
assert(/supersedes any earlier before-block/.test(cont), "product inline style supersedes shared before-block style");
assert(/must implement exactly the approach already agreed/.test(cont), "code matches explained approach");
assert(!/immediately before each meaningful line/.test(cont), "no conflicting before-line comment placement");
assert(!/including I'll and I'm|explain-while-coding narration/.test(cont), "no first-person narration inside code");

// ── System prompt (also governs screenshot-only Product turns) ──────────────
const productSteps = buildDsaCodingInterviewStepsSection();
assert(/right side of each important line/.test(productSteps), "system: right-side comments");
assert(!/comment immediately before each meaningful line/.test(productSteps), "system: no before-line comments");
assert(/First response 25–45 words with at most 2 short clarification questions/.test(productSteps), "system: first response target");
assert(/Optimized approach 40–70 words/.test(productSteps) && /Dry run 30–70 words/.test(productSteps), "system: stage targets");
assert(/\*\*Auxiliary Space:\*\* O\(\.\.\.\)/.test(productSteps), "system: concise complexity format");
assert(!buildServiceDsaInterviewStepsSection().includes("Spoken length targets"), "system: service steps untouched");

// ── Follow-up rows by intent ─────────────────────────────────────────────────
const rows: Array<[string, string, RegExp]> = [
  ["complexity", "What is the time complexity of your solution?", /\*\*Time Complexity:\*\* O\(\.\.\.\), <short reason>/],
  ["dry run", "Can you dry-run this input through your code?", /Dry run: 30–70 words/],
  ["optimize", "Can you optimize this further?", /Optimization \(or alternative-approach\) explanation: 30–60 words/],
  ["edge", "What if the input array is empty?", /Edge-case explanation: 15–35 words/],
  ["correctness", "What is the invariant your algorithm maintains?", /Correctness explanation: 30–60 words/],
  ["code line", "Why are you using this variable here?", /15–35 words if factual/],
  ["hint", "Try using a hash map here.", /Hint acknowledgement and the reasoning it changes: 15–40 words/],
  ["change", "Return all valid solutions instead of just one.", /explain the necessary adjustment in 30–60 words/],
  ["challenge", "That solution is wrong for duplicate values.", /Code-correction \/ challenge explanation: 15–40 words/],
  ["example", "Can you walk me through this example?", /Problem observations \/ example walk-through: 20–40 words/],
];
for (const [label, q, re] of rows) {
  const t = user(q, { ctx: solvedThread });
  assert(re.test(t), `follow-up length row: ${label} (${re})`);
  assert(/PRODUCT DSA RESPONSE LENGTH/.test(t), `length block present: ${label}`);
}

const complexityTurn = user("What is the time complexity of your solution?", { ctx: solvedThread });
assert(/\*\*Auxiliary Space:\*\*/.test(complexityTurn), "auxiliary space bold label format");
assert(/do not repeat complexity in later follow-ups unless requested/.test(complexityTurn), "complexity not repeated every follow-up");

const dryRunTurn = user("Can you dry-run this input through your code?", { ctx: solvedThread });
assert(/compact table \(iteration \| key variables \| result\)/.test(dryRunTurn), "dry run may use compact table");
assert(/Never auto-attach a lengthy dry run/.test(dryRunTurn), "no automatic lengthy dry run");

const codeTurn = user("Can you implement this approach now?", { ctx: approachThread });
assert(/Code turn: spoken lead-ins outside the fence are 5–15 words per logical block/.test(codeTurn), "code turn spoken length");
assert(resolveProductDsaIntent("Can you implement this approach now?", approachThread) === "code_request", "code turn intent");

// ── Length builder units ─────────────────────────────────────────────────────
assert(/25–45 words/.test(buildProductDsaLengthBlock({ turn: "first_clarify", intent: "new_problem" })), "builder first row");
assert(/Simple follow-up: 15–35 words \(1–3 sentences\)/.test(buildProductDsaLengthBlock({ turn: "follow_up", intent: "generic_follow_up" })), "simple follow-up 1-3 sentences");
assert(/Technical why\/how follow-up: 30–60 words \(2–4 sentences\)/.test(buildProductDsaLengthBlock({ turn: "follow_up", intent: "generic_follow_up" })), "technical follow-up 2-4 sentences");

// ── Experience affects depth, not word count ─────────────────────────────────
const junior = user(TWO_SUM, { years: 1 });
const senior = user(TWO_SUM, { years: 12 });
assert(/25–45 words total/.test(junior) && /25–45 words total/.test(senior), "same first-response range at both experience levels");
assert(/experience changes depth inside these ranges, never the word count by itself/.test(senior), "depth-not-length rule");

// ── Service + other rounds preserved ─────────────────────────────────────────
const svcFirst = user(TWO_SUM, { companyType: "service" });
assert(/SERVICE-BASED DIRECT SOLUTION/.test(svcFirst), "service direct block intact");
assert(!/PRODUCT DSA RESPONSE LENGTH/.test(svcFirst) && !/PRODUCT INLINE CODE COMMENTS/.test(svcFirst), "service gets no product length/comment blocks");
const svcContinue = user("Yes, exactly one solution. Any order is fine.", { ctx: clarifyThread, companyType: "service" });
assert(/SERVICE-BASED SOLUTION/.test(svcContinue) && !/PRODUCT INLINE CODE COMMENTS/.test(svcContinue), "service continue keeps its own comment style");
const hr = user("Tell me about yourself.", { companyType: "product" });
assert(/HR \/ RECRUITER SCREENING/.test(hr) && !/PRODUCT DSA RESPONSE LENGTH/.test(hr), "HR unaffected");

console.log("product-dsa-length.verify: all checks passed");

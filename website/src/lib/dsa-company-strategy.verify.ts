/**
 * Company-type DSA strategy — prompt assembly only (no live model calls).
 * Run: npx tsx src/lib/dsa-company-strategy.verify.ts
 *
 * Covers the 10 representative problems from the spec for both Settings
 * company types, follow-up behaviour, experience tiers, and non-DSA isolation.
 * Live-model output quality (all providers) must be spot-checked separately —
 * the strategy blocks are model-agnostic user-message text by construction.
 */
import { assembleSolveUserText } from "./ai";
import {
  resolveDsaCompanyStrategy,
  resolveDsaExperienceTier,
  SERVICE_DSA_APPROACH_LABELS,
  SERVICE_DSA_STEP_HEADINGS,
} from "./dsa-company-strategy";
import { buildDsaCodingUserMandatoryBlock } from "./interview-round-strategy";
import { promptModelKey } from "./interview-prompt-composition";
import { selectSolveSystemPrompt } from "./prompts";
import { detectSolveInterviewRound } from "./solve-routing";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const PROBLEMS = [
  "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.",
  "Given a string s containing just the characters '(', ')', '{', '}', '[' and ']', determine if the input string is valid.",
  "Given a string s, find the length of the longest substring without repeating characters.",
  "Given an array of intervals where intervals[i] = [starti, endi], merge all overlapping intervals and return the non-overlapping intervals.",
  "Given a sorted array of distinct integers and a target value, return the index if the target is found using binary search, or -1 if not.",
  "Given an integer array nums, find the subarray with the largest sum using Kadane's algorithm and return its sum.",
  "Given an m x n 2D binary grid which represents a map of '1's (land) and '0's (water), return the number of islands using DFS or BFS.",
  "Given the head of a singly linked list, reverse the list and return the reversed list.",
  "Design an LRU cache class with get and put in O(1) using a hash map and a doubly linked list — implement it as coding.",
  "Given coins of different denominations and an amount, return the fewest number of coins needed using dynamic programming (coin change).",
] as const;

function user(
  question: string,
  opts: {
    ctx?: string;
    companyType?: "product" | "service";
    years?: number;
  } = {},
) {
  return assembleSolveUserText({
    mode: "auto",
    questionText: question,
    source: "text",
    conversationContext: opts.ctx,
    codeLanguage: "Python",
    companyType: opts.companyType,
    liveExperience:
      opts.years === undefined
        ? undefined
        : {
            years: opts.years,
            band: opts.years <= 2 ? "early" : opts.years <= 9 ? "mid" : "senior",
            source: "profile",
          },
  });
}

assert(resolveDsaCompanyStrategy("service") === "service", "service resolves");
assert(resolveDsaCompanyStrategy("product") === "product", "product resolves");
assert(resolveDsaCompanyStrategy(undefined) === "service", "absent setting defaults to service");
assert(resolveDsaExperienceTier({ years: 1 }) === 0, "0-2y tier");
assert(resolveDsaExperienceTier({ years: 4 }) === 1, "3-5y tier");
assert(resolveDsaExperienceTier({ years: 8 }) === 2, "6-9y tier");
assert(resolveDsaExperienceTier({ years: 12 }) === 3, "10+y tier");

for (const q of PROBLEMS) {
  assert(detectSolveInterviewRound(q) === "coding_dsa", `round stays coding_dsa: ${q.slice(0, 40)}`);

  const svc = user(q, { companyType: "service" });
  assert(/SERVICE-BASED DIRECT SOLUTION/.test(svc), `service direct block: ${q.slice(0, 40)}`);
  assert(/complete, executable code in the CODE LANGUAGE \(Settings\)/.test(svc), "service: complete executable code required");
  assert(/never pseudocode/i.test(svc), "service: no pseudocode");
  let headingAt = -1;
  for (const heading of SERVICE_DSA_STEP_HEADINGS) {
    const at = svc.indexOf(`\n${heading}\n`);
    assert(at > headingAt, `service: six-step heading in order: ${heading}`);
    headingAt = at;
  }
  assert(!/\*\*Approach:\*\*|\*\*Code:\*\*|\*\*Complexity:\*\*/.test(svc), "service: old four-heading format gone");
  assert(/There is NO Problem Understanding step/.test(svc) && !/1–2 sentences on what the problem requires/.test(svc), "service: no problem understanding / restating");
  assert(/APPROACH FOR THIS TURN: Optimized Solution \(the default\)/.test(svc), "service: optimized by default");
  assert(svc.includes(SERVICE_DSA_APPROACH_LABELS.optimized) && svc.includes(SERVICE_DSA_APPROACH_LABELS.bruteForce), "service: approach type labels");
  assert(/Usually 3–6 trace rows/.test(svc) && /The dry run must match the actual code/.test(svc), "service: short dry run that matches the code");
  assert(/show them as a small markdown table/.test(svc) && /a last column named Action/.test(svc), "service: dry run is a small table");
  assert(/\*\*Time Complexity:\*\* O\(\.\.\.\)/.test(svc) && /\*\*Space Complexity:\*\* O\(\.\.\.\)/.test(svc), "service: Time/Space complexity lines");
  assert(/never force a case that does not apply/.test(svc), "service: only relevant edge cases");
  assert(/expected output for the dry-run input/.test(svc), "service: final output section");
  assert(/SAME line, on the right side/.test(svc) && /SERVICE INLINE CODE COMMENTS/.test(svc) && !/PRODUCT INLINE CODE COMMENTS/.test(svc), "service: right-side inline comments, not product style");
  assert(/Easy — very short/.test(svc) && /Medium —/.test(svc) && /Hard —/.test(svc), "service: difficulty adaptation");
  assert(/Never claim the code was tested or executed/.test(svc), "service: no tested/executed claim");
  assert(/do not invent input constraints/i.test(svc), "service: no invented constraints");
  assert(/BEFORE ANSWERING \(internal only/.test(svc) && /never call another model/.test(svc), "service: silent internal validation, no extra model");
  assert(!/This reply is not the solution/.test(svc), "service: no clarify-only opening");
  assert(!svc.includes(buildDsaCodingUserMandatoryBlock({ turn: "first_clarify" })), "service: product opening not used");

  const prod = user(q, { companyType: "product" });
  assert(prod.includes(buildDsaCodingUserMandatoryBlock({ turn: "first_clarify" })), "product: existing opening verbatim");
  assert(/PRODUCT-BASED PROBLEM-SOLVING/.test(prod), "product: structured strategy block");
  assert(/Then STOP\. No approach/.test(prod), "product: first turn still stops before solution");
  assert(!/SERVICE-BASED/.test(prod), "product: no service block");

  const def = user(q);
  assert(/SERVICE-BASED DIRECT SOLUTION/.test(def) && !/PRODUCT-BASED PROBLEM-SOLVING/.test(def), "default (unset) = service flow");
}

// Service continue: interviewer answered clarifications -> full solution in one reply, not one drip stage.
const clarifyThread = `Q: ${PROBLEMS[0]}\nA: Before I start, is exactly one solution guaranteed, and may I return the indices in any order?`;
const svcContinue = user("Yes, exactly one solution. Any order is fine. Go ahead.", {
  ctx: clarifyThread,
  companyType: "service",
});
assert(/SERVICE-BASED SOLUTION/.test(svcContinue), "service continue block");
assert(/do not drip it across approach-only/i.test(svcContinue), "service continue delivers in one reply");
assert(
  SERVICE_DSA_STEP_HEADINGS.every((heading) => svcContinue.includes(`\n${heading}\n`)) && /SERVICE INLINE CODE COMMENTS/.test(svcContinue),
  "service continue keeps the six-step format + inline comments",
);
assert(!/THIS-TURN OUTPUT CAP \(Coding \/ DSA continue\)/.test(svcContinue), "service continue drops the one-stage cap");

const prodContinue = user("Yes, exactly one solution. Any order is fine. Go ahead.", {
  ctx: clarifyThread,
  companyType: "product",
});
assert(/CANDIDATE CONTINUES/.test(prodContinue) && /ONE next stage only/.test(prodContinue), "product continue keeps phased flow");

// Follow-ups (both types): slice only, context preserved, no solution re-delivery.
const solvedThread = `Q: ${PROBLEMS[0]}\nA: I will use a hash map of value to index and scan once.\n\`\`\`python\ndef two_sum(nums, target):\n    return []\n\`\`\`\nTime O(n), space O(n).`;
for (const companyType of ["service", "product"] as const) {
  const fu = user("What is the time complexity?", { ctx: solvedThread, companyType });
  assert(/CODING \/ DSA FOLLOW-UP/.test(fu), `${companyType} follow-up block`);
  assert(!/DIRECT SOLUTION|PRODUCT-BASED PROBLEM-SOLVING/.test(fu) || companyType === "product", `${companyType} follow-up is not a fresh solution turn`);
  const opt = user("Can you optimize the space complexity?", { ctx: solvedThread, companyType });
  assert(/CODING \/ DSA FOLLOW-UP/.test(opt), `${companyType} optimization follow-up stays a slice`);
  const changed = user("What if the array is now sorted and n can be 10^6?", { ctx: solvedThread, companyType });
  assert(/reassess the approach/i.test(changed), `${companyType} constraint change reassesses, no restart`);
}

// Service follow-ups: only the asked slice / only the changed code section.
const svcFu = user("What is the time complexity?", { ctx: solvedThread, companyType: "service" });
assert(/do NOT regenerate the complete original solution/i.test(svcFu), "service follow-up: no full re-delivery");
assert(/provide only the relevant updated code or changed section/i.test(svcFu), "service follow-up: changed section only");
assert(!/SERVICE ONE-SHOT OUTPUT FORMAT/.test(svcFu), "service follow-up does not force the one-shot format");

// Experience depth changes reasoning, and forbids inflating DSA into system design.
const junior = user(PROBLEMS[0], { companyType: "product", years: 1 });
const senior = user(PROBLEMS[0], { companyType: "product", years: 12 });
assert(/0–2y calibration/.test(junior) && /10\+y calibration/.test(senior), "experience tiers reach the DSA block");
assert(/Never pull system design/.test(junior) && /Never pull system design/.test(senior), "no system-design inflation at any tier");
assert(!/based on your .* years/i.test(junior + senior), "calibration never spoken aloud");

// Non-DSA rounds are untouched by the company-type DSA strategy.
const hr = user("Tell me about yourself.", { companyType: "service" });
assert(/HR \/ RECRUITER SCREENING/.test(hr) && !/SERVICE-BASED|PRODUCT-BASED PROBLEM-SOLVING/.test(hr), "HR unaffected by DSA strategy");
const hld = user("Design a URL shortener that must work at global scale for millions of users.", { companyType: "service" });
assert(/STEP 1 ONLY/.test(hld) && !/SERVICE-BASED DIRECT/.test(hld), "HLD unaffected");
const lld = user("Design a parking lot with multiple floors and different spot types — LLD.", { companyType: "service" });
assert(/STAGE 1 ONLY/.test(lld) && !/SERVICE-BASED DIRECT/.test(lld), "LLD unaffected");

// Code language stays Settings-driven; screenshot lead-in agrees with the service strategy.
const javaSys = selectSolveSystemPrompt({ questionText: PROBLEMS[0], codeLanguage: "Java", companyType: "service" });
assert(/CODE LANGUAGE: runnable code uses Java in a `java` fence/.test(javaSys), "code language from Settings");
const shotService = selectSolveSystemPrompt({ imageBase64: "x", companyType: "service" });
assert(/service-based DSA strategy/.test(shotService) && !/ask only the essential questions/.test(shotService), "screenshot-only service lead-in consistent");
const shotProduct = selectSolveSystemPrompt({ imageBase64: "x", companyType: "product" });
assert(/ask only the essential questions/.test(shotProduct), "screenshot-only product lead-in unchanged");

// Strategy is model-agnostic user text; all supported providers keep their adapters.
for (const model of ["gpt-6-luna", "gpt-6.1-sol", "kimi-k3.1-pro"]) {
  assert(promptModelKey(model) !== null, `model adapter exists: ${model}`);
}

console.log("dsa-company-strategy.verify: all checks passed");

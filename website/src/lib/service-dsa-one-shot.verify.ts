/**
 * Service-Based DSA / Coding one-shot strategy — prompt assembly only
 * (no live model calls). Run: npx tsx src/lib/service-dsa-one-shot.verify.ts
 *
 * Spec: complete interview-ready answer in one response, six headings in order —
 * Step 1: Approach / Logic → Step 2: Optimized / Brute Force Code (mandatory
 * "Approach Type" label before the code, Settings language) → Step 3: Dry Run →
 * Step 4: Time and Space Complexity → Step 5: Edge Cases → Step 6: Final Output.
 * No Problem Understanding step. Optimized by default; brute force / both only
 * on an explicit interviewer request. Product-Based flow preserved verbatim.
 */
import { assembleSolveUserText } from "./ai";
import { looksLikeExplicitDatabaseAsk } from "./database-language-context";
import {
  asksForAlternateServiceSolution,
  buildServiceDsaAnswerLengthBlock,
  buildServiceDsaApproachDirective,
  buildServiceDsaContinueBlock,
  buildServiceDsaDirectBlock,
  buildServiceDsaFollowUpBlock,
  buildServiceDsaInlineCommentBlock,
  resolveServiceDsaApproachMode,
  resolveServiceDsaTurn,
  SERVICE_DSA_APPROACH_LABELS,
  SERVICE_DSA_CONTINUE_OUTPUT_CAP,
  SERVICE_DSA_OUTPUT_CAP,
  SERVICE_DSA_STEP_HEADINGS,
  threadHasDeliveredDsaSolution,
} from "./dsa-company-strategy";
import {
  buildDsaCodingInterviewStepsSection,
  buildDsaCodingUserMandatoryBlock,
  buildDsaLiveCodingCommentRules,
  buildInterviewRoundStrategySection,
  buildServiceDsaInterviewStepsSection,
} from "./interview-round-strategy";
import { buildInteractiveExperienceSystemSection } from "./live-experience";
import { selectSolveSystemPrompt } from "./prompts";
import {
  detectSolveInterviewRound,
  getAnswerMaxTokens,
  looksLikeCodingThreadFollowUp,
  looksLikeNewShortCodingProblem,
  resolveEffectiveSolveInterviewRound,
} from "./solve-routing";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const TWO_SUM =
  "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.";

function user(
  question: string,
  opts: { ctx?: string; companyType?: "product" | "service"; codeLanguage?: string } = {},
) {
  return assembleSolveUserText({
    mode: "auto",
    questionText: question,
    source: "text",
    conversationContext: opts.ctx,
    codeLanguage: opts.codeLanguage ?? "Python",
    companyType: opts.companyType ?? "service",
  });
}

/** Every required heading appears as its own line, in the required order. */
function assertSixStepsInOrder(text: string, label: string) {
  let cursor = -1;
  for (const heading of SERVICE_DSA_STEP_HEADINGS) {
    const at = text.indexOf(`\n${heading}\n`);
    assert(at !== -1, `${label}: heading on its own line: ${heading}`);
    assert(at > cursor, `${label}: heading in order: ${heading}`);
    cursor = at;
  }
}

// ── Exact heading sequence and labels (spec §5) ──────────────────────────────
assert(
  SERVICE_DSA_STEP_HEADINGS.join(" | ") ===
    "**Step 1: Approach / Logic** | **Step 2: Optimized / Brute Force Code** | **Step 3: Dry Run** | **Step 4: Time and Space Complexity** | **Step 5: Edge Cases** | **Step 6: Final Output**",
  "exact six-step heading sequence",
);
assert(SERVICE_DSA_APPROACH_LABELS.optimized === "**Approach Type: Optimized Solution**", "optimized label text");
assert(SERVICE_DSA_APPROACH_LABELS.bruteForce === "**Approach Type: Brute Force Solution**", "brute force label text");

// ── Direct block: full six-step format ───────────────────────────────────────
const direct = buildServiceDsaDirectBlock({ tier: 1 });
assertSixStepsInOrder(direct, "direct block");
// No Problem Understanding step, no restating — and none of the instructions that used to ask for one.
assert(/There is NO Problem Understanding step/.test(direct), "no Problem Understanding step");
assert(/never restate, summarise, or rephrase the interviewer's question/.test(direct), "no question rephrasing");
assert(!/Step 1: Problem Understanding/.test(direct), "Step 1 is never Problem Understanding");
assert(!/1–2 sentences on what the problem requires/.test(direct), "old restate-the-problem instruction removed");
assert(!/\*\*Approach:\*\*|\*\*Code:\*\*|\*\*Complexity:\*\*/.test(direct), "old four-heading format removed");
assert(!/"Step 1"|"Step N"/.test(direct), "no rule forbidding the step headings");
assert(/take precedence over any general "no labels", "no headings"/.test(direct), "step headings win over generic no-heading rules");
// One response, always with code.
assert(/Never stop after one step and never wait for the interviewer to ask for the next one/.test(direct), "entire answer in one response");
assert(/never reply with an explanation only/.test(direct), "coding question always gets code");
assert(!/1–2 essential questions and STOP/.test(direct), "clarify-and-stop opening removed");
assert(/state it as one short assumption sentence inside Step 1, and solve/.test(direct), "unspecified detail → assumption, not a stall");
assert(/If the problem is already clear/.test(direct), "no unnecessary clarifications");
// Step 2: label before code, real code in the Settings language.
const step2 = direct.slice(
  direct.indexOf(`\n${SERVICE_DSA_STEP_HEADINGS[1]}\n`),
  direct.indexOf(`\n${SERVICE_DSA_STEP_HEADINGS[2]}\n`),
);
assert(
  step2.includes(`\n${SERVICE_DSA_APPROACH_LABELS.optimized}\n`) && step2.includes(`\n${SERVICE_DSA_APPROACH_LABELS.bruteForce}\n`),
  "both approach labels offered under Step 2",
);
assert(/immediately before the code fence/.test(step2), "label sits before the code");
assert(/Every code fence in the answer has its own label line directly above it/.test(step2), "label visible before each code block");
assert(/never pseudocode/i.test(step2) && /one language only/i.test(step2), "real code, single language");
assert(/complete, executable code in the CODE LANGUAGE \(Settings\)/.test(step2), "code in the Settings language");
assert(/meaningful variable names/i.test(step2), "meaningful names");
assert(/no unnecessary helper functions, classes, or abstractions, no clever or complex syntax/.test(step2), "no needless abstraction or complex syntax");
assert(/handles the edge cases that are relevant/.test(step2), "code handles relevant edge cases");
// Step 3–6 content rules.
assert(/state the input on one line, show the important iterations or execution steps with the relevant variable changes, and end with the output on its own line/.test(direct), "dry run: input, variable changes, output");
assert(/The dry run must match the actual code/.test(direct), "dry run matches the code");
// Spec: "Use a small table where it improves readability."
assert(/show them as a small markdown table: a header row, a divider row \(\|---\|---\|\), then one row per iteration/.test(direct), "dry run uses a small table");
assert(/column headers are the real variable names from the code/.test(direct) && /a last column named Action/.test(direct), "dry-run table columns come from the code");
assert(/never put the table inside a code fence/.test(direct), "dry-run table is not fenced");
assert(/After the table, write the result on its own line as "Output: <value>"/.test(direct), "dry run ends with an output line");
assert(/Step 3 never contains a code fence, and the printed lines appear once, in Step 6/.test(direct), "multi-line output is printed once, in Step 6");
assert(/single step[^.]*, write that one step as a plain sentence instead of a table/.test(direct), "one-step trace stays a sentence");
assert(!/Do not use a markdown table/.test(direct), "old no-table rule is gone");
assert(/\*\*Time Complexity:\*\* O\(\.\.\.\)/.test(direct) && /\*\*Space Complexity:\*\* O\(\.\.\.\)/.test(direct), "both complexity lines");
assert(/both describe the exact code in Step 2 — never a different approach/.test(direct), "complexity matches the actual code");
assert(/For brute-force code give the brute-force complexity; for optimized code give the optimized complexity/.test(direct), "complexity follows the approach type");
assert(/empty input, a single element, duplicate elements, negative numbers, an already sorted or reverse sorted array, or no valid result/.test(direct), "relevant edge cases named");
assert(/never force a case that does not apply/.test(direct), "no forced edge cases");
assert(/expected output for the dry-run input/.test(direct) && /It must match the code and the dry run/.test(direct), "final output matches code and dry run");
assert(/Never fabricate test results\. Never claim the code was tested or executed\./.test(direct), "no fabricated results");
// Brute force vs optimized table (spec §3).
for (const row of [
  `- A normal coding question → Optimized Solution.`,
  `- "Find the most efficient solution" → Optimized Solution.`,
  `- "Explain the brute force approach" → Brute Force Solution`,
  `- "Write brute force code" → Brute Force Solution.`,
  `- "First show brute force, then optimize" → both solutions.`,
  `- "Compare brute force and optimized" → both solutions with a complexity comparison.`,
]) {
  assert(direct.includes(row), `request table row: ${row}`);
}
assert(/Never label brute-force code as optimized/.test(direct), "brute force is never labelled optimized");
assert(/Give exactly one solution unless they explicitly asked for both/.test(direct), "no multiple approaches unless requested");
assert(/If nothing better than brute force is possible under the given constraints/.test(direct), "limitation explained, best practical solution");
assert(/two separate fences, each directly under its own label/.test(direct), "both: separate labelled code blocks");
assert(/Time Complexity and Space Complexity for each solution/.test(direct), "both: respective complexity");
// Service difficulty level (spec §4).
assert(
  /arrays and strings, hash map \/ dictionary, basic searching and sorting, two pointers, basic sliding window, stack and queue, linked lists, basic recursion, and number-based logic/.test(direct),
  "service-level topic list",
);
assert(/Do not introduce an advanced algorithm or a competitive-programming technique for a simple question/.test(direct), "no needless advanced algorithms");
assert(/No introduction before Step 1 and no conclusion, summary, or generic closing line after Step 6/.test(direct), "no intro or conclusion");
assert(/It never adds a Problem Understanding section/.test(direct), "experience calibration cannot re-add problem understanding");
assert(/Database Language setting does not apply to DSA/i.test(direct), "DB language not used for DSA");
assert(!/\bPython\b|\bJava\b/.test(direct.replace(/CODE LANGUAGE/g, "")), "no hardcoded programming language in direct block");

// ── Inline comments: right side, purpose, executable, few ────────────────────
const comments = buildServiceDsaInlineCommentBlock();
assert(/SAME line, on the right side/.test(comments), "inline comments on right side");
assert(/explain the purpose/.test(comments) && /Do not repeat what the code syntax/.test(comments), "comments explain purpose, not syntax");
assert(/Keep comments few and short/.test(comments) && /never comment every line/.test(comments), "no excessive comments");
assert(/identical in behaviour with the comments removed/.test(comments), "comments do not change logic");
assert(!/\*\*Approach:\*\*|\*\*Dry Run:\*\*/.test(comments), "comment block refers to the step headings, not the old ones");
assert(!/PRODUCT/.test(comments), "service comment block is not the product block");

// ── Approach mode: optimized by default, brute force / both only when asked (spec §3) ──
const MODE_CASES: Array<[string, "optimized" | "brute_force" | "both"]> = [
  [TWO_SUM, "optimized"],
  ["Find the most efficient solution to reverse a linked list.", "optimized"],
  ["Explain the brute force approach.", "brute_force"],
  ["Explain brute force approach for finding duplicates in an array.", "brute_force"],
  ["Write brute force code.", "brute_force"],
  ["Can you write the brute force code?", "brute_force"],
  ["What is the brute force approach?", "brute_force"],
  ["Solve it using the naive approach first.", "brute_force"],
  [`Write a brute force solution. ${TWO_SUM}`, "brute_force"],
  ["First show brute force, then optimize.", "both"],
  ["Start with the brute force and then improve it.", "both"],
  ["Compare brute force and optimized.", "both"],
  ["Give me both the brute force and the optimized solution.", "both"],
  ["What is the difference between the brute force and the optimized approach?", "both"],
  // Brute force named only as the thing to avoid, beat, or ask about — still optimized.
  ["Can you do better than brute force?", "optimized"],
  [`${TWO_SUM} Do not use brute force.`, "optimized"],
  ["Optimize this brute force solution.", "optimized"],
  ["Why is brute force slow here?", "optimized"],
  ["What is the time complexity of the brute force approach?", "optimized"],
  ["Is this brute force or optimized?", "optimized"],
  [`A brute force O(n^2) solution will time out. ${TWO_SUM}`, "optimized"],
];
for (const [q, want] of MODE_CASES) {
  const got = resolveServiceDsaApproachMode(q);
  assert(got === want, `approach mode for "${q.slice(0, 70)}": got ${got}, want ${want}`);
}
assert(/APPROACH FOR THIS TURN: Optimized Solution \(the default\)/.test(buildServiceDsaApproachDirective("optimized")), "default directive is optimized");
assert(/with no brute-force version and no second approach/.test(buildServiceDsaApproachDirective("optimized")), "default: single optimized solution");
assert(/APPROACH FOR THIS TURN: Brute Force Solution/.test(buildServiceDsaApproachDirective("brute_force")), "brute force directive");
assert(/never label this code optimized/.test(buildServiceDsaApproachDirective("brute_force")), "brute force directive keeps the label honest");
assert(/the dry run, both complexities, and the final output all describe that brute-force code/.test(buildServiceDsaApproachDirective("brute_force")), "brute force: dry run and complexity follow the brute-force code");
assert(/APPROACH FOR THIS TURN: Both solutions/.test(buildServiceDsaApproachDirective("both")), "both directive");
assert(direct.includes(buildServiceDsaApproachDirective("optimized")), "direct block defaults to the optimized directive");
// A both-solutions turn ends with a closing reminder; no other mode carries it.
const BOTH_REMINDER_RE = /REMINDER FOR THIS TURN \(both solutions were explicitly asked\)[^\n]*Step 2 contains two code fences[^\n]*$/;
assert(BOTH_REMINDER_RE.test(buildServiceDsaDirectBlock({ tier: 1, approachMode: "both" })), "both: direct block ends with the two-fence reminder");
assert(BOTH_REMINDER_RE.test(buildServiceDsaContinueBlock({ tier: 1, approachMode: "both" })), "both: continue block ends with the two-fence reminder");
assert(!/REMINDER FOR THIS TURN/.test(direct), "default turn has no both-solutions reminder");
assert(!/REMINDER FOR THIS TURN/.test(buildServiceDsaDirectBlock({ tier: 1, approachMode: "brute_force" })), "brute-force turn has no both-solutions reminder");
assert(/A map, set, array, or counter takes at most one column, never one column per key or index/.test(direct), "dry-run table: one column per collection at most");
assert(/value at the end of that iteration, so it agrees with the Action in the same row/.test(direct), "dry-run table: cells hold end-of-iteration values");

// ── Continue + caps deliver the same six steps ───────────────────────────────
const cont = buildServiceDsaContinueBlock({ tier: 2 });
assertSixStepsInOrder(cont, "continue block");
assert(/do not drip it across approach-only/i.test(cont), "continue is not drip-fed");
assert(!/Skip a section only if/.test(cont), "continue no longer drops sections");
for (const cap of [SERVICE_DSA_OUTPUT_CAP, SERVICE_DSA_CONTINUE_OUTPUT_CAP]) {
  let at = -1;
  for (const heading of SERVICE_DSA_STEP_HEADINGS) {
    const next = cap.indexOf(heading);
    assert(next > at, `cap lists the six headings in order: ${heading}`);
    at = next;
  }
  assert(/Approach Type label line directly before each code fence/.test(cap), "cap repeats the label rule");
  assert(!/\*\*Approach:\*\*|\*\*Code:\*\*/.test(cap), "cap no longer names the old headings");
}
assert(/overrides the clarification\/stage caps/.test(SERVICE_DSA_OUTPUT_CAP), "cap overrides clarify-only caps");
assert(/No Problem Understanding section and no restating of the question/.test(SERVICE_DSA_OUTPUT_CAP), "cap: no problem understanding");
assert(/Do not stop early and do not ask the interviewer whether to continue/.test(SERVICE_DSA_OUTPUT_CAP), "cap: whole answer in one reply");

// ── Follow-up: slice only ────────────────────────────────────────────────────
const followUp = buildServiceDsaFollowUpBlock({ tier: 0 });
assert(/do NOT regenerate the complete original solution/i.test(followUp), "follow-up: no regeneration");
assert(/only the relevant updated code or changed section/i.test(followUp), "follow-up: changed code only");
assert(/complexity question gets complexity only/i.test(followUp), "follow-up: complexity slice");
assert(!followUp.includes("SERVICE ONE-SHOT OUTPUT FORMAT"), "follow-up does not force one-shot format");
assert(/whenever this reply contains a code fence, put the label line directly above it/.test(followUp), "follow-up code keeps the approach label");
assert(/Never label brute-force code as optimized/.test(followUp), "follow-up: honest label");
assert(!/never say "Step N"/.test(followUp), "follow-up no longer forbids the step headings");
assert(!/\*\*Approach:\*\* → \*\*Code:\*\*/.test(followUp), "follow-up go-ahead uses the six-step format");

// ── Assembled user text (service vs product) ─────────────────────────────────
const svc = user(TWO_SUM);
assert(/SERVICE-BASED DIRECT SOLUTION/.test(svc), "assembled service turn is one-shot");
assertSixStepsInOrder(svc, "assembled service turn");
assert(svc.includes(buildServiceDsaApproachDirective("optimized")), "normal coding question → optimized by default");
assert(!/APPROACH FOR THIS TURN: (?:Brute Force|Both)/.test(svc), "normal coding question is never steered to brute force");
assert(!/\*\*Approach:\*\*|\*\*Code:\*\*|\*\*Complexity:\*\*/.test(svc), "assembled service turn carries no old four-heading format");
assert(!/"Step 1"|never say "Step N"/.test(svc), "assembled service turn has no rule against the step headings");
assert(!/PRODUCT-BASED PROBLEM-SOLVING/.test(svc) && !/PRODUCT INLINE CODE COMMENTS/.test(svc), "service turn has no product blocks");
const prod = user(TWO_SUM, { companyType: "product" });
assert(/PRODUCT-BASED PROBLEM-SOLVING/.test(prod) && !/SERVICE-BASED DIRECT SOLUTION/.test(prod), "product turn preserved");
assert(/Then STOP\. No approach/.test(prod), "product first turn still clarify-only");
assert(!/Approach Type:|Step 2: Optimized|APPROACH FOR THIS TURN/.test(prod), "product turn has none of the service six-step format");
assert(/no "Step 1"/.test(prod), "product keeps its own never-narrate-the-framework rule");

// Interviewer asks for brute force / both on a NEW problem (spec §3).
const BRUTE_NEW = `Write a brute force solution. ${TWO_SUM}`;
const bruteNew = user(BRUTE_NEW);
assert(/SERVICE-BASED DIRECT SOLUTION/.test(bruteNew), "brute force ask on a new problem is still a one-shot");
assert(bruteNew.includes(buildServiceDsaApproachDirective("brute_force")), "explicit brute force ask → brute force directive");
assert(!bruteNew.includes(buildServiceDsaApproachDirective("optimized")), "brute force ask drops the optimized default");
assertSixStepsInOrder(bruteNew, "brute force one-shot");
const bothNew = user(`${TWO_SUM} First show brute force, then optimize.`);
assert(bothNew.includes(buildServiceDsaApproachDirective("both")), "brute force then optimize → both directive");
assertSixStepsInOrder(bothNew, "both-solutions one-shot");
for (const q of [BRUTE_NEW, `${TWO_SUM} First show brute force, then optimize.`]) {
  const p = user(q, { companyType: "product" });
  assert(!/SERVICE-BASED|Approach Type:|APPROACH FOR THIS TURN/.test(p), `product ignores the service approach handling: ${q.slice(0, 30)}`);
}

// Settings language flows through, never assumed.
const serviceBlockOf = (text: string) =>
  text.slice(text.indexOf("⚠️ CODING / DSA — SERVICE-BASED DIRECT SOLUTION"));
for (const [lang, fence] of [
  ["Java", "java"],
  ["Python", "python"],
  ["C++", "cpp"],
  ["JavaScript", "javascript"],
  ["C#", "csharp"],
] as const) {
  const text = user(TWO_SUM, { codeLanguage: lang });
  assert(/SERVICE-BASED DIRECT SOLUTION/.test(text), `service block independent of language choice: ${lang}`);
  assert(
    text.includes(`SETTINGS → CODE LANGUAGE (mandatory for the Step 2 code and every fenced solution this turn): ${lang} only — markdown fence tag \`${fence}\`.`),
    `user message names ${lang} from Settings`,
  );
  assert(
    user(TWO_SUM, { codeLanguage: lang, companyType: "product" }).includes(
      `SETTINGS → CODE LANGUAGE (mandatory for runnable **Code:** / fenced solution this turn): ${lang} only — markdown fence tag \`${fence}\`.`,
    ),
    `product keeps its original code-language line: ${lang}`,
  );
  assert(serviceBlockOf(text) === serviceBlockOf(svc), `six-step block is identical for every language: ${lang}`);
  assert(serviceBlockOf(text).includes(SERVICE_DSA_OUTPUT_CAP), `six-step cap present for ${lang}`);
}
const javaSys = selectSolveSystemPrompt({ questionText: TWO_SUM, codeLanguage: "Java", companyType: "service" });
assert(/CODE LANGUAGE: runnable code uses Java in a `java` fence/.test(javaSys), "code language from Settings (Java example)");

// ── System-prompt round strategy agrees (screenshot-only path) ───────────────
const svcSteps = buildInterviewRoundStrategySection(TWO_SUM, undefined, null, "service");
assert(svcSteps.includes(buildServiceDsaInterviewStepsSection()), "system: service one-shot steps");
assert(!svcSteps.includes(buildDsaCodingInterviewStepsSection()), "system: phased steps not injected for service");
assert(/DIRECT one-shot round/.test(svcSteps), "system: service override note");
const prodSteps = buildInterviewRoundStrategySection(TWO_SUM, undefined, null, "product");
assert(prodSteps.includes(buildDsaCodingInterviewStepsSection()), "system: product phased steps unchanged");
const defaultSteps = buildInterviewRoundStrategySection(TWO_SUM);
assert(defaultSteps.includes(buildDsaCodingInterviewStepsSection()), "system: unset company type keeps product steps");

// Non-DSA rounds untouched by the service DSA strategy.
const hld = user("Design a URL shortener that must work at global scale for millions of users.");
assert(/STEP 1 ONLY/.test(hld) && !/SERVICE-BASED DIRECT/.test(hld), "HLD unaffected (service setting)");
const hr = user("Tell me about yourself.");
assert(/HR \/ RECRUITER SCREENING/.test(hr) && !/SERVICE-BASED/.test(hr), "HR unaffected (service setting)");

// ── One-shot length: section targets, not the phased single-stage ceiling ────
assert(svc.includes(buildServiceDsaAnswerLengthBlock()), "one-shot turn carries the service length block");
assert(!/never the whole solution/.test(svc), "one-shot turn drops the phased 'never the whole solution' length rule");
assert((svc.match(/^THIS-TURN ANSWER LENGTH \(/gm) ?? []).length === 1, "exactly one length block on a one-shot turn");
assert(/never the whole solution/.test(prod), "product first turn keeps the phased length block");

// ── Follow-ups on a solved thread (thread text mirrors the desktop: whitespace-flattened) ──
const SOLVED_THREAD = `Q: ${TWO_SUM}\nA: **Approach:** I scan once with a hash map of value to index. **Code:** \`\`\`java public int[] twoSum(int[] nums, int target) { return new int[0]; } \`\`\` **Dry Run:** nums = [2,7], target = 9 gives [0,1]. **Complexity:** - Time: O(n) - Space: O(n)`;
const CLARIFY_THREAD = `Q: ${TWO_SUM}\nA: Is exactly one valid pair guaranteed, and can I return the indices in any order?`;

const THREAD_FOLLOW_UPS = [
  "What is the time complexity?",
  "Can you optimize the space?",
  "Can you do it without extra space?",
  "What happens if the input is empty?",
  "Can you write it in Python instead?",
  "Can you explain line 4?",
  "Is there a better approach?",
  "Are you sure this handles negative numbers?",
  "Can you make it faster?",
  "How does this work for large inputs?",
  "Now do it in place.",
  "Can you handle the case where no pair exists?",
  "Does it work with negative integers?",
  "Will this work for an empty array?",
  "Can you use recursion instead?",
];
for (const q of THREAD_FOLLOW_UPS) {
  assert(
    resolveEffectiveSolveInterviewRound(q, SOLVED_THREAD) === "coding_dsa",
    `follow-up stays on the coding thread: ${q}`,
  );
  const fu = user(q, { ctx: SOLVED_THREAD, codeLanguage: "Java" });
  assert(/CODING \/ DSA FOLLOW-UP — SERVICE-BASED/.test(fu), `service follow-up block: ${q}`);
  assert(fu.includes("Q: " + TWO_SUM), `thread stays attached: ${q}`);
  assert(!/SERVICE ONE-SHOT OUTPUT FORMAT/.test(fu), `no full one-shot on a follow-up: ${q}`);
  assert(!/HR \/ RECRUITER SCREENING|TECHNICAL SCREENING —/.test(fu), `not answered as another round: ${q}`);
}

// A genuinely new question arriving on the same thread is not captured as a code follow-up.
for (const [q, round] of [
  ["What is your notice period?", "hr_screening"],
  ["Are you okay with this location?", "hr_screening"],
  ["Tell me about a time you handled a conflict in your team.", "behavioral"],
  ["Do you have any questions for us?", "hiring_manager"],
  ["What is the difference between TCP and UDP?", "technical_screening"],
] as const) {
  assert(resolveEffectiveSolveInterviewRound(q, SOLVED_THREAD) === round, `new ask keeps its own round: ${q}`);
  assert(!looksLikeCodingThreadFollowUp(q, SOLVED_THREAD), `not a coding-thread follow-up: ${q}`);
}
assert(!looksLikeCodingThreadFollowUp("Can you make it faster?", undefined), "no thread, no follow-up");
assert(
  !looksLikeCodingThreadFollowUp("Can you make it faster?", `Q: Tell me about yourself.\nA: I am a backend developer.`),
  "non-coding thread is never a coding follow-up",
);

// Service follow-up is self-contained: none of the Product phased stage rules or spoken comments.
const svcFollowUp = user("What is the time complexity?", { ctx: SOLVED_THREAD });
assert(!svcFollowUp.includes(buildDsaLiveCodingCommentRules()), "service follow-up: no before-line spoken comments");
assert(!/this is the approach stage/.test(svcFollowUp), "service follow-up: no approach-only stage rule");
assert(svcFollowUp.includes(buildServiceDsaInlineCommentBlock()), "service follow-up: right-side inline comment rules attached");
assert(/reassess the approach/.test(svcFollowUp), "service follow-up: constraint change reassesses");
assert(/only acknowledged/.test(svcFollowUp), "service follow-up: bare acknowledgement repeats nothing");
const prodFollowUp = user("What is the time complexity?", { ctx: SOLVED_THREAD, companyType: "product" });
assert(
  prodFollowUp.includes(buildDsaCodingUserMandatoryBlock({ turn: "follow_up" })),
  "product follow-up block unchanged (verbatim)",
);
assert(!/SERVICE-BASED/.test(prodFollowUp), "product follow-up has no service block");

// "Okay" after the solution is already delivered must not regenerate it.
assert(threadHasDeliveredDsaSolution(SOLVED_THREAD), "solved thread detected");
assert(!threadHasDeliveredDsaSolution(CLARIFY_THREAD), "clarify-only thread is not solved");
assert(!threadHasDeliveredDsaSolution(undefined), "no thread is not solved");
assert(resolveServiceDsaTurn("continue", "Okay.", SOLVED_THREAD) === "follow_up", "ack after solution → follow-up");
assert(resolveServiceDsaTurn("continue", "Go ahead.", CLARIFY_THREAD) === "one_shot_continue", "go-ahead after clarify → full solution");
assert(resolveServiceDsaTurn("first_clarify", TWO_SUM, undefined) === "one_shot", "new problem → one-shot");
for (const ack of ["Okay.", "Sounds good, go ahead."]) {
  const text = user(ack, { ctx: SOLVED_THREAD });
  assert(
    /CODING \/ DSA FOLLOW-UP — SERVICE-BASED/.test(text) && !/SERVICE ONE-SHOT OUTPUT FORMAT/.test(text),
    `acknowledgement after a delivered solution is a follow-up: ${ack}`,
  );
}
const goAhead = user("Yes, exactly one. Any order is fine. Go ahead.", { ctx: CLARIFY_THREAD });
assert(
  /SERVICE-BASED SOLUTION \(same problem/.test(goAhead) && goAhead.includes(buildServiceDsaAnswerLengthBlock()),
  "go-ahead after a clarifying question delivers the one-shot",
);
assertSixStepsInOrder(goAhead, "go-ahead after a clarifying question");
assert(goAhead.includes(buildServiceDsaApproachDirective("optimized")), "go-ahead delivers the optimized solution by default");

// ── Threads answered in the six-step format (desktop flattens whitespace) ────
const SOLVED_SIX_STEP = `Q: ${TWO_SUM}\nA: **Step 1: Approach / Logic** I scan once and keep a hash map of value to index. **Step 2: Optimized / Brute Force Code** **Approach Type: Optimized Solution** \`\`\`java public int[] twoSum(int[] nums, int target) { return new int[0]; } \`\`\` **Step 3: Dry Run** nums = [2, 7], target = 9. i = 1: found, return [0, 1]. **Step 4: Time and Space Complexity** **Time Complexity:** O(n). **Space Complexity:** O(n). **Step 5: Edge Cases** No valid pair returns an empty array. **Step 6: Final Output** [0, 1].`;
const SOLVED_BRUTE = `Q: Write brute force code. ${TWO_SUM}\nA: **Step 1: Approach / Logic** I check every pair with two loops. **Step 2: Optimized / Brute Force Code** **Approach Type: Brute Force Solution** \`\`\`java public int[] twoSum(int[] nums, int target) { return new int[0]; } \`\`\` **Step 3: Dry Run** nums = [2, 7], target = 9. i = 0, j = 1: found. **Step 4: Time and Space Complexity** **Time Complexity:** O(n^2). **Space Complexity:** O(1). **Step 5: Edge Cases** No valid pair returns an empty array. **Step 6: Final Output** [0, 1].`;
// Headings alone (no fence) still mark the thread as solved.
assert(threadHasDeliveredDsaSolution(SOLVED_SIX_STEP.replace(/```/g, "")), "six-step headings mark a solved thread");
assert(threadHasDeliveredDsaSolution(SOLVED_SIX_STEP), "six-step thread detected as solved");

// Ordinary follow-ups on a six-step thread stay slices.
for (const q of ["What is the time complexity?", "Can you optimize the space?", "Okay.", "Why did you use a hash map?"]) {
  const fu = user(q, { ctx: SOLVED_SIX_STEP, codeLanguage: "Java" });
  assert(/CODING \/ DSA FOLLOW-UP — SERVICE-BASED/.test(fu), `six-step thread follow-up stays a slice: ${q}`);
  assert(!/SERVICE ONE-SHOT OUTPUT FORMAT/.test(fu), `no full six-step answer on a slice: ${q}`);
  assert(!asksForAlternateServiceSolution(q, SOLVED_SIX_STEP), `not a new-solution request: ${q}`);
}
// A question ABOUT brute force is a slice, not a request to write it.
for (const q of ["Why is brute force slow here?", "What is the time complexity of the brute force approach?", "Is this brute force or optimized?"]) {
  const fu = user(q, { ctx: SOLVED_SIX_STEP });
  assert(/CODING \/ DSA FOLLOW-UP — SERVICE-BASED/.test(fu), `question about brute force stays a slice: ${q}`);
}

// An explicit request for brute force / both after an optimized answer is a new six-step solution.
const ALTERNATE_ASKS: Array<[string, "brute_force" | "both"]> = [
  ["Can you write the brute force code?", "brute_force"],
  ["Explain the brute force approach.", "brute_force"],
  ["First show brute force, then optimize.", "both"],
  ["Compare brute force and optimized.", "both"],
];
for (const [q, mode] of ALTERNATE_ASKS) {
  for (const ctx of [SOLVED_SIX_STEP, SOLVED_THREAD]) {
    assert(resolveEffectiveSolveInterviewRound(q, ctx) === "coding_dsa", `stays on the coding thread: ${q}`);
    assert(resolveServiceDsaTurn("follow_up", q, ctx) === "one_shot_continue", `new solution turn: ${q}`);
    const text = user(q, { ctx, codeLanguage: "Java" });
    assert(/SERVICE-BASED SOLUTION \(same problem/.test(text), `full solution block: ${q}`);
    assert(text.includes(buildServiceDsaApproachDirective(mode)), `approach directive ${mode}: ${q}`);
    assertSixStepsInOrder(text, `alternate solution: ${q}`);
    assert(text.includes(buildServiceDsaAnswerLengthBlock()), `one-shot length block: ${q}`);
    assert(!/never the whole solution/.test(text), `no single-stage length rule: ${q}`);
    assert(text.includes("Q: " + TWO_SUM), `thread stays attached: ${q}`);
    assert(/Java only/.test(text), `Settings language still applies: ${q}`);
    const p = user(q, { ctx, companyType: "product" });
    assert(!/SERVICE-BASED|Approach Type: (?:Optimized|Brute Force) Solution\*\*/.test(p.replace(ctx, "")), `product follow-up untouched by service handling: ${q}`);
  }
}

// After a brute-force-only answer, "optimize it" is a new optimized six-step solution; a slice stays a slice.
assert(resolveServiceDsaTurn("follow_up", "Can you optimize it?", SOLVED_BRUTE) === "one_shot_continue", "optimize after brute force → full optimized solution");
const optimizeAfterBrute = user("Can you optimize it?", { ctx: SOLVED_BRUTE });
assert(optimizeAfterBrute.includes(buildServiceDsaApproachDirective("optimized")), "optimize after brute force → optimized directive");
assertSixStepsInOrder(optimizeAfterBrute, "optimize after brute force");
assert(resolveServiceDsaTurn("follow_up", "What is the time complexity?", SOLVED_BRUTE) === "follow_up", "complexity question after brute force stays a slice");
assert(resolveServiceDsaTurn("follow_up", "Can you optimize the space?", SOLVED_SIX_STEP) === "follow_up", "optimize ask on an already-optimized answer stays a slice");

// A brute-force ask made before a clarification still applies when they say go ahead.
const BRUTE_CLARIFY_THREAD = `Q: Write brute force code. ${TWO_SUM}\nA: Is the problem statement complete?`;
assert(resolveServiceDsaApproachMode("Yes, go ahead.", BRUTE_CLARIFY_THREAD) === "brute_force", "earlier brute force ask survives a clarification");
assert(resolveServiceDsaApproachMode("Okay.", SOLVED_BRUTE) === "optimized", "a solved thread does not re-trigger brute force");

// ── Screenshot capture (no transcript): the one-shot rules must reach the model ──
const shot = assembleSolveUserText({ mode: "auto", source: "screenshot", imageBase64: "x", codeLanguage: "Java", companyType: "service" });
assert(/ON-SCREEN CODING \/ DSA — SERVICE-BASED/.test(shot), "screenshot-only: on-screen service block");
assert(/applies ONLY when the attached screen shows a coding\/DSA problem/.test(shot), "screenshot-only: block is conditional on the screen");
assert(/ignore this entire block/.test(shot), "screenshot-only: non-DSA screens are left to their own round");
assertSixStepsInOrder(shot, "screenshot-only");
assert(/SAME line, on the right side/.test(shot), "screenshot-only: inline comment rules");
assert(shot.includes(buildServiceDsaApproachDirective("optimized")), "screenshot-only: optimized by default");
assert(/then start at \*\*Step 1: Approach \/ Logic\*\*/.test(shot), "screenshot-only: answer starts at Step 1 after the Q: label");
assert(!/\*\*Approach:\*\*/.test(shot), "screenshot-only: no old headings");
assert(!/answer only that change/.test(shot), "screenshot-only without a thread has no follow-up line");
const shotBrute = assembleSolveUserText({ mode: "auto", source: "voice", questionText: "Solve this one with brute force.", imageBase64: "x", companyType: "service" });
assert(/ON-SCREEN CODING \/ DSA — SERVICE-BASED/.test(shotBrute) && shotBrute.includes(buildServiceDsaApproachDirective("brute_force")), "spoken brute force ask + screenshot → brute force directive");
const shotThread = assembleSolveUserText({ mode: "auto", source: "screenshot", imageBase64: "x", conversationContext: SOLVED_THREAD, companyType: "service" });
assert(/answer only that change/.test(shotThread), "screenshot on a solved thread: only the change");
const shotProduct = assembleSolveUserText({ mode: "auto", source: "screenshot", imageBase64: "x", companyType: "product" });
assert(!/SERVICE-BASED/.test(shotProduct), "screenshot-only product: unchanged");
const shotInteractive = assembleSolveUserText({ mode: "auto", source: "screenshot", imageBase64: "x", companyType: "service", interactiveHandsOn: true });
assert(!/ON-SCREEN CODING/.test(shotInteractive), "interactive hands-on capture: unchanged");
const fused = assembleSolveUserText({ mode: "auto", source: "voice", questionText: "Solve this one.", imageBase64: "x", companyType: "service" });
assert(/ON-SCREEN CODING \/ DSA — SERVICE-BASED/.test(fused), "voice pointer + screenshot: on-screen service block");
const fusedHld = assembleSolveUserText({ mode: "auto", source: "voice", questionText: "Design a URL shortener that must work at global scale for millions of users.", imageBase64: "x", companyType: "service" });
assert(!/ON-SCREEN CODING/.test(fusedHld), "a named non-DSA round with a screenshot gets no on-screen DSA block");

const shotSystem = selectSolveSystemPrompt({ imageBase64: "x", codeLanguage: "Java", companyType: "service" });
assert(shotSystem.includes(buildServiceDsaInterviewStepsSection()), "screenshot system: service one-shot steps");
assert(!shotSystem.includes(buildDsaCodingInterviewStepsSection()), "screenshot system: no product phased stages");
assert(!/A DSA answer is never the full solution in a single turn/.test(shotSystem), "screenshot system: no one-stage-per-reply rule");
assert(/coding\/DSA is a DIRECT one-shot round here/.test(shotSystem), "screenshot system: discussion-round line overridden for coding");
const shotSystemProduct = selectSolveSystemPrompt({ imageBase64: "x", codeLanguage: "Java", companyType: "product" });
assert(shotSystemProduct.includes(buildDsaCodingInterviewStepsSection()), "screenshot system product: phased stages unchanged");
assert(
  buildInteractiveExperienceSystemSection(5).includes(buildDsaCodingInterviewStepsSection()),
  "experience section default (no company type) unchanged",
);

// A screenshot one-shot needs the same output room as a typed problem.
const prevMaxTokens = process.env.OPENAI_MAX_TOKENS;
const prevShotTokens = process.env.OPENAI_SCREENSHOT_MAX_TOKENS;
process.env.OPENAI_MAX_TOKENS = "2400";
process.env.OPENAI_SCREENSHOT_MAX_TOKENS = "1600";
const typedBudget = getAnswerMaxTokens({ source: "text", questionText: TWO_SUM, companyType: "service" }, TWO_SUM);
assert(
  getAnswerMaxTokens({ source: "screenshot", imageBase64: "x", companyType: "service" }, "") === typedBudget,
  "screenshot-only service budget matches a typed DSA problem",
);
assert(
  getAnswerMaxTokens({ source: "screenshot", imageBase64: "x", companyType: "product" }, "") === 1600,
  "screenshot-only product budget unchanged",
);
if (prevMaxTokens === undefined) delete process.env.OPENAI_MAX_TOKENS;
else process.env.OPENAI_MAX_TOKENS = prevMaxTokens;
if (prevShotTokens === undefined) delete process.env.OPENAI_SCREENSHOT_MAX_TOKENS;
else process.env.OPENAI_SCREENSHOT_MAX_TOKENS = prevShotTokens;

// ── Database Language is for database questions only, never general DSA ──────
function withDb(question: string, opts: { ctx?: string; companyType?: "product" | "service" } = {}) {
  return assembleSolveUserText({
    mode: "auto",
    questionText: question,
    source: "text",
    conversationContext: opts.ctx,
    codeLanguage: "Java",
    databaseLanguage: "PostgreSQL",
    companyType: opts.companyType ?? "service",
  });
}
for (const q of [
  "Given two sorted arrays, merge them into one sorted array and return it.",
  "Given an array of integers, partition the array around a pivot and return the pivot index.",
  "Given an array of integers, find the second largest element in the array.",
]) {
  assert(!/DATABASE LANGUAGE CONTEXT/.test(withDb(q)), `general DSA gets no database block: ${q.slice(0, 40)}`);
}
assert(!/DATABASE LANGUAGE CONTEXT/.test(withDb("Why did you use a hash map?", { ctx: SOLVED_THREAD })), "DSA follow-up gets no database block");
assert(
  /DATABASE LANGUAGE CONTEXT/.test(withDb("Given a table Employee with columns id and salary, write a SQL query to find the second highest salary.")),
  "an explicit SQL problem keeps the database block",
);
assert(
  /DATABASE LANGUAGE CONTEXT/.test(withDb("What is the difference between a clustered index and a non-clustered index?")),
  "database concept question (non-DSA round) unchanged",
);
assert(looksLikeExplicitDatabaseAsk("Write a query for this in PostgreSQL", undefined, "PostgreSQL"), "selected engine named by the interviewer counts");
assert(!looksLikeExplicitDatabaseAsk("Given an array, return the index of the target.", undefined, "PostgreSQL"), "DSA wording is not a database ask");

// ── Short program asks reach the coding round (number / string / pattern programs) ──
const SHORT_PROGRAM_ASKS = [
  "Write a program to print the first n Fibonacci numbers.",
  "Write a program to check whether a number is prime.",
  "Write a program to find the factorial of a number.",
  "Write a program to reverse a number.",
  "Check whether a number is an Armstrong number.",
  "Write code to swap two numbers without using a third variable.",
  "Write a program to find the GCD of two numbers.",
  "Print all prime numbers between 1 and 100.",
  "Write a function to count the vowels in a sentence.",
  "Write a program to find the sum of digits of a number.",
  "Check if two words are anagrams.",
  "Write a program to find the missing number from 1 to n.",
  "Write a program to check for balanced parentheses.",
  "Find the first non-repeating character.",
  "Write a program to print a pyramid pattern.",
  "How do you check if a number is prime?",
  "Write a Java program to find the largest of three numbers.",
  "Print the Fibonacci series up to n terms.",
  "Write a program to check whether a year is a leap year.",
  "Write a program to print the multiplication table of a number.",
  "Count the number of words in a sentence.",
  "Check whether a number is even or odd.",
  "Find the kth largest element.",
  "write a program for fibonacci series",
  "Program to check whether a number is prime or not.",
  "What is the logic to check a prime number?",
  "Solve FizzBuzz.",
  "okay so now can you check whether a number is a palindrome or not",
];
for (const q of SHORT_PROGRAM_ASKS) {
  assert(detectSolveInterviewRound(q) === "coding_dsa", `short program ask reaches coding_dsa: ${q}`);
  // No thread, an unrelated thread, and a solved coding thread all get the full six-step answer.
  for (const ctx of [undefined, "Q: Tell me about yourself.\nA: I am a backend developer with three years of Java experience.", SOLVED_SIX_STEP]) {
    const text = user(q, { ctx });
    assert(/SERVICE-BASED DIRECT SOLUTION/.test(text), `short program ask is a one-shot (${ctx ? "thread" : "new"}): ${q}`);
    assertSixStepsInOrder(text, `short program ask: ${q}`);
  }
  assert(/CODING \/ DSA/.test(user(q, { companyType: "product" })), `product also treats it as coding: ${q}`);
  assert(!/SERVICE-BASED/.test(user(q, { companyType: "product" })), `product never gets the service block: ${q}`);
}

// Look-alikes stay out of the coding round.
for (const q of [
  "What is a prime number?",
  "Tell me about yourself.",
  "Write a SQL query to find the second highest salary.",
  "Find the second highest salary from the Employee table.",
  "Write a query to count the number of employees in each department.",
  "How do you check the queue depth in Kafka?",
  "How do you check the number of open connections in production?",
  "Count the number of years you have worked with Java.",
  "Write a unit test for the login API.",
  "Write a REST endpoint that returns the list of users.",
  "Write a React component that shows a list of users.",
  "Write a function component in React that counts characters.",
  "Write a method to count the number of rows in a table.",
  "Write code to call an API and print the number of results.",
  "Can you write clean code under pressure?",
  "Do you write code daily, or do you mostly review?",
  "How would you find a good pattern for retries?",
  "How do you count story points?",
  "How would you convert a monolith to microservices?",
  "How do you generate a report for the client every week?",
  "Tell me about a time you had to write code to process large numbers of records.",
  "Explain the logic for the number of retries in your project.",
  "Tell me the logic behind choosing MongoDB.",
  "Write a program to design a parking lot.",
  "Write a shell script to rotate logs.",
  "Develop a program schedule for the next quarter.",
]) {
  assert(detectSolveInterviewRound(q) !== "coding_dsa", `look-alike stays out of coding_dsa: ${q}`);
}

// New problem vs follow-up on the solution already in the thread.
for (const q of [
  "Implement a stack using two queues.",
  "Find the factorial of a number using recursion.",
  "Can you code a function that returns the nth Fibonacci number?",
  "Write a code for factorial.",
]) {
  assert(looksLikeNewShortCodingProblem(q), `new short problem: ${q}`);
  assert(/SERVICE-BASED DIRECT SOLUTION/.test(user(q, { ctx: SOLVED_SIX_STEP })), `new short problem after a solved thread is a one-shot: ${q}`);
}
for (const q of [
  "Write code to handle negative numbers.",
  "Implement it using a stack.",
  "Can you write the code for that?",
  "Write the code in Python.",
  "Write a function for the same using recursion.",
  "What is the time complexity?",
  "Can you make it faster?",
  "What if the array is empty?",
  "Does it work with negative numbers?",
  "Can you implement the same without extra space?",
]) {
  assert(!looksLikeNewShortCodingProblem(q), `follow-up is not a new problem: ${q}`);
  assert(!/SERVICE-BASED DIRECT SOLUTION/.test(user(q, { ctx: SOLVED_SIX_STEP })), `follow-up does not restart the one-shot: ${q}`);
}

console.log("service-dsa-one-shot.verify: all checks passed");

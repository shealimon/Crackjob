/**
 * Company-type DSA strategy (Settings → Company Type — the ONLY selector).
 *
 * - service: direct, coding-focused one-shot. One substantive reply carries the
 *   six step headings, in order: Step 1: Approach / Logic → Step 2: Optimized /
 *   Brute Force Code (with a mandatory "Approach Type" label before each code
 *   fence) → Step 3: Dry Run → Step 4: Time and Space Complexity → Step 5: Edge
 *   Cases → Step 6: Final Output. No Problem Understanding step and no
 *   restating the question. Optimized by default; brute force only when the
 *   interviewer explicitly asks, both only when both are asked (see
 *   resolveServiceDsaApproachMode). No multi-turn stage drip. Follow-ups get a
 *   self-contained Service block (only the asked slice / changed code), a
 *   request for a different complete solution gets a fresh six-step answer, and
 *   a screenshot-only capture gets the same one-shot through a conditional
 *   on-screen block. Service turns never attach the Product phased blocks.
 * - product: the existing candidate-led phased flow (see
 *   buildDsaCodingUserMandatoryBlock) enriched with structured reasoning,
 *   optimization rationale, verification, and experience-scaled depth.
 *   Its turn caps stay in ai.ts — this module never widens a product turn.
 *
 * Model-agnostic: these blocks live in the user message, so Luna / Sol /
 * Sonnet / Kimi all receive the same strategy through the existing routing.
 * Product never narrates the framework aloud ("Step 1", "now I will proceed
 * to…"). Service is the exception: its six "Step N:" headings are the required
 * answer structure, so Service blocks use their own communication rules.
 */
import type { ExperienceBand } from "@/lib/live-experience";
import type { PhasedInterviewTurn } from "@/lib/interview-round-strategy";
import { looksLikeCorrectionOfPriorAnswer } from "@/lib/service-dsa-strategy";
import {
  looksLikeFreshCodingProblemStatement,
  looksLikeNewShortCodingProblem,
  looksLikeStandaloneCodingProblem,
} from "@/lib/solve-routing";

export type DsaCompanyStrategy = "product" | "service";

/** Settings default is "service" (session prefs); only explicit "product" selects product flow. */
export function resolveDsaCompanyStrategy(
  companyType?: "product" | "service" | string | null,
): DsaCompanyStrategy {
  return companyType === "product" ? "product" : "service";
}

/** Spec tiers: 0–2 / 3–5 / 6–9 / 10+ years. Depth grows — length does not. */
export type DsaExperienceTier = 0 | 1 | 2 | 3;

export function resolveDsaExperienceTier(input: {
  years?: number | null;
  band?: ExperienceBand | string | null;
}): DsaExperienceTier {
  const y = input.years;
  if (typeof y === "number" && Number.isFinite(y)) {
    if (y <= 2) return 0;
    if (y <= 5) return 1;
    if (y <= 9) return 2;
    return 3;
  }
  switch (input.band) {
    case "fresher":
      return 0;
    case "early":
      return 1;
    case "mid":
    case "senior":
      return 2;
    case "staff":
    case "principal":
      return 3;
    default:
      return 1;
  }
}

export function buildDsaExperienceDepthBlock(tier: DsaExperienceTier): string {
  const line = [
    `- Reasoning depth (0–2y calibration): focus on understanding the problem, why this algorithm fits, a correct clean implementation, fundamental time/space complexity, and the obvious edge cases. Do not compare multiple approaches unless asked.`,
    `- Reasoning depth (3–5y calibration): where it genuinely helps, briefly compare the obvious approach with the chosen one and say why the chosen one wins; handle relevant edge cases; clean naming and structure. Do not force a comparison on a trivial problem.`,
    `- Reasoning depth (6–9y calibration): decompose the problem systematically, justify the data-structure choice, and name the real time–space trade-off behind the optimization. Correctness reasoning stays short and tied to this algorithm.`,
    `- Reasoning depth (10+y calibration): sharp constraint-driven reasoning — why this algorithm is the right fit, the time–space trade-off you accepted, and a relevant alternative only when it changes the decision. Mature and concise; do not overcomplicate an easy problem.`,
  ][tier];
  return `DSA EXPERIENCE DEPTH (internal calibration — never mention years, bands, or this block aloud):
${line}
- Depth means better reasoning, not a longer answer. Never pull system design, production architecture, or scalability into an ordinary DSA answer. Code correctness always wins over explanation depth.`;
}

const LIVE_COMMUNICATION_RULES = `LIVE COMMUNICATION (both company types — candidate speaking, not a tutorial):
- Natural conversational English, first person, full words. Never narrate the framework: no "Step 1", no "now I will proceed to", no "first let me explain my brute-force approach", no restating the question back.
- Explain meaningful decisions (data structure, key condition, state update) — not every syntax element and not generic programming concepts.
- Do not invent constraints, return values, or sample outputs. Ask only a question whose answer would change the code.`;

/**
 * Service-only communication rules. The shared LIVE_COMMUNICATION_RULES above (Product)
 * forbids saying "Step 1"; a Service answer is structured by six "Step N:" headings, so
 * Service blocks carry this variant instead of a rule that contradicts their own format.
 */
const SERVICE_LIVE_COMMUNICATION_RULES = `LIVE COMMUNICATION (Service-based DSA — candidate speaking, not a tutorial):
- Natural conversational English, first person, full words, written under the six step headings. The headings are the only framework text: do not narrate around them ("now I will proceed to…", "first let me explain…"), and never repeat, summarise, or rephrase the interviewer's question.
- Explain meaningful decisions (data structure, key condition, state update) — not every syntax element and not generic programming concepts.
- Do not invent constraints, return values, or sample outputs. No introduction before Step 1 and no conclusion, summary, or generic closing line after Step 6.`;

/** Keeps the shared experience calibration from re-introducing sections the Service format forbids. */
const SERVICE_DSA_DEPTH_SCOPE = `- On Service-based turns the calibration above only changes how deep the reasoning inside Step 1 goes. It never adds a Problem Understanding section, a restatement of the question, a second approach, or a comparison of approaches the interviewer did not ask for.`;

function buildServiceDsaDepthBlock(tier: DsaExperienceTier): string {
  return `${buildDsaExperienceDepthBlock(tier)}\n${SERVICE_DSA_DEPTH_SCOPE}`;
}

/**
 * Which solution a Service turn owes. Optimized is the default; brute force and
 * both are chosen only from an explicit interviewer request.
 */
export type ServiceDsaApproachMode = "optimized" | "brute_force" | "both";

const BRUTE_TERM = String.raw`(?:brute[- ]?force|na[iï]ve|unoptimi[sz]ed)`;
const BRUTE_MENTION_RE = new RegExp(String.raw`\b${BRUTE_TERM}\b`, "i");
/** Brute force named only as the thing to avoid or beat ("without brute force", "better than brute force"). */
const BRUTE_REJECTED_RE = new RegExp(
  String.raw`\b(?:without|not|no|avoid(?:ing)?|don'?t|do not|never|instead of|rather than|other than|better than|faster than|more efficient than|beyond|improve(?:ment)? (?:on|upon|over)|optimi[sz]e)\b[^.?!\n]{0,30}\b${BRUTE_TERM}\b`,
  "i",
);
/** An actual ask for brute force, in the same sentence as the term. */
const BRUTE_REQUEST_RE = new RegExp(
  String.raw`\b(?:write|implement|code|show|give|provide|share|explain|describe|tell|walk (?:me )?through|start with|begin with|first|solve|do|try|use|using|want|need|go with|how about|what about|what(?:'s| is| would be)|how (?:would|do|will|can) (?:you|we|i))\b[^.?!\n]{0,60}\b${BRUTE_TERM}\b|\b${BRUTE_TERM}\b[^.?!\n]{0,24}\b(?:first|only|please|instead)\b`,
  "i",
);
const BRUTE_WRITE_REQUEST_RE = new RegExp(
  String.raw`\b(?:write|implement|code|show|give|provide|share)\b[^.?!\n]{0,60}\b${BRUTE_TERM}\b`,
  "i",
);
/** A question about brute force (why it is slow, its complexity) — a slice, not a request for the solution. */
const ABOUT_BRUTE_RE =
  /\b(?:why|complexity|big[- ]?o|how (?:slow|bad|fast|long)|times? out|too slow|inefficient|drawbacks?|problem with|limitations?|is (?:this|that|it|your (?:solution|code|approach)))\b|^(?:so,?\s+)?is (?:a |the )?(?:brute|na[iï]ve)/i;
const BOTH_KEYWORD_RE = /\b(?:both|compare|comparison|versus|vs|difference between)\b/i;
const BRUTE_THEN_OPTIMIZE_RE = new RegExp(
  String.raw`\b${BRUTE_TERM}\b[^?!\n]{0,80}\b(?:then|after that|afterwards|followed by|later|next|and)\b[^?!\n]{0,50}\b(?:optimi[sz]\w*|optimal|efficient|better|improve\w*)\b`,
  "i",
);
const OPTIMIZED_AND_BRUTE_RE = new RegExp(
  String.raw`\b(?:optimi[sz]ed|optimal|efficient)\b[^?!\n]{0,50}\b(?:and|as well as|along with|plus|then)\b[^?!\n]{0,40}\b${BRUTE_TERM}\b`,
  "i",
);
const OPTIMIZE_ASK_RE =
  /\b(?:optimi[sz]e|optimi[sz]ed|optimal|more efficient|most efficient|efficient (?:solution|approach|way|version|code)|better (?:approach|solution|way|complexity|time)|do better|improve (?:this|it|the|on)|faster|reduce the (?:time|complexity))\b/i;

function classifyServiceDsaApproachAsk(text: string): ServiceDsaApproachMode {
  const q = text.trim();
  if (!q || !BRUTE_MENTION_RE.test(q)) return "optimized";
  if (BRUTE_REJECTED_RE.test(q)) return "optimized";
  if (BOTH_KEYWORD_RE.test(q)) return "both";
  const requested = BRUTE_REQUEST_RE.test(q);
  if (requested && (BRUTE_THEN_OPTIMIZE_RE.test(q) || OPTIMIZED_AND_BRUTE_RE.test(q))) return "both";
  if (ABOUT_BRUTE_RE.test(q) && !BRUTE_WRITE_REQUEST_RE.test(q)) return "optimized";
  // A problem statement that merely mentions brute force is not a request for it.
  return requested || q.length <= 40 ? "brute_force" : "optimized";
}

/**
 * Deterministic read of the interviewer's words (no model call).
 * Normal question / "most efficient" → optimized. "Explain the brute force
 * approach" / "write brute force code" → brute_force. "First brute force, then
 * optimize" / "compare brute force and optimized" → both. When the problem was
 * stated earlier and only clarified so far, the original ask still applies.
 */
export function resolveServiceDsaApproachMode(
  question: string,
  conversationContext?: string,
): ServiceDsaApproachMode {
  const fromQuestion = classifyServiceDsaApproachAsk(question);
  if (fromQuestion !== "optimized") return fromQuestion;
  const ctx = conversationContext?.trim();
  if (!ctx || threadHasDeliveredDsaSolution(ctx)) return "optimized";
  const earlierAsks = [...ctx.matchAll(/(?:^|\n)Q:\s*([^\n]+)/g)].map((match) => match[1]);
  for (const ask of earlierAsks.reverse()) {
    const mode = classifyServiceDsaApproachAsk(ask);
    if (mode !== "optimized") return mode;
  }
  return "optimized";
}

/** The Approach Type label on the most recent solution in the thread, if any. */
function latestServiceApproachLabel(conversationContext?: string): "optimized" | "brute_force" | null {
  const labels = [
    ...(conversationContext ?? "").matchAll(/Approach Type:\s*(Optimized|Brute Force) Solution/gi),
  ];
  const last = labels[labels.length - 1]?.[1];
  if (!last) return null;
  return /brute/i.test(last) ? "brute_force" : "optimized";
}

/**
 * True when the interviewer wants a different complete solution to the problem
 * already solved in this thread: brute force (or both) after an optimized answer,
 * or an optimized solution after a brute-force-only answer.
 */
export function asksForAlternateServiceSolution(
  question: string,
  conversationContext?: string,
): boolean {
  if (classifyServiceDsaApproachAsk(question) !== "optimized") return true;
  return (
    latestServiceApproachLabel(conversationContext) === "brute_force" &&
    OPTIMIZE_ASK_RE.test(question) &&
    !ABOUT_BRUTE_RE.test(question)
  );
}

/** One line that fixes which solution this turn owes (Service one-shot turns only). */
export function buildServiceDsaApproachDirective(mode: ServiceDsaApproachMode): string {
  switch (mode) {
    case "brute_force":
      return `APPROACH FOR THIS TURN: Brute Force Solution — the interviewer explicitly asked for brute force. Step 1 explains the brute-force logic, Step 2 is the brute-force code under the label **Approach Type: Brute Force Solution**, and the dry run, both complexities, and the final output all describe that brute-force code. Do not swap in the optimized solution, do not add optimized code they did not ask for, and never label this code optimized.`;
    case "both":
      return `APPROACH FOR THIS TURN: Both solutions — the interviewer explicitly asked for brute force and optimized. Follow WHEN BOTH ARE ASKED below: brute-force code first under **Approach Type: Brute Force Solution**, then optimized code under **Approach Type: Optimized Solution**, each in its own fence, with Time and Space Complexity given separately for each. This reply therefore contains exactly two code fences inside Step 2; for this turn that requirement overrides every "one solution", "one approach only", or "do not add a second code fence" line elsewhere. An answer with only the optimized code is incomplete.`;
    default:
      return `APPROACH FOR THIS TURN: Optimized Solution (the default). Give exactly one solution — the most efficient practical one — under the label **Approach Type: Optimized Solution**, with no brute-force version and no second approach. Switch to brute force, or to both, only if the interviewer's own words in this turn explicitly ask for it (see BRUTE FORCE VS OPTIMIZED below).`;
  }
}

/**
 * Closing reminder for a both-solutions turn only. The approach directive sits above a long
 * format block; repeating the one thing that turn must not drop at the very end keeps the
 * backup model from answering with the optimized code alone. Empty for every other mode.
 */
function buildServiceDsaApproachReminder(mode: ServiceDsaApproachMode | undefined): string {
  if (mode !== "both") return "";
  return `\n\nREMINDER FOR THIS TURN (both solutions were explicitly asked): Step 1 covers the brute-force idea and then the optimized idea; Step 2 contains two code fences — ${SERVICE_DSA_APPROACH_LABELS.bruteForce} with the brute-force code first, then ${SERVICE_DSA_APPROACH_LABELS.optimized} with the optimized code; Step 4 gives the four complexity lines in the exact form shown in WHEN BOTH ARE ASKED, with the bold only around "Time Complexity:" and "Space Complexity:".`;
}

/** Service code comments: right-side inline (supersedes the shared before-block comment style for Service turns only). */
export function buildServiceDsaInlineCommentBlock(): string {
  return `SERVICE INLINE CODE COMMENTS (mandatory whenever this reply writes Service DSA code — this supersedes any earlier before-block / first-person comment placement for this turn):
- Keep comments few and short. Put a comment on the SAME line, on the right side, only for the lines that carry the logic — an important initialisation, the key condition, a data-structure operation, a window/state update, a meaningful return — in the CODE LANGUAGE's comment syntax. Aim for 3–10 words and explain the purpose of that operation. Do not repeat what the code syntax already says.
- Skip trivial syntax (braces, imports, closing lines) and never comment every line — excessive comments make the code harder to read and explain. Comments never change the logic: the code stays complete, executable, and identical in behaviour with the comments removed, and it must implement exactly the approach explained in Step 1.
- Do not add a separate line-by-line explanation outside the fence — the spoken explanation lives in Step 1 and Step 3.`;
}

/** The six Service step headings, in order. Exact text — the answer must reproduce them verbatim. */
export const SERVICE_DSA_STEP_HEADINGS = [
  "**Step 1: Approach / Logic**",
  "**Step 2: Optimized / Brute Force Code**",
  "**Step 3: Dry Run**",
  "**Step 4: Time and Space Complexity**",
  "**Step 5: Edge Cases**",
  "**Step 6: Final Output**",
] as const;

/** The only two approach labels. One sits directly above every Service code fence. */
export const SERVICE_DSA_APPROACH_LABELS = {
  optimized: "**Approach Type: Optimized Solution**",
  bruteForce: "**Approach Type: Brute Force Solution**",
} as const;

const SERVICE_DSA_HEADING_SEQUENCE = `${SERVICE_DSA_STEP_HEADINGS[0]} → ${SERVICE_DSA_STEP_HEADINGS[1]} (Approach Type label line directly before each code fence) → ${SERVICE_DSA_STEP_HEADINGS[2]} → ${SERVICE_DSA_STEP_HEADINGS[3]} → ${SERVICE_DSA_STEP_HEADINGS[4]} → ${SERVICE_DSA_STEP_HEADINGS[5]}`;

/** Interviewer request → which solution to give (the spec's request table, as prompt text). */
const SERVICE_DSA_APPROACH_RULES = `BRUTE FORCE VS OPTIMIZED (decide only from what the interviewer explicitly asked — never from how easy or hard the problem is):
- A normal coding question → Optimized Solution.
- "Find the most efficient solution" → Optimized Solution.
- "Explain the brute force approach" → Brute Force Solution: the brute-force logic in Step 1 AND the brute-force code in Step 2, never an explanation without code.
- "Write brute force code" → Brute Force Solution.
- "First show brute force, then optimize" → both solutions.
- "Compare brute force and optimized" → both solutions with a complexity comparison.
The default is always the optimized solution: the most efficient practical solution, written simply. Give exactly one solution unless they explicitly asked for both, and do not add a second approach on your own. Never label brute-force code as optimized. If nothing better than brute force is possible under the given constraints, say why in one short sentence in Step 1, give the best practical solution, and label it truthfully (Brute Force Solution when it is the exhaustive method).
WHEN BOTH ARE ASKED (and only then), keep the same six headings: Step 1 gives the brute-force idea in one or two sentences, then the optimized idea and what it improves. Step 2 gives ${SERVICE_DSA_APPROACH_LABELS.bruteForce} with its code fence, then ${SERVICE_DSA_APPROACH_LABELS.optimized} with its code fence — two separate fences, each directly under its own label. Each fence holds only its own solution: the brute-force fence contains the brute-force code and nothing else, the optimized fence contains the optimized code and nothing else — never both solutions inside one fence, and never the same code written twice. Step 3 traces the optimized code. Step 4 gives the Time Complexity and Space Complexity for each solution as four lines that keep the bold labels — "Brute Force — **Time Complexity:** O(...) — reason.", "Brute Force — **Space Complexity:** O(...) — reason.", "Optimized — **Time Complexity:** O(...) — reason.", "Optimized — **Space Complexity:** O(...) — reason." — plus one sentence comparing them when a comparison was asked. Step 5 and Step 6 appear once.`;

/** Shared six-step shape for Service first + continue + on-screen turns. */
function buildServiceDsaOneShotShapeBlock(): string {
  return `SERVICE ONE-SHOT OUTPUT FORMAT (mandatory for every Service coding/DSA solution). Use exactly these six headings, in this order, each as a bold line on its own line exactly as written, with a blank line before each heading. Nothing comes before Step 1 and nothing comes after Step 6. These six headings are the required structure for this round and take precedence over any general "no labels", "no headings", "no meta labels", "no sections", "no bullets", "one code fence", "the first line is the answer", or "connected paragraphs only" formatting rule elsewhere — here the first line of the answer is the Step 1 heading; the text under the headings stays natural spoken sentences.
There is NO Problem Understanding step: never restate, summarise, or rephrase the interviewer's question, and never open with what the input and output are.

${SERVICE_DSA_STEP_HEADINGS[0]}
- Explain how the problem will be solved, in simple and clear language: the idea first, then the data structure or algorithm used (when one applies) and the key operations. About 30–60 words. Start with the solution idea itself.
- Explain only the approach whose code follows in Step 2 (see APPROACH FOR THIS TURN). Do not tour multiple approaches; a second idea appears only when both solutions were explicitly asked for.

${SERVICE_DSA_STEP_HEADINGS[1]}
- Keep this heading text exactly as written. Directly under it, on its own line immediately before the code fence, write the approach label — exactly one of:
${SERVICE_DSA_APPROACH_LABELS.optimized}
${SERVICE_DSA_APPROACH_LABELS.bruteForce}
- Then the complete, executable code in the CODE LANGUAGE (Settings) — real code, never pseudocode, one language only. Clean, readable, and interview-friendly: meaningful variable names, standard conventions for that language, no unnecessary helper functions, classes, or abstractions, no clever or complex syntax, and no omitted implementation details. The code handles the edge cases that are relevant to this problem.
- The label must be true for the code under it. Every code fence in the answer has its own label line directly above it (the only fence without a label is a multi-line printed output in Step 6).

${SERVICE_DSA_STEP_HEADINGS[2]}
- Trace the code from Step 2 on one small example: state the input on one line, show the important iterations or execution steps with the relevant variable changes, and end with the output on its own line. Usually 3–6 trace rows — do not re-trace every line of code.
- Choose an example small enough (about 3–6 elements or characters) that the trace follows the code from the first iteration to the last without jumping ahead. Never skip to a later iteration and state its values from memory — that is where a dry run stops matching the code. If the example is too long to trace completely, use a shorter one.
- When the trace has two or more steps, show them as a small markdown table: a header row, a divider row (|---|---|), then one row per iteration. The column headers are the real variable names from the code — the loop variable or pointers first, then the variables that change — plus a last column named Action that says what happens in a few words. Each cell holds that variable's value at the end of that iteration, so it agrees with the Action in the same row. At most five columns in total, counting Action — when the code has more variables than that, keep only the ones that change — and every cell short. A map, set, array, or counter takes at most one column, never one column per key or index; name the entry that changed in Action instead. Finish every row you start. Put a blank line before and after the table, never put the table inside a code fence, and do not use a numbered "1." list.
- After the table, write the result on its own line as "Output: <value>". When the program prints several lines (a pattern, a matrix), that line only names the result in a few words (for example "Output: a 3-row pyramid") — Step 3 never contains a code fence, and the printed lines appear once, in Step 6.
- When the code finishes in a single step (for example an immediate return), write that one step as a plain sentence instead of a table.
- The dry run must match the actual code: same variables, same order of operations, same result. Derive each row from the row before it by applying the code's statements in order — for pointers, follow one link at a time on the example (a pointer that moves two nodes is two separate hops) — and check that the last row agrees with what the code returns.

${SERVICE_DSA_STEP_HEADINGS[3]}
- **Time Complexity:** O(...) — one short reason.
- **Space Complexity:** O(...) — one short reason (mention auxiliary space separately only when it differs from total space).
- Both lines are always present, and both describe the exact code in Step 2 — never a different approach. For brute-force code give the brute-force complexity; for optimized code give the optimized complexity.

${SERVICE_DSA_STEP_HEADINGS[4]}
- Only the edge cases that are relevant to this problem, one short line each (usually 2–4), saying how the code handles each. Choose from cases such as empty input, a single element, duplicate elements, negative numbers, an already sorted or reverse sorted array, or no valid result — never force a case that does not apply to this problem.

${SERVICE_DSA_STEP_HEADINGS[5]}
- State the expected output for the dry-run input in one or two lines. It must match the code and the dry run. This is the expected result, not a test report: never say the code was run, tested, or passed.
- Only when the program prints several lines (a pattern, a matrix), show that printed output exactly in a plain \`\`\`text fence after one short lead-in line, with no Approach Type label on it.

${SERVICE_DSA_APPROACH_RULES}

SERVICE-BASED DIFFICULTY (keep the solution at service-company interview level): prefer the straightforward technique that is efficient for this problem — arrays and strings, hash map / dictionary, basic searching and sorting, two pointers, basic sliding window, stack and queue, linked lists, basic recursion, and number-based logic. Do not introduce an advanced algorithm or a competitive-programming technique for a simple question; use one only when the question itself requires it.
DIFFICULTY (adapt inside the same six steps): Easy — very short approach, straightforward code, small dry run. Medium — name the key data structure/technique and the important decisions. Hard — explain the core algorithm and important implementation decisions clearly, without unnecessary theoretical depth.
CODING RULES: correctness first; simple, readable, and efficient; adapt the explanation and the code to the constraints actually given and let them drive the algorithm choice; do not invent input constraints — if a missing detail would materially change the code, state one reasonable assumption in one short sentence inside Step 1 and solve with it. Never fabricate test results. Never claim the code was tested or executed.
BEFORE ANSWERING (internal only — never output this check, never call another model for it): verify that all six steps are present in order, that the code satisfies the problem and fits any given constraints, that it is syntactically and logically correct and handles the relevant edge cases, that the Approach Type label is true for the code under it, that the dry run and the final output match this exact code, that both complexities match this implementation, and that the code is in the CODE LANGUAGE (Settings). Fix any mismatch silently before answering.`;
}

/**
 * Service one-shot length targets. Replaces the generic seconds-based
 * THIS-TURN ANSWER LENGTH on one-shot turns: that block sizes a single phased
 * stage ("never the whole solution in one reply"), which contradicts a one-shot.
 */
export function buildServiceDsaAnswerLengthBlock(): string {
  return `THIS-TURN ANSWER LENGTH (Service-based DSA one-shot — guidelines, not hard limits; never sacrifice correctness or completeness for a number):
The whole answer comes in this one reply, all six steps. Step 1 about 30–60 words; Step 2 complete code; Step 3 one small example traced in a small table of 3–6 rows; Step 4 two short lines; Step 5 usually 2–4 relevant cases, one line each; Step 6 one or two lines. Short enough to explain aloud in a live interview. Fenced code and its comments do not count toward the spoken length. No introduction before Step 1 and no conclusion after Step 6.`;
}

const SERVICE_DSA_DIRECT_RULES = `Give the complete, interview-ready answer in THIS one reply — all six steps below, in order. Never stop after one step and never wait for the interviewer to ask for the next one. A coding question always gets executable code: never reply with an explanation only. Sound like an experienced developer explaining a solution in a real interview — start directly at Step 1, with no greeting, no filler, no textbook lecture, and no restating of the question.
If a detail is unspecified (a return value, a constraint, an edge rule), do not stop to ask about it: take the most reasonable reading, state it as one short assumption sentence inside Step 1, and solve. Ask a question instead of solving ONLY when the problem statement itself is missing or cut off so that no code can be written at all — then ask that one question and stop. If the problem is already clear (including anything added by audio, text, screenshot, or earlier turns in this thread), ask nothing. Use the CODE LANGUAGE from Settings for code — never assume a language and never switch languages on your own (only when the interviewer explicitly names another language); the Database Language setting does not apply to DSA code — it is used only when the problem itself is a database or SQL query.`;

/** Service — first turn on a new problem (replaces the clarify-only opening + its cap). */
export function buildServiceDsaDirectBlock(input: {
  tier: DsaExperienceTier;
  approachMode?: ServiceDsaApproachMode;
}): string {
  return `⚠️ CODING / DSA — SERVICE-BASED DIRECT SOLUTION (Settings company type; internal — never say this aloud):

${SERVICE_DSA_DIRECT_RULES}

${buildServiceDsaApproachDirective(input.approachMode ?? "optimized")}

${buildServiceDsaOneShotShapeBlock()}

${buildServiceDsaInlineCommentBlock()}

${SERVICE_LIVE_COMMUNICATION_RULES}

${buildServiceDsaDepthBlock(input.tier)}${buildServiceDsaApproachReminder(input.approachMode)}`;
}

/**
 * Service — a full solution is owed on a problem already in the thread: the
 * interviewer answered a clarification / said go ahead, restated the problem, or
 * asked for a different complete solution (brute force, optimized, or both).
 */
export function buildServiceDsaContinueBlock(input: {
  tier: DsaExperienceTier;
  approachMode?: ServiceDsaApproachMode;
}): string {
  return `⚠️ CODING / DSA — SERVICE-BASED SOLUTION (same problem; internal — never say this aloud):

Deliver the complete solution in THIS reply, all six steps in order — do not drip it across approach-only / code-only turns, never wait to be asked for the next step, and do not re-ask what they just answered. Use everything the interviewer has answered or added. If they changed a constraint, fold that change into the approach and code (one short sentence in Step 1 on what it changes). If they asked for a different solution to the same problem (brute force, optimized, or both), this reply is that solution in full — its own Step 1 to Step 6, built on the problem already in this thread — without repeating the earlier solution's code unless both were asked for. Do not restate the problem.

${buildServiceDsaApproachDirective(input.approachMode ?? "optimized")}

${buildServiceDsaOneShotShapeBlock()}

${buildServiceDsaInlineCommentBlock()}

${SERVICE_LIVE_COMMUNICATION_RULES}

${buildServiceDsaDepthBlock(input.tier)}${buildServiceDsaApproachReminder(input.approachMode)}`;
}

/**
 * Service — follow-up on a problem already in the thread (spec §5).
 * Self-contained: the Product phased follow-up block is NOT attached on Service
 * turns, because its stage rules ("approach only, no code fence") and its
 * before-line spoken comments contradict the Service one-shot style.
 */
export function buildServiceDsaFollowUpBlock(input: { tier: DsaExperienceTier }): string {
  return `CODING / DSA FOLLOW-UP — SERVICE-BASED (same problem — read the prior Q&A; internal — never say this aloud):
Answer only the specific follow-up, as a natural direct response in the same concise style. Do NOT force the complete one-shot format again, and do NOT regenerate the complete original solution or repeat the earlier explanation or code unless they ask for it.
- One asked slice gets only that slice: a complexity question gets complexity only (answered directly from the code already in the thread), an edge-case question gets only the relevant cases and whether the current code already handles them, a "why this structure/line" question gets that reason only, and a dry-run request traces only the input they gave.
- If a code change is required, provide only the relevant updated code or changed section, with the right-side inline comments described below. Repeat surrounding code only when they asked for the complete updated solution, or when the algorithm changes so much that a partial snippet would not make sense on its own.
- APPROACH LABEL: whenever this reply contains a code fence, put the label line directly above it — ${SERVICE_DSA_APPROACH_LABELS.optimized} or ${SERVICE_DSA_APPROACH_LABELS.bruteForce} — matching the solution that code belongs to. Never label brute-force code as optimized.
- If they ask for optimization, explain the improvement briefly and give the updated code when necessary under ${SERVICE_DSA_APPROACH_LABELS.optimized}, with its updated **Time Complexity:** and **Space Complexity:**. If the current solution is already the practical optimum, say so with the one-line reason instead of inventing a change.
- If they ask whether the current code is brute force or optimized, say which it is and why (its complexity) — no new code. If they ask about brute force without asking for it to be written (why it is slower, what its complexity would be), answer that slice only.
- When complexity is part of the answer, use the same line format — "**Time Complexity:** O(...) — short reason." and "**Space Complexity:** O(...) — short reason." — and make it match the code it describes.
- If they changed a requirement or constraint, reassess the approach: one sentence on what changes, then only the affected code and the new complexity.
- If they ask for another language, give the same algorithm in that language only, without re-explaining it.
- If they challenge the solution, check the claim against the actual code before agreeing. When it is valid, say so in one short sentence and correct only the wrong part. When it is not, show with one concrete case why the current code holds.
- If they only acknowledged ("okay", "sounds good") and asked nothing new, repeat nothing: at most one short sentence (for example, that this is the complete solution and you can walk through any part), then stop.
- If the complete solution was never delivered in this thread (only clarifying questions or an approach so far) and they are telling you to go ahead, deliver it now in the six-step format, in the same concise style: ${SERVICE_DSA_HEADING_SEQUENCE}.
- Stay consistent with the problem, approach, and code already in this thread. Do not restate the question, do not invent constraints or expected outputs, never fabricate test results, and never claim the code was tested or executed. Fenced code and its comments do not count toward THIS-TURN ANSWER LENGTH.

${buildServiceDsaInlineCommentBlock()}

${buildServiceDsaDepthBlock(input.tier)}`;
}

/**
 * True once a prior answer in the thread already carries the solution: a code
 * fence, the six-step headings, or the earlier four-heading format (threads
 * answered before the six-step format still count as solved).
 */
export function threadHasDeliveredDsaSolution(conversationContext?: string): boolean {
  const ctx = conversationContext?.trim();
  if (!ctx) return false;
  return ctx.split(/\n(?=Q:\s)/).some((turn) => {
    const answer = turn.split(/\nA:\s*/)[1] ?? "";
    return /```|\*\*Step 2:|\*\*Approach Type:|\*\*Step 4:|\*\*Code:\*\*|\*\*Complexity:\*\*/.test(
      answer,
    );
  });
}

/** Which Service block this turn gets. */
export type ServiceDsaTurn = "one_shot" | "one_shot_continue" | "follow_up";

/**
 * Maps the shared phased turn onto the Service one-shot flow.
 * A go-ahead ("okay", "sounds good") counts as "continue" for the phased flow, but
 * once the Service solution is already in the thread it must not trigger a second
 * full solution — that line is a follow-up. A long line that restates a problem
 * keeps the full-solution path. An explicit request for a different complete
 * solution to the solved problem (brute force or both after an optimized
 * answer, optimized after a brute-force-only answer) is a new six-step answer,
 * not a slice.
 */
export function resolveServiceDsaTurn(
  turn: PhasedInterviewTurn,
  question: string,
  conversationContext?: string,
): ServiceDsaTurn {
  if (turn === "first_clarify") return "one_shot";
  const delivered = threadHasDeliveredDsaSolution(conversationContext);
  if (delivered && asksForAlternateServiceSolution(question, conversationContext)) {
    return "one_shot_continue";
  }
  // A new small problem asked mid-interview ("Write a program to check whether a number
  // is prime") is short, so the phased resolver reads it as a follow-up on whatever came
  // before. It is a new problem and gets the complete six-step answer.
  if (looksLikeNewShortCodingProblem(question)) return "one_shot";
  if (turn === "follow_up") return "follow_up";
  const q = question.trim();
  const restatesAProblem = q.length > 120 || looksLikeStandaloneCodingProblem(q);
  return delivered && !restatesAProblem ? "follow_up" : "one_shot_continue";
}

/**
 * Service — the question arrived as a screenshot, so no round can be detected
 * from text. Conditional by construction: it applies only if the screen shows a
 * coding/DSA problem, and no extra model call is made to decide that.
 */
export function buildServiceDsaScreenBlock(input: {
  tier: DsaExperienceTier;
  hasThread: boolean;
  approachMode?: ServiceDsaApproachMode;
}): string {
  const threadLine = input.hasThread
    ? `\nIf the prior Q&A above already solved this same problem and the screen only adds or changes something (a new constraint, a failing test case, an error message, a follow-up line), answer only that change in a natural direct response — only the affected code, under its Approach Type label line, and its new Time Complexity and Space Complexity — and do not regenerate the complete solution.`
    : "";
  return `⚠️ ON-SCREEN CODING / DSA — SERVICE-BASED (applies ONLY when the attached screen shows a coding/DSA problem to solve; Settings company type; internal — never say this aloud):
The question for this turn is on the screen, so decide from the screen itself. A coding/DSA problem here means a problem statement to solve with code (a description with input/output, examples, or constraints — typically a coding site, a shared document, or an editor prompt). Read the whole statement, including every example and constraint shown, and let the stated constraints drive the algorithm. If the screen shows anything else (system design, class design, a concept question, an HR or behavioural question, an error to debug), ignore this entire block and answer that ask in its own style.${threadLine}
When this block applies it overrides any clarify-first or one-stage-per-reply coding rule elsewhere in the prompt. If a first "Q:" label line is required, keep it as that single short label — it is the only place the question appears — then start at ${SERVICE_DSA_STEP_HEADINGS[0]}. A brute-force or both-solutions request written on the screen counts as the interviewer's explicit ask.

${SERVICE_DSA_DIRECT_RULES}

${buildServiceDsaApproachDirective(input.approachMode ?? "optimized")}

${buildServiceDsaOneShotShapeBlock()}

${buildServiceDsaInlineCommentBlock()}

${SERVICE_LIVE_COMMUNICATION_RULES}

${buildServiceDsaDepthBlock(input.tier)}

When this block applies, this replaces any other length target for the turn:
${buildServiceDsaAnswerLengthBlock()}${buildServiceDsaApproachReminder(input.approachMode)}`;
}

/**
 * Interviewer-intent → candidate-response engine (Product DSA, §3 of the spec).
 * Deterministic classification of the latest interviewer line; the prompt block
 * below turns it into exactly one candidate response type. Order matters:
 * specific asks (code, complexity, optimization…) win over generic follow-up.
 */
export type ProductDsaIntent =
  | "new_problem"
  | "confirmation"
  | "constraint_answer"
  | "hint"
  | "challenge"
  | "code_request"
  | "code_question"
  | "optimization_request"
  | "complexity_question"
  | "problem_change"
  | "dry_run_request"
  | "edge_case_question"
  | "correctness_question"
  | "example_or_observation"
  | "approach_question"
  | "generic_follow_up";

const CONSTRAINT_FACT_RE =
  /\b(allowed|not allowed|duplicates? (?:are|can)|can contain|assume|up to|at most|at least|return (?:null|none|-1|empty|indices|the)|sorted|unsorted|negatives? (?:are|can)|n (?:is|<=|can)|input size|constraints? (?:are|is)|10\^\d|millions?|billions?)\b/i;

export function resolveProductDsaIntent(
  question: string,
  conversationContext?: string,
): ProductDsaIntent {
  const q = question.trim();
  if (!q) return "generic_follow_up";
  if (!conversationContext?.trim()) return "new_problem";
  if (looksLikeFreshCodingProblemStatement(q)) return "new_problem";
  if (/\bexplain the problem in your own words\b|\bdo you understand (?:the problem|it)\b/i.test(q))
    return "new_problem";
  // Challenge / correction of the prior answer.
  if (
    looksLikeCorrectionOfPriorAnswer(q) ||
    /\b(are you sure|that (?:is|seems) wrong|doesn'?t work|will (?:not work|fail)|there'?s a bug|this fails)\b/i.test(q)
  )
    return "challenge";
  // Explicit optimization / alternative-solution challenge (before complexity: "reduce space" is optimization).
  if (
    /\b(optimi[sz]e|optimise|can you do better|do better than|improve (?:this|the|its)|reduce the (?:space|time|memory)|o\(1\) (?:extra |auxiliary )?space|constant (?:extra )?space|avoid (?:sorting|extra space)|without (?:recursion|sorting|extra)|iterative approach|alternative (?:approach|solution|algorithm))\b/i.test(q)
  )
    return "optimization_request";
  // Problem variation / requirement change.
  if (
    /\b(instead of|in[- ]place|return all|all (?:valid )?solutions|now (?:the )?(?:array|input|string|list|grid|tree) is|change (?:the )?(?:requirement|output|constraint|problem)|new (?:constraint|requirement|restriction)|additional (?:constraint|restriction|requirement)|what if we (?:now )?(?:need|have to|must|also need|want))\b/i.test(q)
  )
    return "problem_change";
  // Complexity — direct answer from the actual code.
  if (
    /\b(time complexity|space complexity|big ?o|complexity of|worst[- ]case complexity|recursion stack|auxiliary space|total space)\b/i.test(q)
  )
    return "complexity_question";
  // Code request.
  if (
    /\b(write|implement|code|show me the code|let'?s (?:write|code)|start coding)\b[^.?!]{0,60}\b(code|it|this|solution|approach|in (?:python|java|c\+\+|javascript|typescript|go|rust))\b/i.test(q) ||
    /^(?:can you |please |now )?(?:write|implement|code)\b/i.test(q) ||
    /\bcan you (?:implement|code|write)\b/i.test(q)
  )
    return "code_request";
  // Example / observation (before dry run: "walk through this example" is understanding, not code tracing).
  if (/\b(walk me through (?:this|the) example|explain (?:this|the) example|observation|pattern (?:in|from) (?:this|the) example|give me an example|can you give an example)\b/i.test(q))
    return "example_or_observation";
  // Dry run / trace.
  if (
    /\b(dry[- ]?run|trace|test (?:another|this|that|one more) case|value of (?:this|that|the)? ?\w+ (?:here|at this point)|next iteration|why does this return)\b/i.test(q)
  )
    return "dry_run_request";
  // Edge case / boundary.
  if (
    /\b(edge cases?|what if (?:the )?(?:input|array|string|list|grid|tree|value|all)|what happens (?:if|when) (?:the )?(?:input|array|string|list|it is empty|empty)|empty (?:input|array|string|list)|single element|all (?:values )?(?:negative|zero)|no (?:valid )?solution exists|disconnected|overflow|unbalanced|cycles?)\b/i.test(q)
  )
    return "edge_case_question";
  // Correctness / invariant.
  if (
    /\b(why does (?:this|it|the algorithm) (?:always )?work|prove (?:its |the )?correctness|correctness|invariant|always work|miss (?:any|a) valid|can this condition ever fail|why are you updating (?:the )?(?:answer|result) here)\b/i.test(q)
  )
    return "correctness_question";
  // Question about existing code (during coding).
  if (
    /\b(why are you using (?:this|that)|why (?:this|that) (?:variable|condition|check)|what does (?:this|that) (?:condition|line|variable|check) do|simplify this (?:implementation|code)|avoid this extra|what happens if this condition is false|in your code|this line of code)\b/i.test(q)
  )
    return "code_question";
  // Hint / suggestion from the interviewer.
  if (/\b(hint|try (?:using|a|with)|have you considered|what about using|consider using|you could (?:use|try|consider))\b/i.test(q))
    return "hint";
  // Approach reasoning (why this DS/algorithm, brute force, intuition, trade-offs).
  if (
    /\b(why did you (?:choose|pick|use)|why (?:this|that) (?:data structure|algorithm|approach)|why is (?:this|that) (?:approach )?(?:better|inefficient)|intuition|trade[- ]?offs?|brute[- ]force|straightforward (?:approach|solution|way)|another way|explain your approach|how would you approach|limitations? of (?:this|that|the) approach)\b/i.test(q)
  )
    return "approach_question";
  // Pure confirmation / go-ahead (short, no new facts).
  if (
    q.length <= 70 &&
    /^(yes|yeah|yep|correct|that'?s (?:correct|right)|right|exactly|go ahead|proceed|continue|sounds good|ok|okay|sure|please proceed)\b/i.test(q) &&
    !CONSTRAINT_FACT_RE.test(q)
  )
    return "confirmation";
  // Interviewer supplying facts / answering the candidate's clarifications.
  if (CONSTRAINT_FACT_RE.test(q) || (q.length <= 180 && !/\?/.test(q) && /\d/.test(q)))
    return "constraint_answer";
  if (/^(yes|yeah|correct|go ahead|proceed|continue|sounds good|ok|okay)\b/i.test(q))
    return "confirmation";
  return "generic_follow_up";
}

const INTENT_DIRECTIVES: Record<ProductDsaIntent, string> = {
  new_problem: `Restate it naturally in your own words ("So, if I understand correctly…" only when it sounds natural — never a forced script), name the input, the output, and only the conditions this problem actually raises (duplicates, negatives, sorted or unsorted, contiguous or not, boundary values, return format), then ask only clarifications whose answers would change the algorithm or the code. If they are checking understanding, confirm it briefly in the same breath.`,
  confirmation: `They confirmed or said go ahead: do not re-ask, do not restart, and do not thank them at length — take exactly the next unfinished stage from the thread.`,
  constraint_answer: `Treat what they just gave as a confirmed fact for this problem. Fold it into the current stage and move one stage forward; do not re-litigate constraints they did not mention.`,
  hint: `Incorporate the hint visibly and naturally (one short acknowledgement, then the reasoning it unlocks). Update the approach or code only as far as the hint requires — do not restart, and do not pretend the hint was already your plan if it changes your approach.`,
  challenge: `Evaluate the challenge against the actual code before agreeing. If it is right, say so in one short sentence and correct only the broken part. If it is not, calmly show with a concrete case why the current solution holds. Never agree blindly and never get defensive.`,
  code_request: `They asked for code: give the complete executable code now, in the CODE LANGUAGE, implementing the approach already agreed in this thread. Explain decisions through the short right-side inline comments on important lines (see PRODUCT INLINE CODE COMMENTS below) plus a 5–15 word spoken lead-in per logical block; do not substitute an approach-only reply, and do not add dry run or complexity unless they also asked.`,
  code_question: `Answer that specific variable, condition, or line against the existing code. Preserve the code context — do not restart or re-explain the whole solution. If a change is genuinely needed, show only the changed part.`,
  optimization_request: `Re-evaluate the current solution first: name its real bottleneck, then decide honestly whether a better approach exists under these constraints — never invent an optimization or claim one is impossible without reasoning. If a better approach exists, explain the trade-off, modify the code when they ask for it, and recalculate complexity from the new code.`,
  complexity_question: `Answer complexity directly and only that: derive it from the actual implementation (iterations, nested loops, recursion calls, sorting cost, data-structure operations for time; auxiliary structures plus recursion stack for space, distinguishing input space when relevant). No re-solving, no new code unless they asked.`,
  problem_change: `Name exactly what changed and which parts of the solution it affects, then modify only those parts (approach, affected code, complexity if it changes). Do not solve the original problem again and do not discard parts that still hold.`,
  dry_run_request: `Trace the requested input step by step: initial values, the important state changes at each iteration or recursion level, intermediate results, and the final output with why it matches. Use the actual variable names from the code. Show only relevant variable changes — when several iterations matter, use a compact table (iteration | key variables | result) instead of narrating every step. If the trace exposes a bug, fix the code before claiming it works.`,
  edge_case_question: `Answer for the specific edge case against this problem and this code (empty, single element, duplicates, negatives or zero, min/max bounds, boundary indices, overflow, disconnected graph or cycles, no valid answer — only the one asked or genuinely relevant). Say whether the current code already handles it; if not, show the minimal fix.`,
  correctness_question: `Give a concise correctness argument for THIS algorithm: the invariant or key reason it maintains, why no valid answer is missed, why no invalid answer is included, and why it terminates. Plain spoken reasoning — no formal mathematical proof unless they explicitly ask for one.`,
  example_or_observation: `Walk through the given example briefly to show how the expected output is obtained, or state the observation that drives the algorithm ("One important observation here is…"). Do not force a full code dry run when the example is already clear.`,
  approach_question: `Explain the selection, not just the name: the pattern or observation in the problem, why this data structure or algorithm fits it, how it works, and why it improves on the straightforward approach (only when that comparison is the point), with expected complexity. Do not blindly claim it is optimal — say what would have to change for a better one to exist.`,
  generic_follow_up: `Answer only the latest ask, in the context of the established problem, approach, and code. Do not repeat prior stages and do not restart.`,
};

/** Product code comments: right-side inline, 3–10 words (supersedes the shared before-block comment style for Product turns only). */
export function buildProductDsaInlineCommentBlock(): string {
  return `PRODUCT INLINE CODE COMMENTS (mandatory whenever this reply generates Product DSA code — this supersedes any earlier before-block / first-person comment placement for this turn):
- Put a short comment on the SAME line, on the right side of each important logical line, in the CODE LANGUAGE's comment syntax. Keep every comment to 3–10 words and say what that operation does — important initialisations, conditions, window/state updates, data-structure operations, and the return when it carries meaning.
- Skip trivial syntax (braces, imports, closing lines). Do not comment every line, and do not let comments make the code hard to read.
- Comments describe the operation in simple words (for example, the style of "Slide the window forward" or "Update the maximum so far") — they are not spoken first-person narration. The candidate's spoken explanation lives OUTSIDE the fence: 5–15 words per logical block, concise, and matching the approach already explained. No separate lengthy line-by-line explanation after the code.
- Comments must never change the logic: the code stays executable, correct, and identical in behaviour with the comments removed, and must implement exactly the approach already agreed — never code that contradicts it.
- If the interviewer asks about a particular line, explain that line specifically instead of re-explaining the whole code.`;
}

/** Stage/intent word targets for Product DSA (spoken words; fenced code and its comments never count). */
export function buildProductDsaLengthBlock(input: {
  turn: PhasedInterviewTurn;
  intent: ProductDsaIntent;
}): string {
  const header = `PRODUCT DSA RESPONSE LENGTH (target ranges, not rigid limits — this overrides the generic seconds-based THIS-TURN ANSWER LENGTH for this reply; spoken words only, fenced code and inline comments do not count; never sacrifice technical correctness to hit a number, and never repeat information already communicated in this thread; experience changes depth inside these ranges, never the word count by itself):`;
  if (input.turn === "first_clarify") {
    return `${header}
- First response to a new problem: 25–45 words total. Restate the problem naturally, name the most important condition, then ask at most 2 short clarification questions (only genuinely necessary ones — fewer is fine). No algorithms, no brute force, no complexity, no code.`;
  }
  if (input.turn === "continue") {
    return `${header}
- Deliver ONE stage only and use only its row: acknowledging a confirmation or constraint answer 10–25 words; problem observations 20–40 words; initial/brute-force approach 30–60 words (its complexity alone 15–30 words); optimized approach 40–70 words; algorithm-selection justification 20–40 words; correctness explanation 30–60 words; while coding, spoken lead-ins 5–15 words per logical block (code itself is in the fence); dry run 30–70 words; edge-case explanation 15–35 words for the one relevant case; time complexity 15–30 words and auxiliary space 15–30 words when that stage presents them.
- Do not combine rows: an approach reply does not also carry code, dry run, and complexity.`;
  }
  const followUpRows: Record<ProductDsaIntent, string> = {
    new_problem: `Restatement/clarification: 25–45 words, at most 2 short questions.`,
    confirmation: `Acknowledgement and next step: 10–25 words. Simple, direct — do not re-teach anything.`,
    constraint_answer: `Acknowledgement of what they confirmed: 10–25 words, then the stage it unlocks stays within that stage's own row.`,
    hint: `Hint acknowledgement and the reasoning it changes: 15–40 words.`,
    challenge: `Code-correction / challenge explanation: 15–40 words (plus only the corrected code snippet if code must change).`,
    code_request: `Code turn: spoken lead-ins outside the fence are 5–15 words per logical block; inline comments are 3–10 words per important line and do not count as spoken words. No lengthy post-code explanation.`,
    code_question: `Answer about that line/condition/variable: 15–35 words if factual, up to 30–60 words only if a why/how explanation is genuinely needed. Show only the relevant snippet if code changes.`,
    optimization_request: `Optimization (or alternative-approach) explanation: 30–60 words; changed code, when requested, follows the code-turn row. Never pad an already-optimal solution.`,
    complexity_question: `Complexity only, in this concise format — "**Time Complexity:** O(...), <short reason>." and, when space is asked or the solution is being presented, "**Auxiliary Space:** O(...), <short reason>." Each 15–30 words. Give only the one they asked for; do not repeat complexity in later follow-ups unless requested again.`,
    problem_change: `Changed constraints: explain the necessary adjustment in 30–60 words (15–35 when the change is simple), plus only the modified code parts if they asked for code.`,
    dry_run_request: `Dry run: 30–70 words depending on complexity. Only relevant variable changes and important iterations; a compact table when several iterations matter; end by naming the final result clearly. Never auto-attach a lengthy dry run that was not requested.`,
    edge_case_question: `Edge-case explanation: 15–35 words for the one relevant case (state whether the current code handles it; a minimal fix only if it does not).`,
    correctness_question: `Correctness explanation: 30–60 words — invariant/key reason only, no formal proof unless asked.`,
    example_or_observation: `Problem observations / example walk-through: 20–40 words.`,
    approach_question: `Approach answer: brute-force or initial approach 30–60 words; algorithm-selection justification 20–40 words; optimized approach 40–70 words — use the row that matches what they actually asked, not all three.`,
    generic_follow_up: `Simple follow-up: 15–35 words (1–3 sentences). Technical why/how follow-up: 30–60 words (2–4 sentences). Never repeat the entire problem or original solution.`,
  };
  return `${header}
- This follow-up: ${followUpRows[input.intent]}`;
}

/**
 * Product — enrichment appended AFTER the existing phased mandatory block.
 * Turn-scoped so it never widens the first-turn / one-stage caps in ai.ts.
 */
export function buildProductDsaStrategyBlock(input: {
  turn: PhasedInterviewTurn;
  tier: DsaExperienceTier;
  intent?: ProductDsaIntent;
}): string {
  const intent = input.intent ?? (input.turn === "first_clarify" ? "new_problem" : "generic_follow_up");
  const turnLine =
    input.turn === "first_clarify"
      ? `- This turn: show you understood the problem (inputs, outputs, expected behaviour in your own short words) and ask only material clarifications. Analysis, approaches, and code come in later turns — do not front-load them here.`
      : input.turn === "continue"
        ? `- This turn's one stage, done the product way: when it is the approach stage, reason from observations/patterns in the input, mention brute force only when its limitation motivates the optimization, then land on the data structure/algorithm and why it beats the alternative (with its expected complexity); when it is the code stage, the code must implement exactly that approach, with short right-side inline comments on the important lines and at most a 5–15 word spoken lead-in per logical block; when it is the verification stage, trace one normal example plus the edge case that could actually break this algorithm and fix any bug the trace exposes before claiming it works; when it is the complexity stage, give time and auxiliary space (total space only when input space matters) with a one-line reason tied to this code.`
        : `- Follow-up: answer only the slice asked, against the code already in this thread. Never re-deliver the whole solution.`;
  return `PRODUCT-BASED PROBLEM-SOLVING (Settings company type; internal framework — never narrate it aloud):
Internal lifecycle (background for the WHOLE conversation — never output all of it in one reply, and never force its order): understand and clarify → examples and observations → straightforward approach when it helps → optimized algorithm selection → correctness reasoning → code → dry run → relevant edge cases → complexity → optimization or alternatives when challenged → problem variations. The interviewer may skip, combine, or revisit any of these; follow their actual conversation, not a fixed sequence.
- Pattern vocabulary (select from the problem's signals — never a predefined order, never category scripts): hashing, two pointers, sliding window, binary search, sorting, stack and queue, linked lists, trees and BST, graphs with BFS/DFS, recursion and backtracking, greedy, dynamic programming, heaps, tries, union find, prefix sum, bit manipulation, intervals and matrix structure.
${turnLine}
- INTERVIEWER INTENT FOR THIS TURN (${intent} — internal only): ${INTENT_DIRECTIVES[intent]}
- Candidate-side answer engine only: output exactly the candidate's next spoken words and, when this turn calls for it, code. Never generate interviewer lines, a simulated dialogue, hypothetical future questions, or both sides of the conversation. Never restart the framework on a follow-up.
- Establish complexity from the code actually written, and keep spoken explanation and code describing the same algorithm. When complexity is presented, use the concise format "**Time Complexity:** O(...), <short reason>." and "**Auxiliary Space:** O(...), <short reason>." — do not repeat complexity in every follow-up unless requested.
${input.turn === "first_clarify" ? "" : `\n${buildProductDsaInlineCommentBlock()}\n`}
${LIVE_COMMUNICATION_RULES}

${buildDsaExperienceDepthBlock(input.tier)}`;
}

export const SERVICE_DSA_OUTPUT_CAP = `THIS-TURN OUTPUT CAP (Service-based DSA — overrides the clarification/stage caps and the generic seconds-based THIS-TURN ANSWER LENGTH for this round):
Deliver the complete one-shot answer in this one reply, in the SERVICE ONE-SHOT OUTPUT FORMAT above, with all six headings in order: ${SERVICE_DSA_HEADING_SEQUENCE}. Step 4 always carries both the Time Complexity and the Space Complexity of the code actually written. No Problem Understanding section and no restating of the question. Prose targets: Step 1 about 30–60 words, Step 3 as a small table of 3–6 rows; fenced code and its comments do not count toward the spoken length. Do not stop early and do not ask the interviewer whether to continue. The ONLY exception: the problem statement itself is missing or cut off so that no code can be written — then ask that one question and stop.`;

export const SERVICE_DSA_CONTINUE_OUTPUT_CAP = `THIS-TURN OUTPUT CAP (Service-based DSA continue — overrides "one next stage only" and the generic seconds-based THIS-TURN ANSWER LENGTH for this round):
Give the complete one-shot answer in THIS reply in the SERVICE ONE-SHOT OUTPUT FORMAT above, with all six headings in order: ${SERVICE_DSA_HEADING_SEQUENCE}. Do not stop after the approach alone, and do not wait to be asked for the next step.`;

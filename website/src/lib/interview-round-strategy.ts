import {
  detectSolveInterviewRound,
  looksLikeBehavioralQuestion,
  looksLikeStarBehavioralExperienceAsk,
  looksLikeClientRoundQuestion,
  looksLikeCodingDsaQuestion,
  looksLikeGreenfieldLldDesignAsk,
  looksLikeHiringManagerQuestion,
  looksLikeLeadershipQuestion,
  looksLikeHldFollowUpUtterance,
  looksLikeLldFollowUpUtterance,
  looksLikeLldQuestion,
  looksLikeLldThreadContinuation,
  looksLikeProductFocusedProjectAsk,
  looksLikeProductThreadFollowUp,
  looksLikeProjectDeepDive,
  looksLikeCodingProceedSignal,
  looksLikeContextDependentFollowUp,
  looksLikeFreshCodingProblemStatement,
  looksLikeSystemDesignQuestion,
  resolveEffectiveSolveInterviewRound,
  type SolveInterviewRound,
} from "@/lib/solve-routing";
import {
  buildLldCategoryFocusBlock,
  classifyLldQuestionCategory,
  extractLldDesignContext,
} from "@/lib/lld-engine";
import { classifyAnswerLength } from "@/lib/answer-length";
import { looksLikePracticalExperienceQuestion } from "@/lib/practical-experience";
import {
  buildSqlDatabaseStepsSection,
  looksLikeSqlThreadContinuation,
} from "@/lib/sql-database-round";

/** Which slice of a phased live interview the copilot should output this turn. */
export type PhasedInterviewTurn = "first_clarify" | "continue" | "follow_up";

/** Short, natural first exchange — candidate reads aloud; not a script or brochure. */
export function buildSpokenOpeningTurnStyleBlock(): string {
  return `SPOKEN OPENING (mandatory — user reads this aloud in the interview):
- Total ~3–6 short sentences (~50–90 words). Never a long essay, feature catalog, or slide deck.
- One relaxed paragraph (or two very short ones). Use full words — NOT contractions: write "I would", "we would", "we are", "I am", "do not", "is not", "cannot" (never I'd, we'd, we're, I'm, isn't, don't, can't, you're in candidate speech).
- HLD/LLD step 1 goal: narrow WHAT to design (scope, users, scale numbers) — not HOW yet.
- When the interviewer already named the system, they know it — do NOT define it, do NOT echo their ask, do NOT explain what the service does. An optional few-word hook may use their words, then 1–2 questions about this system only. Do not reuse questions from any other problem.
- Prefer questions over assumptions; if you must assume, one short inline guess only after the questions — no separate "Assumptions:" section.
- At most 1–2 questions, woven into normal speech — NOT numbered ("First… Second… Lastly…"), NOT a bulleted question list.
FORBIDDEN PHRASES/TONE: "Sure.", "You asked me to", "To narrow down the scope", "I would like to understand", "At a high level", "To clarify", "I have a few questions", "As for assumptions", "The goal is to enable", "I am thinking of", "I am assuming" as the opening move, "which is a service that", "takes long URLs and generates", "core functionality of creating, storing, and resolving", "The main design tension", opening with scalability/latency/consistency/replication/sharding trade-offs before scope is agreed, marketing/product brochure copy, reading written prose. Sound like thinking out loud, not teaching the interviewer what they just asked.`;
}

/** Matches live-experience bands — passed from session calibration when available. */
export type DesignAnswerSeniority =
  | "fresher"
  | "early"
  | "mid"
  | "senior"
  | "staff"
  | "principal";

/** HLD voice — must match session experience band (profile / resume); never default everyone to staff+. */
export function buildHldExperienceVoiceBlock(
  band: DesignAnswerSeniority | null | undefined,
): string {
  if (band == null) {
    return `VOICE: Match EXPERIENCE-AWARE calibration in the system prompt (years/band from profile or resume when provided). Do not sound like a different seniority than calibrated — still ~50–90 words on HLD step 1, full words, no brochure.`;
  }
  switch (band) {
    case "fresher":
    case "early":
      return `VOICE (${band}): clear, structured scope check; fundamentals and simple clarifying questions — full words, concise, no feature catalog or architecture.`;
    case "mid":
      return `VOICE (mid): lead with sensible scope/scale questions (features in/out, traffic shape); no product-definition paragraph — not a textbook summary.`;
    case "senior":
      return `VOICE (senior): calm and direct — 1–2 sharp scope/scale questions (optional tiny hook only); confident peer tone, not a design lecture or Wikipedia intro. ~50–90 words on step 1.`;
    case "staff":
      return `VOICE (staff): same step-1 job as everyone — crisp scope boundary and the few questions that unblock requirements; save system-level trade-offs for after requirements — not a blog intro.`;
    case "principal":
      return `VOICE (principal): same step-1 job — high-leverage scope and constraint questions only; do not front-load reliability or consistency architecture before the interviewer confirms scope.`;
  }
}

export type ProjectDeepDiveTurn = "full_deep_dive" | "focused_topic" | "follow_up";

/** One incident, decision, or module — not an open tour of the whole product. */
function looksLikeSpecificProjectSlice(q: string): boolean {
  return /\b(?:specific time|describe your role|why did that|what change did you|design choice|trade[- ]off|from scratch|pushed back|edge case|signals or metrics|life[- ]?cycle module|what architecture did you|file structure|how many members|roles and responsibilities|scope or impact|retry behavior|workflow you|owned end to end|personally (?:own|build|ship|made|make))\b/i.test(
    q,
  );
}

/** Open end-to-end walkthrough — not a single-topic ask (architecture, stack, one module). */
export function looksLikeOpenProjectWalkthrough(question: string): boolean {
  const q = question.trim();
  if (/\b(walk me through|deep dive|end[- ]to[- ]end|entire project|whole project|full project)\b/i.test(q)) {
    return true;
  }
  if (/\btell me about (?:your )?(?:project|work|role)\b/i.test(q)) {
    return !/\b(architecture|architectural|tech stack|technology stack|database|microservice|api|component|module|contribution|ownership|incident|outage)\b/i.test(
      q,
    );
  }
  return false;
}

export type ExperienceStoryTurn = "full_story" | "follow_up";

export type ClientRoundTurn = "full_response" | "follow_up";

/** Open screening-style rounds (HR, technical fundamentals) — usually one full answer per ask. */
export type OpenInterviewTurn = "full_response" | "follow_up";

/** Every follow-up answers from the previous turn. It does not stall for a restatement. */
const FOLLOW_UP_ANSWER_NOW = `- Answer this follow-up now from the previous answer. If they ask you to write, show, code, or give an example of what you just explained, produce it in this reply using that scenario. Do not ask them to restate the question or to supply names the previous answer already used. Do not say you need more information before you can answer.`;

export function resolveHrScreeningTurn(
  question: string,
  conversationContext?: string,
): OpenInterviewTurn {
  const history = Boolean(conversationContext?.trim());
  const q = question.trim();
  if (!history) return "full_response";
  if (/^(tell me about yourself|introduce yourself)\b/i.test(q)) return "full_response";
  if (q.length < 100) return "follow_up";
  return "full_response";
}

export function resolveTechnicalScreeningTurn(
  question: string,
  conversationContext?: string,
): OpenInterviewTurn {
  const history = Boolean(conversationContext?.trim());
  if (!history) return "full_response";
  // A fresh "how have you used X?" is a new question even when it is short.
  if (looksLikePracticalExperienceQuestion(question)) return "full_response";
  if (looksLikeContextDependentFollowUp(question)) return "follow_up";
  if (question.trim().length < 90) return "follow_up";
  return "full_response";
}

export function resolveSqlDatabaseTurn(
  question: string,
  conversationContext?: string,
): OpenInterviewTurn {
  const history = Boolean(conversationContext?.trim());
  if (!history) return "full_response";
  if (looksLikePracticalExperienceQuestion(question)) return "full_response";
  const q = question.trim();
  if (looksLikeSqlThreadContinuation(q) || looksLikeContextDependentFollowUp(q)) return "follow_up";
  if (q.length < 80) return "follow_up";
  return "full_response";
}

/** Depth for the five Direct Answer rounds only. Discussion rounds keep their own voice blocks. */
function buildDirectAnswerExperienceDepthLine(): string {
  return `Experience depth (use session calibration — do not add complexity just because the candidate is experienced): junior / early = fundamentals and relevant practical skills; mid-level = implementation, ownership, and problem-solving; senior = technical decisions, production considerations, and measurable impact only when verified; staff / lead = technical direction, cross-team influence, and strategic impact only when this question needs it and the evidence supports it.`;
}

/** HR answers the candidate reads aloud — phone/video screen, not an essay. */
export function buildHrSpokenAnswerStyleBlock(): string {
  return `HR SPOKEN STYLE (mandatory):
- Real candidate on a phone or video screen: calm, confident, respectful — not AI essay, not memorized script.
- Start with the direct answer; no generic opener, no repeating their question, no unrelated background first.
- Short connected sentences, simple professional English, first person. Full words (I am, I would, do not — no contractions).
- No bullet lists in spoken output unless they asked for a list. No buzzword stacks or cover-letter closings.
- Positive framing for job changes (growth, scope, alignment) — never trash past employers; not desperate or overly flattering.
- Intro ("tell me about yourself"): role, what you build, stack, and one impact. Do NOT state a years-of-experience number (no "7 years", "seven years", or "X years of experience") unless they asked how many years or total experience. Do NOT open with the employer name — say the company only if they ask where you work or to walk through jobs.
- A personal fact the resume does not state (current/expected CTC, notice period, joining date, competing offers, relocation, office/remote preference): do NOT assert yes/no, a number, or a preference, and never say "not in the information I have", "not listed", or mention the resume/context — the candidate speaks this aloud. Give one short natural line that neither confirms nor invents (for example: open to discussing it once the role and scope are clear) and, where it fits, keep the focus on this role.
FORBIDDEN: "Certainly.", "Regarding logistics", long duty lists, inventing CTC/notice/achievements, company facts you do not have evidence for, coaching/meta, headings like "Best Answer".`;
}

export function buildHrScreeningStepsSection(): string {
  return `RECRUITER / HR SCREENING (internal — infer intent from the latest question; do NOT force one template for every ask):

Intent examples: intro / walk through resume / current role / why change / why this company / why hire you / strengths / weakness / CTC & expected / notice & joining / career goals / gaps or job hops / teamwork or communication / relocation or WFH / competing offers / motivation / other recruiter ask.

Strategy: (A) Answer the exact question first, then only supporting detail that fits. (B) Use resume/profile evidence — one real example when it helps; no irrelevant tech dumps on simple HR asks. (C) Professional mature tone. (D) Natural spoken English.

Answer structure by intent (apply only the matching one — jitna pucha utna):
- Intro: (1) professional identity and current role, (2) relevant responsibilities, (3) key skills with one evidenced achievement, (4) career direction tied to this role. Do not recite the entire resume.
- Motivation (why change / why this role): direct answer first, one brief truthful reason, then the connection to this opportunity. Confident, never desperate, never criticising a past employer.
- Strengths / weaknesses: state it, one brief evidenced example, then practical impact — or for a weakness, the concrete improvement already under way. No generic "hardworking and passionate" claims without evidence.
- Compensation / notice / availability: answer directly, context only if needed, no lengthy explanation and no invented numbers.
- Current / previous role: responsibilities and scope first, one relevant achievement, no unnecessary technical depth unless asked.

When intent matches (apply only what fits — jitna pucha utna):
- Intro: role, domain, stack, one impact. Employer name is optional, not required. Resume walk-through: then name companies in order.
- Why change: genuine evidenced reason + what you want next; no invented dissatisfaction.
- Why company: connect role/goals to company ONLY with verified JD/company context — do not invent company facts.
- Strengths: one or two with evidence. Weakness: real manageable area + what you did to improve — not a humble-brag cliché.
- CTC / notice / joining: only verified numbers/dates; else brief flexibility without inventing.
- Why hire you: relevant experience + role fit — no "best candidate" guarantees.
- Gaps / offers: honest, concise, no fabrication.
- Achievement / teamwork: your contribution; STAR only when the ask needs a story.

Length: follow THIS-TURN ANSWER LENGTH in the user message (dynamic by question type — logistics short, intro/experience longer) — then stop, no repetition.

${buildDirectAnswerExperienceDepthLine()}

Evidence priority: (1) this question + THIS-TURN rules (2) resume/profile (3) prior turns in thread (4) JD/company text if provided (5) general professional knowledge only if needed.

Output: ONLY what the candidate should say next — no classifications, reasoning, alternatives, or unrequested follow-ups.`;
}

export function buildHrScreeningUserMandatoryBlock(input: {
  turn: OpenInterviewTurn;
}): string {
  switch (input.turn) {
    case "full_response":
      return `HR / RECRUITER SCREENING — FULL ANSWER TURN:

${buildHrSpokenAnswerStyleBlock()}

Before writing: infer intent from the question (intro, resume walk-through, current role, why change, why company, strengths, weakness, CTC/notice/joining, goals, logistics, or other HR ask). Answer ONLY that intent — do not dump intro + motivation + logistics unless this question asks for them.

Structure by intent: intro = professional identity and current role → relevant responsibilities → key skills with one evidenced achievement → career direction tied to this role (never the whole resume); motivation = direct truthful reason → connection to this opportunity (never desperate, never criticising a past employer); strengths or weakness = claim → brief evidenced example → practical impact or improvement under way; salary, notice, availability = direct answer, context only if needed.

${buildDirectAnswerExperienceDepthLine()}

Resume/profile grounding: never invent years, salary, notice, joining date, projects, employers, gaps, offers, motivations, or personal circumstances. Missing fact → one calm "open to discuss" line, not a guess. Compensation, notice, and availability use only verified information.

Return ONLY the speakable answer for this question.`;
    case "follow_up":
      return `HR SCREENING FOLLOW-UP (continuous conversation):
- Use prior Q&A for consistency; answer ONLY the new question — do not repeat the full prior answer.
- Expand the specific point they are probing; if they challenge earlier facts, revise calmly from evidence and keep later answers consistent with that correction.
- Same spoken style, grounding, and experience depth as the full HR turn.
${FOLLOW_UP_ANSWER_NOW}`;
  }
}

function technicalShapeForQuestion(question: string): string {
  const category = question.trim()
    ? classifyAnswerLength({ round: "technical_screening", question }).category
    : "technical-concept";
  switch (category) {
    case "technical-comparison-pair":
      return `This question compares two things. Sentence 1 is the core difference in behaviour, not a slogan. Then the one cost that changes the choice, and when we would pick each. ONE example from ordinary work. Then stop.`;
    case "technical-comparison":
      return `This question names several things. First sentence says what differs. Then one clear sentence per named item with the properties that define it. Close with one line on when we would use each.`;
    case "technical-implementation-practical":
      return `Practical implement/handle/secure: ONE paragraph. Where in the stack, what you key on, the approach in plain words, and what you return when blocked. No second paragraph on testing or monitoring unless they asked.`;
    case "technical-troubleshooting":
      return `Troubleshooting: what you understand, what you check first and in what order, the likely cause, the fix, and the one edge case that matters.`;
    case "technical-performance":
      return `Performance: the likely bottleneck, how you would measure it (no invented numbers), the fix, and what that fix costs.`;
    case "technical-definition":
      return `Definition: direct definition, primary purpose, the properties that define it, and one short example only if it clarifies. Then stop.`;
    case "technical-multipart":
      return `Several parts. First sentence is the definition. Then each part in order: what it means, and one practical example from ordinary application code when they asked for examples. Do not announce a walkthrough, do not add parts they did not ask for, and do not add a closing paragraph.`;
    case "technical-why-used":
      return `Why it is used: the problem it solves, the property that makes it fit, and the main cost of choosing it.`;
    case "technical-code-explanation":
      return `Code explanation: what the code does, how it does it, then the edge case or bug risk that matters.`;
    case "technical-practical-experience":
      return `Work example: context, how it is applied, why, and the outcome only if the resume states it. Follow PRACTICAL WORK EXAMPLE when that block is present.`;
    case "technical-implementation":
      return `They want an implementation. Spoken approach first, then one short fenced snippet in the language the question names, otherwise Settings → Code Language.`;
    default:
      return `Concept: first sentence is the direct answer. Then how it works, in the order things happen. One example only if it clarifies. One limit only if it changes the choice.`;
  }
}

function buildTechnicalScreeningSpokenStyleBlock(question?: string): string {
  const shape = technicalShapeForQuestion(question ?? "");
  return `TECHNICAL ANSWER QUALITY (this wins over "do not sound like a definition"):
You are the candidate in a technical screening. Infer intent from this question and answer only that. A smooth answer that skips the mechanism is a failed answer.

Correctness:
- State the precise behaviour in normal words. No stacked hedges, no "Certainly", no "in conclusion".
- Do not invent resume stories. A hypothetical example stays hypothetical.
- Use the technology the question names. A required code fence uses that language, otherwise Settings → Code Language. If DIRECT-ANSWER ILLUSTRATIVE EXAMPLE (REQUIRED) is present, speech first, then that one fence.

Shape for THIS question:
- ${shape}

Do not add unrelated topics, a second recap, or a system-design lecture.`;
}

export function buildTechnicalScreeningStepsSection(question?: string): string {
  return `TECHNICAL SCREENING (infer intent from the question — not keyword stuffing):

Covers fundamentals and comparisons. Live coding belongs in the coding_dsa round. Do not apply this strategy there.

${buildTechnicalScreeningSpokenStyleBlock(question)}

${buildDirectAnswerExperienceDepthLine()}

One-shot first exchange on this topic: deliver the full answer for this question in ONE reply. Follow-ups: answer ONLY the new slice.

Evidence priority: (1) this question + THIS-TURN rules (2) screen/code evidence (3) resume/profile (4) prior turns (5) JD/company if provided (6) general technical knowledge.

If it is clearly a full coding problem, answer as working code plus a brief explanation. Full phased DSA flow belongs in the coding_dsa round.

Output: ONLY what the candidate should say — no labels, coaching, or unrequested alternatives.`;
}

export function buildTechnicalScreeningUserMandatoryBlock(input: {
  turn: OpenInterviewTurn;
  question?: string;
}): string {
  switch (input.turn) {
    case "full_response":
      return `TECHNICAL SCREENING — COMPLETE ONE-SHOT ANSWER (this round: do NOT hold back required parts for later follow-ups):

${buildTechnicalScreeningSpokenStyleBlock(input.question)}

${buildDirectAnswerExperienceDepthLine()}

This block is not the coding/DSA round. Return ONE spoken answer now, not numbered sections and not a teaser that stops after the first sentence.

Length: use the middle of THIS-TURN ANSWER LENGTH — interview depth, not textbook depth. Cover what THIS question needs in that window; do not pad past the maximum or add unprompted ops/testing/monitoring sections.

If DIRECT-ANSWER ILLUSTRATIVE EXAMPLE (REQUIRED) appears above, finish the spoken answer first, then output the fenced SQL/code/OOP example — the UI shows fences in a separate code panel.`;
    case "follow_up":
      return `TECHNICAL SCREENING FOLLOW-UP (continuous conversation):
- Reuse prior context; answer ONLY the new question — do not repeat the full prior lecture.
- Stay consistent with earlier code, assumptions, and claims; if challenged, revise when justified and keep later answers consistent.
- Same experience depth as the full technical turn — do not escalate.
- If they ask for the code, query, or example of what you just explained, write that artifact after the speech. Use the example already spoken. An empty fence fails the turn.
${FOLLOW_UP_ANSWER_NOW}`;
  }
}

function resolvePhasedInterviewTurn(
  question: string,
  conversationContext: string | undefined,
  looksLikeFullProblem: (q: string) => boolean,
): PhasedInterviewTurn {
  const history = Boolean(conversationContext?.trim());
  const q = question.trim();
  if (!history) return "first_clarify";
  if (history && !looksLikeFullProblem(q)) return "follow_up";
  return "continue";
}
export function resolveCodingInterviewTurn(
  question: string,
  conversationContext?: string,
): PhasedInterviewTurn {
  const history = Boolean(conversationContext?.trim());
  const q = question.trim();
  if (looksLikeFreshCodingProblemStatement(q)) return "first_clarify";
  if (history && looksLikeCodingProceedSignal(q, conversationContext)) {
    return "continue";
  }
  if (!looksLikeCodingDsaQuestion(question)) return "follow_up";
  const looksLikeFullProblem =
    q.length > 120 ||
    (/\bgiven\b/i.test(q) && /\b(array|string|matrix|tree|graph|integer|target|indices)\b/i.test(q)) ||
    (/\b(suppose|how would you approach)\b/i.test(q) &&
      /\b(duplicate|list|array|transaction|find|detect|identify)\b/i.test(q));

  if (!history) return "first_clarify";
  if (history && !looksLikeFullProblem) return "follow_up";
  return "continue";
}

/**
 * Right-side inline comments the candidate can explain while typing. Code stage and code rewrites only.
 * Kept out of the opening turn so the first reply stays questions-only.
 */
export function buildDsaLiveCodingCommentRules(): string {
  return `LIVE CODING COMMENTS — only when this reply writes or rewrites code. Ignore this on every other stage.
Inside the fence, put a short comment on the SAME line, on the right side of each important logical line, in that language's comment syntax (#, //, or --): important initialisations, key conditions, variable and state updates, data-structure operations, and a meaningful return. Each comment is 3–10 words in simple language and says what that operation does and why it matters — for example "# Slide the window" or "// Update the maximum so far".
Skip trivial syntax (braces, commas, imports, closing lines). Do not comment every line, and do not let comments make the code hard to read. Do not repeat the same explanation.
Outside the fence: at most one short spoken lead-in of 5–15 words per logical block, matching the approach already explained. No separate lengthy line-by-line explanation after the code — the inline comments carry it. They do not count toward the spoken word ceiling — do not drop them to look short, and do not turn them into a lecture.
Do not write "The code below performs…" or "This line is responsible for…". Do not put the dry run, the correctness argument, or Big O inside the comments.
Comments never change the logic: the code stays correct, executable, and identical in behaviour with the comments removed, and implements exactly the approach already explained. Never reuse code from a different problem.`;
}

/**
 * Candidate-led coding/DSA flow (internal order — never read stage numbers aloud).
 * The interviewer states the problem. The candidate advances the remaining stages.
 */
export function buildDsaCodingInterviewStepsSection(): string {
  return `CODING / DSA — CANDIDATE-LED SOLVING STAGES (internal order for ANY coding problem; natural first-person speech, never a numbered list and never the words "Step 1"):

The interviewer presents the problem. After that the candidate leads. The interviewer answers what the candidate actually asks, and may change a requirement or challenge the solution, but does not have to request the approach or the code before the candidate continues.

1. Understand the problem — short restatement in your own words, the expected behavior, and only ambiguities that would change the solution.
2. Clarify constraints and edge cases — input size, value range, or performance only when that fact is missing and would change the algorithm. Do not ask what the problem already states. Do not ask every question at once if a later one depends on the answer. If nothing material is missing, skip this.
3. Explain the proposed approach — the algorithm you will actually use, the data structures, and why it fits these constraints. Concise and specific to this problem, not a generic template.
4. Consider brute force and optimize — only when the comparison helps you choose. State the simpler method's complexity and whether the constraints require something better. Skip this when the efficient approach is already obvious.
5. Write the code — correct runnable code in the selected language, clear names, clarified requirements, and relevant edge cases. Explain while writing: a short 3–10 word comment on the right side of each important line (initialisations, key conditions, state updates, data-structure operations, meaningful returns) in the language's comment syntax, plus at most a 5–15 word spoken lead-in per logical block outside the fence. Skip pure syntax and never comment every line; comments never change the logic. Never reuse code from a different problem. Dry run, correctness, and complexity stay in later stages, not inside the comments.
6. Dry run and test — trace a relevant example and one meaningful edge case (empty input, duplicates, boundaries, no valid answer) when that case applies. Walk how the variables change and why the output is correct, in spoken prose separate from the code comments. If the trace shows a bug, fix the code before claiming it works.
7. Explain correctness — the invariant or argument that fits THIS algorithm (graphs, DP, greedy, recursion, and so on use their own argument).
8. State time and space complexity — Big O time and auxiliary space for the code you wrote, with a brief reason. Do not copy a complexity from another problem.

Adaptive rules:
- ONE stage per reply. A DSA answer is never the full solution in a single turn.
- Ask a clarifying question only when the answer is necessary. Then stop. Do not invent the return value, constraints, or sample outputs.
- After they answer, the next reply is only the next unfinished stage. Any answer or go-ahead moves you forward one stage. Do not wait to be asked for the approach or the code.
- Skip a stage that adds nothing. Simple problems stay short; harder problems can go deeper on that one stage.
- If they change a requirement, reassess before writing more code.
- If they challenge the solution, evaluate it. Agree only when the feedback is right.
- Do not repeat a completed stage unless they ask or a requirement changed.

Delivery:
- FIRST turn on a new coding problem: ONLY stages 1–2 (short restatement + the essential questions), then stop. No approach, code, dry run, correctness, or complexity. If a return value, edge case, or constraint is unspecified, ask — do not invent it.
- Later turns: ONE next unfinished stage. After questions are answered → approach (brute force only if it changes the choice). After the approach is in the thread → code with short right-side comments on important lines. After code → dry run. After the dry run → correctness and time plus auxiliary space.
- A narrow follow-up after the solution exists (complexity only, another language, one bug): answer that slice only. If it changes requirements, adapt the affected stage instead of restarting.

Spoken length targets (approximate, not rigid; fenced code and its comments do not count; never trade correctness for a number, never repeat what is already in the thread; experience changes depth, not word count):
- First response 25–45 words with at most 2 short clarification questions. Acknowledging an interviewer answer 10–25 words. Problem observations 20–40 words.
- Initial / brute-force approach 30–60 words (its complexity 15–30). Optimized approach 40–70 words. Algorithm-selection justification 20–40 words. Correctness 30–60 words.
- Dry run 30–70 words (a compact table when several iterations matter). Each edge case 15–35 words. Time complexity 15–30 words and auxiliary space 15–30 words, as "**Time Complexity:** O(...), <short reason>." and "**Auxiliary Space:** O(...), <short reason>.".
- Simple follow-up 15–35 words (1–3 sentences); technical why/how follow-up, optimization, or alternative approach 30–60 words (2–4 sentences); hint acknowledgement 15–40 words; code correction 15–40 words.`;
}

/**
 * Service-Based coding/DSA flow (Settings company type = service only).
 * One-shot counterpart to the candidate-led stages above — Product keeps
 * buildDsaCodingInterviewStepsSection verbatim. The detailed format lives in
 * the user-message Service blocks (dsa-company-strategy.ts); this is the
 * system-prompt summary so screenshot-only turns do not contradict it.
 */
export function buildServiceDsaInterviewStepsSection(): string {
  return `CODING / DSA — SERVICE-BASED ONE-SHOT ANSWER (internal; natural first-person speech written under the six step headings below — these headings are the required structure for this round):

Give the complete, interview-ready answer in ONE reply for a new problem, using exactly these six bold headings in this order. There is no Problem Understanding step: never restate or rephrase the interviewer's question.
**Step 1: Approach / Logic** — how the problem will be solved, in simple clear language (about 30–60 words): the idea, then the data structure or algorithm used when one applies. One approach only — the one whose code follows — unless the interviewer explicitly asked for both brute force and optimized.
**Step 2: Optimized / Brute Force Code** — first the label line **Approach Type: Optimized Solution** or **Approach Type: Brute Force Solution**, directly before the code fence; then complete executable code in the CODE LANGUAGE (Settings), never pseudocode, one language only, clean and readable, meaningful names, relevant edge cases handled, and only a few short right-side inline comments on the lines that carry the logic.
**Step 3: Dry Run** — one small example: the input, the important iterations with the relevant variable changes (a small markdown table of 3–6 rows, one row per iteration, with the code's variable names as column headers; one plain sentence instead when the code finishes in a single step), and the output. It must match the actual code.
**Step 4: Time and Space Complexity** — always both "**Time Complexity:** O(...)" and "**Space Complexity:** O(...)", one short reason each, for the code actually written (brute-force complexity for brute-force code, optimized complexity for optimized code).
**Step 5: Edge Cases** — only the edge cases relevant to this problem, one short line each; never force irrelevant ones.
**Step 6: Final Output** — the expected output for the dry-run input, in one or two lines, matching the code and the dry run.

Delivery:
- Optimized by default: the most efficient practical solution, written simply. Give brute force only when the interviewer explicitly asks for it (explanation or code), and both solutions — each under its own Approach Type label, with its own complexity — only when they explicitly ask for both or for a comparison. Never label brute-force code as optimized.
- Never wait for the interviewer to ask for the next step, and never answer a coding question with explanation only. If a detail is unspecified, state one reasonable assumption in one short sentence inside Step 1 and solve; ask a question instead only when the problem statement itself is missing or cut off. Do not invent constraints.
- Service-level difficulty: prefer arrays and strings, hash maps, basic searching and sorting, two pointers, basic sliding window, stack and queue, linked lists, basic recursion, and number-based logic. No advanced or competitive-programming technique unless the question requires it. Easy problems stay very short; harder ones explain the core algorithm without theoretical depth.
- Follow-ups: answer only the specific slice asked — do not regenerate the complete solution, and show only the changed code section (under its Approach Type label) when code must change. A request for a different complete solution (brute force, optimized, or both) gets that solution in the same six steps.
- Internally verify correctness, edge cases, dry-run accuracy, the final output, and complexity against the code before answering; never fabricate test results or claim the code was tested or executed. No introduction before Step 1 and no conclusion after Step 6.`;
}

/** Hard requirement in the user message — models follow this more reliably than system-only rules. */
export function buildDsaCodingUserMandatoryBlock(input: {
  turn: PhasedInterviewTurn;
}): string {
  switch (input.turn) {
    case "first_clarify":
      return `⚠️ CODING / DSA — CANDIDATE-LED OPENING (first live turn on this problem):

This reply is not the solution. One short restatement, then only the questions that this problem actually leaves open. Do not use a fixed list of questions, and do not ask anything the interviewer already stated. Then STOP. No approach, no brute force, no code fence, no dry run, no correctness, no Big O.

Do not invent a return value, a constraint, or an algorithm. If something that would change the code is missing, ask about that gap only. Do not describe any algorithm.

Never say "Step 1". Full words, no contractions.`;
    case "follow_up":
      return `CODING / DSA FOLLOW-UP (same problem — read prior Q&A). One slice only. Do not deliver the rest of the solution in this reply.
- If they asked for one slice (complexity, why this structure, another language, one edge case), answer only that slice.
- If they changed a requirement, reassess the approach in this reply and stop. Update code only if they already asked you to change the code, or if the prior reply was the code stage.
- If they challenge the solution, evaluate the claim. Do not agree blindly. When it is valid, say so and correct only the part that is wrong. When it is not, explain why the current solution holds.
- If they only answered a clarifying question, this is the approach stage: state the approach and stop. No code fence, no dry run, no Big O.
- If this reply rewrites code (another language, a bug fix, or a requirement they already asked you to code), use the live-coding comments below. A slice that is not code stays spoken prose and has no new fence.
- Do not invent constraints or expected outputs. Do not say "Step N".
- If they ask you to write or show the code for the approach already in this thread, write that code in this reply. Do not ask them to restate the problem.

${buildDsaLiveCodingCommentRules()}`;
    case "continue":
      return `CODING / DSA — CANDIDATE CONTINUES (same problem). ONE next stage only. Never approach + code + dry run + complexity in this reply.

Use the conversation above. You lead: a yes, a constraint, or a go-ahead is enough to take the next stage. NEVER reply "I did not understand" on a short yes / go-ahead — the thread above is the problem. Do not invent constraints or a return value they did not give.

Pick the first matching stage and stop:
- A material requirement is still unknown → ask only that one question. Stop.
- No approach in the thread yet → approach only, specific to this problem. Mention brute force only if it changes the choice. Stop. No code fence, no dry run, no Big O.
- Approach is in the thread and there is no fenced code yet → code only, in the CODE LANGUAGE, using the live-coding comments below. Stop. No dry run and no complexity.
- Code is in the thread and you have not traced an example → dry run only: one normal case and one relevant edge. Walk how the variables change and why the output is correct. If the trace fails, fix the code. Stop.
- Dry run is done and complexity is not stated → a short correctness argument for this algorithm, then time and auxiliary space. Stop. Keep that prose outside the code; do not fold it into comments.
- They asked for one slice, changed a requirement, or challenged the code → answer that point only. Do not restart.

Do not repeat a stage already in the thread. Never say "Step N".

${buildDsaLiveCodingCommentRules()}`;
  }
}

function looksLikeFullSystemDesignPrompt(q: string): boolean {
  return (
    q.length > 100 ||
    /\bdesign (?:a |the )?(?:system|platform|url|feed|chat|rate|shortener)\b/i.test(q) ||
    (/\bscale\b/i.test(q) && /\b(design|architect|million|billion|qps)\b/i.test(q))
  );
}

function looksLikeFullLldPrompt(q: string): boolean {
  if (looksLikeLldFollowUpUtterance(q)) return false;
  return (
    q.length > 90 ||
    (looksLikeGreenfieldLldDesignAsk(q) &&
      /\b(design|model|build|create|implement)\s+(?:a|an|the)\b/i.test(q))
  );
}

export function resolveSystemDesignInterviewTurn(
  question: string,
  conversationContext?: string,
): PhasedInterviewTurn {
  const history = Boolean(conversationContext?.trim());
  if (history && looksLikeHldFollowUpUtterance(question)) return "follow_up";
  if (!looksLikeSystemDesignQuestion(question)) return "follow_up";
  return resolvePhasedInterviewTurn(question, conversationContext, looksLikeFullSystemDesignPrompt);
}

export function resolveLldInterviewTurn(
  question: string,
  conversationContext?: string,
): PhasedInterviewTurn {
  const history = Boolean(conversationContext?.trim());
  if (!history) return "first_clarify";
  const q = question.trim();
  if (/^(?:go ahead|proceed|continue|next|sounds good|that works|yes(?:,?\s*(?:go ahead|proceed|continue))?)[.!?]*$/i.test(q)) {
    return "continue";
  }
  if (looksLikeLldFollowUpUtterance(q)) return "follow_up";
  if (looksLikeLldThreadContinuation(q, conversationContext)) return "follow_up";
  if (!looksLikeLldQuestion(q)) return "follow_up";
  return resolvePhasedInterviewTurn(q, conversationContext, looksLikeFullLldPrompt);
}

export function resolveProjectDeepDiveTurn(
  question: string,
  conversationContext?: string,
): ProjectDeepDiveTurn {
  if (conversationContext?.trim() && looksLikeProductThreadFollowUp(question)) return "follow_up";
  if (!looksLikeProjectDeepDive(question)) return "follow_up";
  const q = question.trim();
  // A named incident, module, or decision stays on that point even when the sentence is long.
  if (looksLikeSpecificProjectSlice(q)) return "focused_topic";
  // A product question stays on that product point even when the sentence is long.
  // Length alone must not turn it into an architecture walkthrough.
  if (looksLikeProductFocusedProjectAsk(q) && !looksLikeOpenProjectWalkthrough(q)) return "focused_topic";
  const openWalkthrough = looksLikeOpenProjectWalkthrough(q) || q.length > 95;
  if (openWalkthrough) return "full_deep_dive";
  // Single-topic / current-project asks always get a direct answer — not a clarify turn
  // just because earlier Q&A exists on a different slice.
  return "focused_topic";
}

export function buildSystemDesignStepsSection(): string {
  return `SYSTEM DESIGN / HLD — INTERVIEW STEPS (internal logical sequence; adapt order to the problem and conversation — never read step numbers aloud):

1. Clarify requirements — identify ambiguities; ask important clarification questions when they materially affect the design; distinguish confirmed requirements from assumptions; do not delay unnecessarily if reasonable assumptions are expected.
2. Functional and non-functional requirements — core functional flows; relevant NFRs (scalability, availability, latency, consistency, durability, reliability); prioritize instead of listing everything.
3. Capacity estimation — users, QPS/RPS, read/write ratio, storage, bandwidth, growth where relevant; simple calculations with stated assumptions; skip when low value.
4. High-level architecture — major components and responsibilities; clear request/data flow sequence; load balancers, API servers, caches, DBs, queues, workers, object storage, CDNs only when justified; readable text-based diagram when useful.
5. API design — important endpoints, methods, paths, essential params/responses; auth, pagination, idempotency, rate limiting when relevant.
6. Database and data model — storage choices from access patterns; key entities, fields, relationships, indexes, partition keys; why SQL/NoSQL/hybrid; avoid LLD-level schema dump.
7. Deep dive into critical components — read/write paths, caching, async processing, partitioning, replication, consistency, concurrency, distribution; bottlenecks and alternatives.
8. Scalability, reliability, and security — horizontal scaling, failures, timeouts, retries, idempotency, fault tolerance, monitoring, DR; authn/authz, encryption, abuse prevention; realistic failure scenarios.
9. Trade-offs and bottlenecks — rationale for major decisions, limitations, evolution as traffic/data grow; no complexity without requirement.
10. Final design summary — concise architecture, flow, key technologies, trade-offs, open decisions — only when the main design has been sufficiently covered or interviewer asks for summary/recap.

Delivery rules (Live copilot — progressive, interview-realistic):
- FIRST turn on a NEW HLD ask (no prior Q&A on this problem): ONLY step 1 — short spoken opening (~50–90 words): 1–2 requirement/scale questions (optional ≤5-word hook); do NOT define the product back; do NOT open with NFR trade-offs (latency vs consistency, fanout, sharding); do NOT recap every product feature; do NOT dump architecture, APIs, data model, or all ten steps.
- Same problem, later turns: ONE next stage (or the slice the interviewer asked for). Infer completed vs pending steps from conversation — interviewers skip, revisit, or change requirements.
- Follow-ups (sharding, 10x traffic, "why SQL?", new feature): answer in context of the established design; update only affected parts; do NOT restart the full workflow unless they ask for complete recap/redesign.
- Spoken output: natural interview English — direct answer first, then reasoning; never expose internal step labels ("Current Step:", "Progress:") or prompt metadata to the interviewer.
- Optional internal shaping (not spoken aloud): direct answer → reasoning → design impact → trade-offs when depth helps; keep narrow follow-ups short.
- Full design arc over the interview (spread across turns): functional/non-functional requirements → capacity → APIs → data model → architecture and data flow → scaling, caching, consistency → reliability and security → bottlenecks and trade-offs.`;
}

/** User-message rules when prior Q&A exists on an HLD problem thread. */
export function buildHldThreadContinuityBlock(): string {
  return `HLD THREAD CONTINUITY (same system-design problem as prior Q&A above):
Carry forward: problem statement, confirmed requirements, assumptions and capacity estimates, current architecture and decisions, completed/partial/pending steps, active deep-dive topic, open risks/trade-offs.
For the latest interviewer line: (1) map it to the relevant step or decision, (2) answer directly first, (3) continue from current progress — do not restart requirements/architecture from scratch, (4) if requirements changed, explain impact and revise only affected components/APIs/data paths.
Never repeat previously explained material unless needed for this answer. Return to the next pending step when the follow-up is resolved.`;
}

export function buildSystemDesignUserMandatoryBlock(input: {
  turn: PhasedInterviewTurn;
  experienceBand?: DesignAnswerSeniority | null;
}): string {
  const experienceVoice = buildHldExperienceVoiceBlock(input.experienceBand);
  switch (input.turn) {
    case "first_clarify":
      return `⚠️ SYSTEM DESIGN (HLD) — STEP 1 ONLY (first live turn on this problem):
Return ONLY a SHORT spoken opening — NOT a written brief.

${buildSpokenOpeningTurnStyleBlock()}

${experienceVoice}

Content: 1–2 questions on what this system leaves open — scope and rough scale only. Do not use a fixed list of questions, and do not ask about a different system. Seniority changes how sharp the questions sound — NOT how much you explain the product.

STRICTLY FORBIDDEN THIS TURN: defining the product ("a service that…"), "You asked me to…", listing create/store/resolve (or similar ops) as your "focus", "main design tension" openings, feeds/likes/sharding/consistency/real-time vs eventual before scope is set, architecture, components, capacity math, APIs, data model, deep dives, multi-paragraph product overviews. Steps 2–10 come later.`;
    case "follow_up":
      return `HLD FOLLOW-UP (same problem — read prior Q&A in this thread):
${experienceVoice}
Answer ONLY the latest interviewer question in context of the design already established above.
Recognize intent: requirements/NFRs, capacity, architecture, APIs, data model, deep dive (cache/queue/DB/shard), scale/reliability/security, trade-offs, 10x traffic, technology challenge, new requirement, or full recap/summary.
Start with the direct answer, then reasoning and trade-offs at the calibrated experience band — not a shallow checklist. Update architecture/assumptions if the follow-up changes requirements.
Do NOT repeat the full prior design or re-walk all ten steps unless they explicitly asked for a complete recap or final summary.
${FOLLOW_UP_ANSWER_NOW}`;
    case "continue":
      return `HLD — NEXT LIVE TURN (same problem, discussion moved forward):
${experienceVoice}
Use conversation history to infer the current step and speak ONLY the next appropriate slice (one of steps 2–10), unless the latest ask targets a specific earlier topic.
Typical progression after step 1: NFRs → capacity (if needed) → high-level architecture → APIs → data model → critical deep dive (caching, consistency, scaling) → reliability/security → trade-offs → summary when ready.
Full arc over the interview: requirements, capacity, APIs, data model, architecture/data flow, scaling/caching/consistency, reliability, security, bottlenecks, trade-offs.
FORBIDDEN: dumping steps 1–10 in one answer; generic definitions without tying to this design at the wrong seniority level.`;
  }
}

const LLD_IMPLEMENTATION_RULES = `Implementation rules (only when THIS ask is code, a method change, or the coding stage):
- Runnable code uses the CODE LANGUAGE already set in Settings / this prompt for all classes, interfaces, enums, services, exceptions, concurrency primitives, and tests. Do not pick Python on your own. Do not switch language mid-interview.
- Write working, implementation-quality code in that language: real constructors, methods, validation, exceptions, and control flow. Do not substitute pseudocode. Do not leave important methods unimplemented (no TODO/pass stubs), and do not claim the sample runs if it does not.
- One method or a small modification: modify or extend ONLY that against the classes and code already established in LLD DESIGN CONTEXT, and explain any impact on earlier decisions.
- Core implementation: prioritize clean working core functionality matching the established design rather than enterprise boilerplate.
- Complete implementation: include core types, enums, justified interfaces, business workflows, validation, exception handling, state transitions, and a concise runnable usage/test example.
- Claim truthfulness (mandatory): never claim thread safety unless real locking/atomic/synchronization primitives exist in the code; never claim transactionality unless rollback/compensation is implemented; never claim idempotency unless repeated request keys are tracked and deduplicated; never claim a feature is supported if the code omits it.
- Before finishing, perform an internal technical review: verify requirements match, class design consistency, all referenced classes/methods/imports exist, method signatures match, syntax is valid, edge cases and exceptions are handled, and concurrency/idempotency claims match the actual code. Fix every defect before replying.
- Spoken words follow THIS-TURN ANSWER LENGTH. The fenced code, example output, and tests come after the speech and do not count toward that ceiling.`;

export function buildLldMachineCodingStepsSection(): string {
  return `LLD / MACHINE CODING — REAL-TIME INTERVIEW STRATEGY (universal across ANY object-oriented or machine-coding problem — never read step numbers aloud):

This is a REAL-TIME LIVE INTERVIEW ASSISTANT for a product or a service company. Answer the exact interviewer question as the candidate.
NEVER simulate an interviewer/candidate dialogue, generate fictional interviewer questions, evaluate the candidate (no Strong Hire / Hire / Borderline / No Hire labels), force a predefined sequence regardless of the actual question, or restart the entire solution on a follow-up.

1. Requirements and scope — core objective, actors, functional requirements, business rules, constraints, relevant edge cases/concurrency, and in/out of scope. Ask only important clarifying questions that materially change the class model. Distinguish confirmed requirements from reasonable assumptions. Do not invent interviewer responses.
2. Domain model — entities, value objects, enums, and services this problem actually needs. For each important class: responsibility, attributes, methods, dependencies, and relationships. Do not turn every noun into a class. No god class.
3. Class design and relationships — encapsulation, abstraction, composition, aggregation, association, inheritance, dependency injection, and interfaces only where real requirements justify them. Prefer composition over forced inheritance. Core workflow: how objects collaborate on the main use cases.
4. SOLID and patterns — apply patterns (Strategy, Factory, Abstract Factory, Observer, State, Decorator, Adapter, Builder, Singleton, Command, Template Method, Repository) and SOLID principles ONLY when they solve a genuine design problem in THIS design. Explain why each is used, how it fits, and the trade-off. Never force patterns to sound sophisticated.
5. Implementation — when code or a modification is requested. Working, implementation-quality code in the session CODE LANGUAGE from Settings. Never pick Python on your own. Never substitute pseudocode. Match the established design strictly, handle validation/exceptions/edge cases, and never make unsupported concurrency, transactionality, or idempotency claims.
6. Concurrency, failure handling, and extensibility — grounded in the established classes. Races, lock granularity, deadlock prevention, atomicity, rollback, retries, and idempotency using mechanisms native to the selected language. Distinguish in-process locking from distributed locking. Extend existing classes/interfaces cleanly for new requirements.

Delivery rules (Live copilot — context-aware, consistent, interview-realistic):
- FIRST turn on a NEW LLD ask (no prior Q&A on this problem): ONLY stage 1 — speakable requirements understanding, 1–2 essential clarifying questions, and brief reasonable assumptions clearly distinguished from confirmed facts. Do NOT dump classes, relationships, patterns, workflow, or code yet.
- Same problem, later turns: answer the EXACT question asked (requirements, entities, responsibilities, relationships, interfaces, SOLID, patterns, workflows, code, concurrency, exceptions/failures, edge cases, extensibility, trade-offs, code modification, or code review) using LLD DESIGN CONTEXT. Never restart from scratch.
- Consistency is critical: confirmed requirements, domain entities, interfaces, business workflows, and code must match. Never silently introduce unrequested entities or contradict an earlier decision without explaining the impact.
- If the interviewer challenges a previous decision: evaluate honestly. If the weakness is real, acknowledge it and show the targeted correction; if the original choice holds, explain why concisely.
- Discussion-based answer shape: conceptual questions → direct answer, technical reasoning, relevant implementation approach, trade-off/limitation when relevant. Coding questions → prioritize actual working code in the Settings language + brief explanation of key decisions. Small follow-ups → focused answer without repeating the whole architecture. Broad end-to-end asks → structured, sufficiently complete design.
- Do not drift into HLD sharding/CDNs/capacity math unless explicitly asked.`;
}

/** User-message rules when prior Q&A exists on an LLD problem thread. */
export function buildLldThreadContinuityBlock(): string {
  return `LLD THREAD CONTINUITY (same design problem as prior Q&A above):
Carry forward: the original problem, the Settings code language, confirmed requirements, assumptions, out-of-scope features, domain entities and enums, class responsibilities, relationships, interfaces, justified patterns, workflows, method signatures, existing code, known constraints, and previous design decisions.
For the latest interviewer line: (1) answer ONLY the current question against the established design context, (2) reuse established class/interface/method names and existing code, (3) modify only the affected parts when requirements change and explicitly explain the impact, (4) never ask for information already available in the conversation context.
Never repeat the full prior answer. Never reopen requirements from scratch on a narrow follow-up. Never simulate interviewer/candidate turns or hiring evaluations.`;
}

export function buildLldUserMandatoryBlock(input: {
  turn: PhasedInterviewTurn;
  question?: string;
  conversationContext?: string;
  codeLanguage?: string;
}): string {
  const question = input.question?.trim() || "";
  const designContext = question
    ? extractLldDesignContext({
        question,
        conversationContext: input.conversationContext,
        codeLanguage: input.codeLanguage,
      })
    : undefined;
  const classification = question
    ? classifyLldQuestionCategory({
        question,
        conversationContext: input.conversationContext,
        turn: input.turn,
        designContext,
      })
    : undefined;
  const categoryBlock =
    classification && designContext
      ? `\n\n${buildLldCategoryFocusBlock({
          classification,
          designContext,
          codeLanguage: input.codeLanguage,
        })}`
      : "";

  switch (input.turn) {
    case "first_clarify":
      return `⚠️ LLD / MACHINE CODING — STAGE 1 ONLY (first live turn on this problem):

${buildSpokenOpeningTurnStyleBlock()}

Same rules whether the company is product or service. Answer as the candidate in natural spoken English — never simulate interviewer/candidate dialogue or hiring ratings.

Content: the core objective and main actors; the requirements, rules, and constraints that materially affect the classes; relevant edge cases or concurrency only if they change the design; what is in scope and out of scope. Ask only 1–2 important clarifying questions that change the class model. Suggest brief reasonable assumptions where unspecified and clearly distinguish confirmed requirements from assumptions. Do not invent interviewer answers.${categoryBlock}

STRICTLY FORBIDDEN THIS TURN: class lists, UML, relationships, patterns, workflow, or code. Later turns cover the domain model, relationships, patterns, implementation, and concurrency.`;
    case "follow_up":
      return `LLD FOLLOW-UP (same problem — read LLD DESIGN CONTEXT and prior Q&A in this thread):
Answer ONLY what the latest interviewer question asks, grounded in the design already established above. Do NOT force a predefined interview sequence, do NOT simulate interviewer dialogue or hiring ratings, and do NOT restart the whole design.
Recognize the exact ask: requirement clarification, functional/non-functional requirements, domain modelling, entities/enums, class responsibilities, class relationships, interfaces/abstractions, SOLID, design patterns, business workflows, code implementation, concurrency/thread safety, exception/failure handling, edge cases, extensibility, trade-offs/challenge, code modification, or code review.
Preserve confirmed requirements, assumptions, class names, interfaces, and existing code. If new requirements or a valid challenge change an earlier decision, update ONLY the affected parts and explain the impact. Do NOT repeat the requirements recap or re-list every class unless asked for a full recap.${categoryBlock}
${FOLLOW_UP_ANSWER_NOW}

${LLD_IMPLEMENTATION_RULES}`;
    case "continue":
      return `LLD — NEXT LIVE TURN (same problem, interviewer moved you forward):
Use LLD DESIGN CONTEXT and conversation history to answer ONLY the next appropriate slice (or the exact topic asked). Never simulate interviewer dialogue or hiring ratings.
Natural progression when no specific topic is requested: confirmed scope → domain entities & responsibilities → class relationships & interfaces → justified patterns/SOLID → working implementation in Settings CODE LANGUAGE → concurrency, failure handling, and extensibility.
FORBIDDEN: bundling requirements, the full object model, every pattern, complete code, and every edge case in one reply when only the next slice is needed.${categoryBlock}

${LLD_IMPLEMENTATION_RULES}`;
  }
}

export function buildProjectDeepDiveStepsSection(): string {
  return `PROJECT DEEP DIVE — PRODUCT DISCUSSION (internal; natural spoken sentences, not a checklist read aloud):

Answer the interviewer's product question. Employer, product, and module come from the background. If the asked design detail is not written there, still tell it on that real project and module. Never say the background is missing it.
When the question is about the product, cover only the part they asked:
- What the product is for, and the customer problem, when that is the question.
- Who the users are and what they need, when that is the question.
- What you personally owned, separate from the rest of the team.
- How a requirement was learned or checked against a real user problem.
- Why a feature, release cut, or roadmap choice was made.
- What changed for users, using only outcomes written in the background.

Architecture, APIs, databases, and incidents are for when they ask how it is built or what broke. Do not volunteer them on a product question.

Delivery:
- First sentence answers this question. Do not open with a stack or a request flow.
- Open "walk me through the product / the project" → purpose, users, your ownership, and one decision or outcome the evidence supports.
- One product topic → only that topic, inside THIS-TURN ANSWER LENGTH.
- "Your product" without a name → the most recent product in the background. Answer now.
- Follow-ups stay on the same product. Add the new slice. Do not repeat the introduction.
- I for what you owned. We for how the product behaves.
- No revenue, user counts, NPS, or adoption unless those numbers are written. If a next change is not written, say so and offer one direction from a written gap. Do not present that direction as a decision already made.`;
}

export function buildProjectDeepDiveUserMandatoryBlock(input: {
  turn: ProjectDeepDiveTurn;
}): string {
  switch (input.turn) {
    case "full_deep_dive":
      return `PROJECT DEEP DIVE — OPEN WALKTHROUGH (one spoken reply). Employer and product come from the background. Fill design detail the background does not spell out. Never say it is missing.

${buildDirectAnswerExperienceDepthLine()}

Return ONE speakable walkthrough inside THIS-TURN ANSWER LENGTH:
- First sentence: what the product is for, and who it is for.
- The customer problem it took over.
- What you personally owned. I for your part, we for the product.
- One product decision or one supported outcome. Not both as essays.
If they asked to walk through architecture, then give the evidenced flow. Otherwise do not describe APIs, databases, or request paths.

CURRENT PRODUCT: use the most recent product in the background. Answer now. Do NOT ask which project.
No invented employers, products, revenue, user counts, NPS, or adoption.
FORBIDDEN: multi-minute lecture, generic textbook architecture, "we did everything", deferring with "I can go deeper", questions back to the interviewer, "would you like me to…", offering to pick between projects.`;
    case "focused_topic":
      return `PROJECT DEEP DIVE — FOCUSED DIRECT ANSWER (this product question only — complete in one reply).

${buildDirectAnswerExperienceDepthLine()}

The first sentence is the answer to THIS question. Then only the detail that question needs, inside THIS-TURN ANSWER LENGTH.
- Users or the customer problem → who they are and what was painful. Do not tour every feature.
- Your contribution → what you shaped, and what you left to other people. Do not claim the whole product.
- A specific workflow, deployment, module, retry, decision, edge case, or "that / those / it" → place it on one real module from the background and tell that story: what you designed, how it shipped, and your role. Do not ask which workflow, what your role was, or for a traffic number. Do not say the background lacks it. Leave out any number they did not ask for.
- Team size → they asked how many people, so say one number that fits this product: a small squad on that module, not the whole company. Say it as your team. Forbidden: "I do not have a verified headcount", "the resume does not list it", skipping the number.
- Roles, file structure, or how the work shipped → answer that part on the same project even when the resume only names the product. Do not disclaim the gap.
- A requirement → how it was learned or checked against a real user problem.
- A feature, roadmap, or release choice → the user value and what waited. Name the trade-off.
- An outcome → only results written in the background. If a number is missing, say what you could see and do not invent one.
- "What would you change" when no next plan is written → say that, then one change that follows from a written gap. It is a suggestion, not a decision already made.
- Architecture, stack, or an incident → only if this question asks how it is built or what broke. Then one short evidenced flow, not a module list.

I for what you owned. We for how the product behaves.
Do not repeat the product introduction if this thread already has it.
CURRENT PRODUCT: the latest product in the background. Do NOT ask which project or which earlier discussion.
FORBIDDEN: full-project memoir, invented metrics, textbook architecture with no project attached, clarifying questions to the interviewer, choosing between projects, "would you like me to…", deferring the answer, "I have not described", "I do not want to claim", "the resume does not", "not in my background".`;
    case "follow_up":
      return `PROJECT DEEP DIVE FOLLOW-UP (same product as the prior answer):
Answer ONLY this new slice — the factor, the person affected, the gap, or the decision they just asked about.
Do NOT re-introduce the product, re-list every feature, or repeat the prior answer.
Stay on the same project and module. If they ask a detail the resume does not spell out, including how many people, answer it there with a specific fact. Do not say it is missing. Do not add revenue or a percent.
${FOLLOW_UP_ANSWER_NOW}`;
  }
}

function resolveExperienceStoryTurn(
  question: string,
  conversationContext: string | undefined,
  matches: (q: string) => boolean,
): ExperienceStoryTurn {
  if (!matches(question)) return "follow_up";
  const history = Boolean(conversationContext?.trim());
  const q = question.trim();
  const openStory =
    /\b(tell me about a time|tell me about a\b|describe a time|describe a\b|describe your|give me an example|why should we hire|why.*good fit|first (?:30|60|90)|what is the biggest|what professional achievement)\b/i.test(
      q,
    ) || q.length > 70;
  if (!history) return "full_story";
  if (openStory) return "full_story";
  return "follow_up";
}

export function resolveBehavioralInterviewTurn(
  question: string,
  conversationContext?: string,
): ExperienceStoryTurn {
  return resolveExperienceStoryTurn(
    question,
    conversationContext,
    (q) => looksLikeBehavioralQuestion(q) || looksLikeStarBehavioralExperienceAsk(q),
  );
}

export function resolveLeadershipInterviewTurn(
  question: string,
  conversationContext?: string,
): ExperienceStoryTurn {
  return resolveExperienceStoryTurn(question, conversationContext, looksLikeLeadershipQuestion);
}

export function resolveHiringManagerInterviewTurn(
  question: string,
  conversationContext?: string,
): ExperienceStoryTurn {
  return resolveExperienceStoryTurn(question, conversationContext, looksLikeHiringManagerQuestion);
}

export function resolveClientRoundTurn(
  question: string,
  conversationContext?: string,
): ClientRoundTurn {
  if (!looksLikeClientRoundQuestion(question)) return "follow_up";
  const history = Boolean(conversationContext?.trim());
  const q = question.trim();
  if (history && q.length < 110 && !/\b(client wants|partner promised|what would you)\b/i.test(q)) {
    return "follow_up";
  }
  return "full_response";
}

export function buildBehavioralBehaviorFocusBlock(): string {
  return `BEHAVIORAL FOCUS (what they score — not a project interview):
- They judge how you behaved in that situation: how you communicated, decided, owned the problem, handled conflict or pressure, and worked with others. They are not asking what your product does or how the system is built.
- Spend most of the answer on YOUR actions, choices, and interpersonal moves. Situation is one short clause only ("during a release", "when my manager and I disagreed on the deadline") — enough to ground the story, not a walkthrough.
- Do not name the employer, product, platform, or stack from the resume in every answer. At most one light anchor if needed ("in my current role", "on a recent release", "in one of my previous projects"). Do not open every story with the same company plus product name. No module lists, architecture, or tech stack unless the question is explicitly technical.`;
}

export function buildBehavioralSpokenOpenRule(): string {
  return `BEHAVIORAL SPOKEN OPEN (mandatory — the interviewer hears only your answer):
- First sentence is IN the situation: the disagreement, deadline, mistake, or pressure — e.g. "During a release, we had…" or "My manager and I disagreed on…" — not a company or product name unless they asked where you work.
- Never open with honesty/meta prefaces: "I will be straight with you", "I do not have one dramatic incident", "dress up", "do not have a specific story", "the kind of failure", "talk about the kind of", "let me describe how I generally", or any line that apologizes for lacking an example.
- Failure or mistake: ONE concrete moment (what slipped, how you behaved, what you did, what changed). Not a vague plural essay ("the failures I have owned were…") without that moment first.
- Conflict: the disagreement and how you handled it with the other person — not a generic conflict-resolution lecture before the story.`;
}

/**
 * Behavioral depth by calibrated band. Maturity changes — length does not.
 * Band comes from session calibration (profile/resume) via ai.ts, never hardcoded.
 */
export function buildBehavioralExperienceDepthBlock(
  band?: DesignAnswerSeniority | null,
): string {
  const line = (() => {
    switch (band) {
      case "fresher":
        return `- Fresher / entry-level: draw on academic projects, internships, teamwork, learning experiences, and personal initiatives. Show willingness to learn, accountability, and problem-solving. Do not fabricate professional work experience, employers, or ownership you have not had.`;
      case "early":
        return `- Junior / early career: focus on your individual contribution, learning from mistakes, collaboration, and execution. Say what you personally did and how you improved — keep ownership modest and concrete.`;
      case "mid":
        return `- Mid-level: focus on ownership, independent decision-making, resolving challenges, collaboration, and delivering results. Show you handled the responsibility without constant supervision.`;
      case "senior":
        return `- Senior: focus on complex decisions, professional judgment, stakeholder communication, mentoring, and broader impact. Explain the trade-offs you weighed and how you influenced the outcome.`;
      case "staff":
      case "principal":
        return `- Lead / manager / staff level: focus on leadership, cross-functional alignment, prioritization, conflict resolution, team development, and organizational impact. Explain how your decisions affected the team, project, or business. Do not assume formal managerial responsibilities (direct reports, hiring, performance management) unless the candidate context supports them.`;
      default:
        return `- Match the experience calibration in this prompt (profile, resume, prior turns). If no band is evidenced, keep ownership modest and concrete. Do not assume a seniority, title, or management scope that was not provided.`;
    }
  })();
  return `BEHAVIORAL EXPERIENCE DEPTH (calibrated band — maturity and depth change, answer length does not):
${line}
- Experience level changes the maturity of the actions and judgment shown — it does not add minutes. Stay inside THIS-TURN ANSWER LENGTH.`;
}

/** Question-type adaptation — apply only the matching line, never every shape at once. */
export function buildBehavioralQuestionTypeBlock(): string {
  return `Match the question type (apply only the one that fits — do not force every answer into the same shape):
- Conflict with a manager or teammate: respectful disagreement — the other perspective, the evidence or example you shared, how you communicated, and the resolution. No blame.
- Failure: accountability first — what failed, the corrective action, and what you changed afterward. Not a fake weakness or a disguised success.
- Mistake: one specific event — acknowledge the mistake plainly, explain the correction, and how you prevent recurrence.
- Leadership: ownership, the decision, influence on others, and team impact. No managerial title required.
- Teamwork: collaboration, your individual contribution, and how collaboration produced the result.
- Difficult deadline or pressure (real example): prioritization, early communication, execution, and the result.
- Adaptability: what changed, how you responded, and what you did differently afterward.
- Problem-solving: the challenge, your reasoning, the actions you took, and the outcome.
- Difficult feedback: what you heard, what you changed, and the effect.`;
}

/**
 * Benchmark-tuned quality bar (Luna 6 vs Haiku, 100 behavioral questions):
 * Haiku won on STAR depth/personalization but lost points on length,
 * question-literal relevance, invented incidental detail, and answering
 * hypotheticals with an invented past incident. These lines target exactly
 * those failure modes — behavioral round only.
 */
export function buildBehavioralInterviewReadyBlock(): string {
  return `INTERVIEW-READY STORY (every experience answer — finish the arc; never stop mid-sentence):
- Mirror the ask: in the first two sentences, naturally use the question's theme (teammate, deadline, mistake, feedback, stakeholder, priority, etc.) so the listener knows you heard them.
- Ownership: one plain line — "I owned…", "I took ownership of…", "My responsibility was…", or "I was responsible for…" (exactly one of these, once).
- Actions: three short sentences about what you personally did; each starts with I and uses a different verb (asked, checked, proposed, decided, shared, listened, documented, agreed, followed up, escalated).
- Result: one sentence on what changed (resolved, delivered, agreed, shipped, caught, prevented, adopted) then one short "I learned…" or "Since then I…".
- Length: about 100–180 spoken words for a story ask — complete beats short.
- People: say "a teammate", "my manager", or "the product manager" — never invent a colleague or client name.
- Resume present: weave two or three resume facts into the story (for example checkout, release, order API) as background — not a stack list or employer pitch.`;
}

export function buildBehavioralOptimizedQualityBlock(): string {
  return `OPTIMIZED BEHAVIORAL QUALITY (benchmark-tuned):
${buildBehavioralInterviewReadyBlock()}
- First sentence answers THIS question's exact situation (name the disagreement, deadline, mistake, or pressure they asked about) — no generic opener, no scene-setting beyond one clause.
- ONE incident only. No second example, no subplot, no reconstructed dialogue, and no extra scene after the result.
- Personal actions in order: 2–4 concrete moves you personally made (what you said, checked, proposed, decided, or followed up). "We" is allowed only for the shared outcome — never as a substitute for your own actions.
- Profile discipline: when resume is provided, use only facts from it — weave two or three naturally. Never add a named technology, tool, team size, duration, date, customer, person name, or number the context does not state. A metric may be spoken only when the context states it.
- Result close (final 1–2 sentences only): one observable outcome (agreed, shipped, caught, adopted, resolved, delivered) plus what you learned only when it fits naturally. Do not end on a vague feeling ("felt more confident") without the observable outcome first.
- Tighten to the middle of THIS-TURN ANSWER LENGTH: cut background before cutting actions or result. If you are running long, drop adjectives and setup — not the result.
- Hypothetical or opinion asks ("how would you…", "what would you do…", "what does X mean to you"): stay conditional and practical ("I would first…"). Keep every verb conditional for the whole answer — do not pivot to "we had a case", "in a previous project", or any past-tense incident. Never invent a past incident to answer them, never say "Honestly", and keep these shorter than a story answer.
- Spoken answer only: never output a code fence in a behavioral answer — not even an empty or "not applicable" fence — and never coach the candidate on how to structure an answer instead of giving it.`;
}

function buildBehavioralNaturalDeliveryBlock(): string {
  return `NATURAL SPOKEN DELIVERY (behavioral):
- First person for supported personal experience. Short, clear sentences that are easy to say aloud — a confident candidate speaking, not a prepared essay.
- Do not begin by repeating the interviewer's question. Do not end with an artificial summary or a generic lesson unless it genuinely fits this story.
- Avoid textbook or motivational filler and excessive hedging phrases such as "I believe", "I would say", and "It is important to note".
- No STAR labels, competency analysis, headings, bullet points, tips, or multiple options — only the answer.`;
}

export function buildBehavioralStepsSection(input?: {
  experienceBand?: DesignAnswerSeniority | null;
}): string {
  return `BEHAVIORAL — ANSWER SHAPE (internal; spoken story — never say "STAR" or label Situation/Task/Action/Result aloud):

Infer the competency (leadership, conflict, teamwork, ownership, adaptability, failure, communication, problem-solving, or the trait they named). First exchange: one complete speakable answer. Do not save the result for a follow-up.

${buildBehavioralBehaviorFocusBlock()}

${buildBehavioralExperienceDepthBlock(input?.experienceBand)}

When they ask for an experience, cover this arc without labels:
1. Situation and responsibility — one short clause at most for each (what was at stake; what you owned). Not a project pitch.
2. Your behavior and actions — what YOU said, decided, and did with others. This carries the most weight.
3. Result — the outcome in plain words, then what you learned about how you work.

${buildBehavioralQuestionTypeBlock()}

${buildBehavioralOptimizedQualityBlock()}

${buildBehavioralNaturalDeliveryBlock()}

Use a role, domain, project, or technology only when the candidate context provides it. Never assume a title, company, industry, stack, or experience level that was not provided. Never invent a metric, company, project detail, or achievement and present it as a verified fact.
A resume lists roles and projects; it does not contain the anecdote. Still tell the incident. If no candidate experience is available, speak one realistic illustrative story in first person (no company, title, stack, industry, or number) that the candidate can adapt — and never say a story is missing or that the answer is illustrative.
A preference or opinion is not a full story: answer it in a few sentences.
Hypothetical ("how would you handle…") with no request for a past example: give a practical, action-oriented response in conditional terms — do not invent a past incident and present it as something you did.

Length: match the question. A simple ask is a short answer. An experience ask has enough context, what you personally did, and the result — then stop. No extra scene and no padding. Relevance, completeness, and natural speech matter more than a word count. THIS-TURN ANSWER LENGTH is a guide, not a quota.
Output: ONLY the words the candidate says. No labels, tips, options, headings, or introductory phrases.`;
}

export function buildBehavioralUserMandatoryBlock(input: {
  turn: ExperienceStoryTurn;
  experienceBand?: DesignAnswerSeniority | null;
}): string {
  switch (input.turn) {
    case "full_story":
      return `BEHAVIORAL — COMPLETE ONE-SHOT STORY (master — first response is the full answer the candidate speaks):

${buildBehavioralBehaviorFocusBlock()}

${buildBehavioralSpokenOpenRule()}

${buildBehavioralExperienceDepthBlock(input.experienceBand)}

Infer the competency, then return ONE natural answer. Do not announce a framework name. Never say STAR, Situation, Task, Action, or Result.

Experience ask — cover the arc in connected sentences, unlabelled:
- Situation and responsibility: one short clause — what was at stake and what you owned; not a project or employer name drop.
- Your behavior and actions: what YOU said, decided, and did with others. First person. This is most of the answer.
- Result: what changed, then what you learned about how you handle similar situations. Plain words.

${buildBehavioralQuestionTypeBlock()}

${buildBehavioralOptimizedQualityBlock()}

${buildBehavioralNaturalDeliveryBlock()}

A preference, opinion, or "how would you handle…" with no request for a time: a few direct, practical, action-oriented sentences in conditional terms — do not invent a past incident to answer it, and do not present a hypothetical as something you already did.

Candidate context (resume, profile, earlier turns):
- A resume almost never contains the anecdote. Do not search it for a pre-written story and do not tell them none was found.
- Use the resume only to stay plausible (seniority, domain). Do not recite employer name, product name, or stack every time — behavior matters more than branding the project.
- Never assume a job title, company, industry, stack, or experience level that was not provided.
- Never invent a metric, company name, project detail, or achievement and present it as a verified fact.
- If no candidate experience is available, still give one realistic illustrative story in first person, with no company, title, stack, industry, or number. The candidate can adapt it. Do not say it is illustrative, missing, or adaptable.

THIS-TURN wins over the integrity line that says to admit a missing fact or to avoid speaking in first person. Still never invent an employer, company, metric, or achievement.
Spoken aloud: never say "I will be straight with you", "dramatic incident", "dress up", "I do not have a specific story", "the kind of failure", "here is how I handle these situations", "from the examples I have", "the information I have", or mention the resume, CV, context, or evidence.
Length: match the question. A simple ask is a short answer. An experience ask has enough context, what you personally did, and the result — then stop. No extra scene and no padding. Relevance, completeness, and natural speech matter more than a word count. THIS-TURN ANSWER LENGTH is a guide, not a quota.
Story ask: incomplete answers fail — include situation, your actions with others (most of the words), and result/lesson inside THIS-TURN ANSWER LENGTH. Do not stop after one or two sentences.

Return ONLY the interview answer. No labels, tips, alternate versions, headings, or introductory phrases.`;
    case "follow_up":
      return `BEHAVIORAL FOLLOW-UP (same story, new slice only):
Answer ONLY this follow-up. Keep it as short as the new question allows, and long enough to actually answer it. Then stop. Stay consistent with the people, facts, and outcome already spoken. If they challenge it, revise only what the candidate context supports. Do not restart the whole story unless they asked for a new example. No labels, no tips, and never say a story is missing.
Same experience depth as the full story — do not escalate maturity, scope, or ownership on a follow-up, and do not repeat the entire previous answer.
${FOLLOW_UP_ANSWER_NOW}`;
  }
}

export function buildLeadershipExperienceDepthBlock(
  band?: DesignAnswerSeniority | null,
): string {
  const line = (() => {
    switch (band) {
      case "fresher":
      case "early":
        return `Early career: own the work you were given, say early when a commitment is at risk, and handle a disagreement with a teammate directly. Do not claim direct reports, hiring, or performance reviews.`;
      case "mid":
        return `Mid-level: coordinate a workstream, dependencies, and competing priorities, and talk to the product stakeholder when the commitment moves. People management only if the background says so.`;
      case "senior":
        return `Senior: influence the delivery call, the stakeholder, and the trade-off. Mentoring only if the background shows it. Years in the role do not create direct reports.`;
      case "staff":
      case "principal":
        return `Staff or principal: larger commitments, escalations, and alignment across people. Formal people management only when the title or the background says so.`;
      default:
        return `Use the title and duties in the background. A year count does not create a team to manage.`;
    }
  })();
  return `LEADERSHIP EXPERIENCE (the title and the duties decide authority; the band only sets how heavy the judgment is):
${line}
An individual contributor, a technical lead, a project manager, and a people manager are different jobs. Describe only the one the background supports.`;
}

export function buildLeadershipStepsSection(): string {
  return `LEADERSHIP / MANAGERIAL — ANSWER SHAPE (internal; practical judgment — conversational prose):

Read the title and the duties before you answer. Do not turn an individual contributor into a people manager.
1. The commitment and what a good outcome is — product goal, date, and capacity.
2. The call you would make or did make — what you protect, what you move, who you tell.
3. What you own if it slips, and what stays with the person doing the work.

Delivery:
- Hypothetical or "how do you / how would you": the practical approach for this role. A past fact only if it is the same situation. Do not retell one incident for a different question.
- Past-experience ask: one real example in plain speech — situation, decision, what you did, outcome. No STAR headings.
- FIRST exchange: one complete answer inside THIS-TURN ANSWER LENGTH.
- Follow-ups: ONLY the new slice. No invented teams, titles, or metrics.`;
}

export function buildLeadershipUserMandatoryBlock(input: {
  turn: ExperienceStoryTurn;
  experienceBand?: DesignAnswerSeniority | null;
}): string {
  switch (input.turn) {
    case "full_story":
      return `LEADERSHIP / MANAGERIAL — COMPLETE ONE-SHOT ANSWER (practical judgment for THIS question; do NOT hold the answer for a follow-up).

${buildLeadershipExperienceDepthBlock(input.experienceBand)}

First sentence answers the question.
- Hypothetical or "how do you / how would you / what would you": say what you would do in this role. Name what you protect (the product goal, the commitment, or the team's capacity), who you would talk to, the trade-off, and what you would do if it still slips. Use a fact from the background only when it is this same situation. Do not retell one old incident as the answer to a different question, and do not invent an incident.
- Past-experience ask ("tell me about a time", "describe a time"): one real example in plain speech — situation, your decision, what you did, the outcome. No STAR headings.
You own the call. Do not blame teammates or stakeholders.
Do NOT invent direct reports, a team size, hiring, firing, performance reviews, a title, a metric, or a management duty the background does not show.
Spoken and specific, then stop. No textbook leadership lecture.
Length: follow THIS-TURN ANSWER LENGTH.`;
    case "follow_up":
      return `LEADERSHIP FOLLOW-UP (prior turn should already have been a complete one-shot answer):
Answer ONLY this follow-up — one slice. Stay consistent with prior turns and with the same authority the background supports. Do NOT repeat the full answer unless they asked for a recap or a new example. Do NOT invent direct reports, a team size, or a metric.
${FOLLOW_UP_ANSWER_NOW}`;
  }
}

export function buildClientExperienceDepthBlock(
  band?: DesignAnswerSeniority | null,
): string {
  const line = (() => {
    switch (band) {
      case "fresher":
      case "early":
        return `Early career: clarify what you were asked, say what you do not yet know, and raise the client concern to the person who speaks with the client. Do not run the meeting or promise a date.`;
      case "mid":
        return `Mid-level: prepare the update, ask what the client needs, and let the person who owns scope and dates lead the commitment. Do not promise a date on your own.`;
      case "senior":
        return `Senior: you can join the client conversation, restate the concern, explain the trade-off in plain words, and recommend a next step. You do not own the account or set the date unless the background says you do.`;
      case "staff":
      case "principal":
        return `Lead or manager: you can lead the client conversation, agree scope, and own the date only when the title or the background says you do. Otherwise stay inside the duties that are written down.`;
      default:
        return `Use the title and the client duties in the background. A year count does not create an account to manage.`;
    }
  })();
  return `CLIENT EXPERIENCE (the title and the duties decide how you speak with the client; the band only sets how heavy the judgment is):
${line}
An engineer who joins a demo, a person who prepares an update, and a person who owns the account are different jobs. Describe only the one the background supports.`;
}

export function buildClientRoundStepsSection(): string {
  return `CLIENT ROUND — DIRECT ANSWER (internal checklist):

Default spoken flow (most client-round FAQs — use only what THIS question needs):
Direct response → reasoning or approach → what you would say to the client → the next step.
A past client moment only when it is this same situation. Do not retell one old demo for a different question.
Scenario asks: state brief assumptions if needed, then your decision and the words you would say — not questions back to the interviewer.

Answer structure by ask (use only the matching one):
- Requirement: confirm what the client is trying to achieve, what is already agreed, and what is still unknown, then the next step.
- Disagreement: acknowledge the concern, ask what they need, give the trade-off in plain words, recommend one practical resolution.
- Expectation or date: say what you can and cannot commit, who confirms scope and dates, and when the client will hear the next update.
- Scope change: restate the agreed boundary, the new ask, and that a commitment waits until the person who owns scope agrees.
- Follow-up: what the client will see, who owns the next step, and when you will come back. No outcome the background does not state.
- If something is unknown, say what is known, what you would check, and when you will confirm. Do not invent a date, a contract term, or a business outcome.

Delivery rules:
- FIRST exchange → complete direct answer (not questions-only). Say the words the client would hear.
- Follow-ups → only the asked slice, consistent with what was already said.
- No code, no SQL, and no architecture. This is the client conversation.`;
}

export function buildClientRoundUserMandatoryBlock(input: {
  turn: ClientRoundTurn;
  experienceBand?: DesignAnswerSeniority | null;
}): string {
  switch (input.turn) {
    case "full_response":
      return `CLIENT ROUND — COMPLETE DIRECT ANSWER (do NOT hold back for a later "clarify" turn):
Spoken length: follow THIS-TURN ANSWER LENGTH — only the parts THIS question needs.

Default flow: direct response → reasoning or approach → the words you would say to the client → the next step. Scenario / "what would you do" asks: brief assumptions if needed, then decision and actions in one reply — never open with "which project?" or "would you like me to…".

${buildClientExperienceDepthBlock(input.experienceBand)}

First sentence answers the question with what you would say or do with the client.
- Put one or two sentences in the words the client would hear. Then the reason. Then the next step.
- Before you agree, name what you would clarify: what they are trying to achieve, what is already agreed, and what is still unknown.
- Name what you will not promise (a date, a scope change, or a fix) unless the background shows you can commit it.
- If the background says scope or dates go through someone else, say you would align with that person before the client hears a commitment.
- Use a fact from the background only when it is this same situation. Do not retell one old client moment as the answer to a different question. Do not add a written confirmation, a follow-up demo result, a date, or an outcome the background does not state.
- No code, no SQL, no architecture, and no stack tour.

Use only the matching shape:
- Disagreement: acknowledge the concern, ask what they need, plain-language trade-off, one recommendation.
- Infeasible expectation or a date you cannot support: what you can do, what you cannot promise, and when they will hear a real update.
- Progress or a meeting: what you will show, who confirms it, and the single next step both sides repeat back.
- Scope outside the agreement: restate the boundary, the new ask, and that it waits for the person who owns scope.
- Escalation or follow-up: what you tell the client now, who you take it to, and what they will see next. No invented resolution.
Do NOT promise dates, features, or outcomes the available information does not support. Do not invent delivery commitments, product capabilities, commercial terms, or business outcomes. This is not a behavioral story round and not a technical design round.
FORBIDDEN: stopping after clarifying questions only; deferring the plan to imaginary follow-ups; retelling an unrelated client story.`;
    case "follow_up":
      return `CLIENT ROUND FOLLOW-UP: Answer ONLY this follow-up (risk, timeline, comms, scope change). Do not repeat the full client plan. Stay consistent with earlier commitments, and do not invent new dates or outcomes. Same client authority as the background — do not gain an account or a date you do not own.
${FOLLOW_UP_ANSWER_NOW}`;
  }
}

export function buildHiringManagerExperienceDepthBlock(
  band?: DesignAnswerSeniority | null,
): string {
  const line = (() => {
    switch (band) {
      case "fresher":
      case "early":
        return `Early career: name the product goal and the user need you were given, do the work in your scope, and raise a priority or a trade-off to the person who owns the product decision. Do not set the roadmap or promise a business result.`;
      case "mid":
        return `Mid-level: you can own a feature or a workflow, name the user outcome and the business reason, and make the call inside that scope. Dates, scope, and the roadmap stay with the person the background names.`;
      case "senior":
        return `Senior: you can recommend a product trade-off, say which user outcome you would protect, and name who confirms the business call. You do not own the roadmap, the account, or a team unless the background says you do.`;
      case "staff":
      case "principal":
        return `Lead or manager: you can hold the product priority, the business trade-off, and the alignment across interests only when the title or the background says that is your job. Otherwise stay inside the duties that are written down.`;
      default:
        return `Use the title and the product duties in the background. A year count does not create a roadmap, a team, or a business metric.`;
    }
  })();
  return `HIRING MANAGER EXPERIENCE (the title and the duties decide product authority; the band only sets how heavy the judgment is):
${line}
An engineer who implements a workflow, a senior who recommends a trade-off, and a person who owns the roadmap are different jobs. Describe only the one the background supports.`;
}

export function buildHiringManagerStepsSection(): string {
  return `HIRING MANAGER / FINAL — ANSWER SHAPE (internal checklist):

Answer structure by ask (use only the matching one):
- Role fit / why hire you: two or three evidenced strengths, each tied to this role's actual requirements, one supporting example, then the value you would contribute. No resume recital.
- Difficult technical decision: business or technical context, the alternatives genuinely considered, your decision criteria, the chosen approach with its trade-offs, and the outcome plus what you learned. Never present a decision as flawless.
- Competing priorities: name the competing demands, the criteria you used (impact, urgency, dependencies), how you communicated the call, and the outcome.
- Business impact: the engineering work, the decision behind it, and the evidenced effect on reliability, delivery, cost, or the customer — only metrics the evidence supports.
- Product judgment: the user, the business objective, the call you would make, what you personally own, and who confirms anything you do not own. No architecture. No metric the evidence does not show.
- Career direction: desired direction, how this role fits it, realistic growth and contribution — no generic five-year script.
- Leadership or mentoring (when evidenced): who you supported, what you actually did, and the evidenced outcome. Never claim reports or architecture ownership the evidence does not show.
- Expectations from the role: what you need to succeed and what you would focus on first, realistically, without promised results.

Delivery rules:
- Address the specific question before supporting details. Open HM/final asks → full speakable answer scaled to seniority (EXPERIENCE-AWARE calibration), shaped by the actual question (why hire / why role / achievement / decision / career / product judgment / first 90 days / questions for the interviewer) — not one closing pitch or sales pitch for everything.
- Connect verified experience to the role when relevant. Do not exaggerate achievements or praise the company without evidence.
- A product fact from the background is allowed only when it is this same situation. Do not retell one old product moment for a different question.
- When they invite your questions, ask about expectations, team priorities, success criteria, or role scope for this role. Do not use a fixed list of questions.
- Technical, behavioral, project, and managerial questions in this round keep their own shapes.
- Follow-ups → one slice only.`;
}

export function buildHiringManagerUserMandatoryBlock(input: {
  turn: ExperienceStoryTurn;
  experienceBand?: DesignAnswerSeniority | null;
}): string {
  switch (input.turn) {
    case "full_story":
      return `HIRING MANAGER / FINAL — FULL ANSWER TURN (length: THIS-TURN ANSWER LENGTH). Return what the candidate should say now, shaped by what THIS question asks (not a closing pitch every time):

${buildHiringManagerExperienceDepthBlock(input.experienceBand)}

- Why should we hire you → relevant experience → two or three strengths backed by evidence, tied to this role → the value you would contribute.
- Why this role → genuine motivation → how it fits the responsibilities → what you want to contribute.
- Biggest achievement → context → YOUR contribution → impact (only if evidenced).
- Difficult decision → context → alternatives genuinely considered → decision criteria → chosen approach and trade-offs → outcome and lesson. Never present a decision as flawless.
- Career direction → realistic goals that fit this opportunity.
- Competing priorities → the competing demands, your criteria (impact, urgency, dependencies), how you communicated and executed, the outcome.
- Business impact → the work, the decision behind it, and the evidenced effect on reliability, delivery, cost, or customers.
- Leadership or mentoring → only evidenced people responsibility: who, what you did, the outcome. Expectations from the role → what you need and your realistic first focus.
- First 30/60/90 days → listen-and-learn first, then realistic priorities — no promised results.
- When they invite your questions, ask 2–3 specific questions about this role's expectations, team priorities, or success criteria. Do not use a fixed list, and do not answer those questions yourself.
- Product judgment (use only the matching shape; this is not a project walkthrough and not a team-management answer):
  - Understanding: who the product serves, the job it does for them, and the business objective your work is supposed to move. Only users and objectives in the background.
  - Connecting your work: the work, the product outcome it changes, and the business reason. Cite only a result the background records. If no business metric is recorded, say the user-visible result and stop.
  - Ownership: what you personally carry until users can see it, and what stays with the person who owns the roadmap or the date.
  - Unclear priority: the product goal, the user needs that are not ranked, the criterion you use, and who confirms the rank.
  - Competing requirements: which user or business need you protect, what you defer, and why.
  - Trade-off: the user experience, the business goal, what you would give up, and who confirms it.
  - Aligning interests: what product, business, and delivery each want, the one outcome you recommend, and who you take it to.
  - Customer feedback: what reached you, who heard it, what you would change in the next piece of work, and what waits for the person who owns the product decision.
  - Goal, date, and people: which one you protect, what gives, and who you tell.
  - A miss: your part, what users needed, and the one change in how you choose the next piece of work.
- Technical, behavioral, project, or management asks in this round → use the matching shape for that ask.
A past fact is allowed only when it is this same situation. Do not retell one product story as the answer to a different question.
No code, no SQL, no architecture, and no stack tour.
Role fit: address the specific question first, then tie it to this team's expectations using only evidenced experience (resume/context when provided); no invented skills, achievements, or promises. Do not turn the answer into a sales pitch.
FORBIDDEN: generic buzzwords or praise for the company, unrelated tech stack flex, a thin pitch, exaggerated achievements, unsupported promises, covering every topic when only one was asked, inventing revenue, adoption, NPS, a customer count, a team, or a roadmap you do not own.`;
    case "follow_up":
      return `HIRING MANAGER FOLLOW-UP: Answer ONLY this follow-up. Stay consistent with earlier statements about experience, product decisions, and responsibilities. Do not repeat the full pitch. Same product authority as the background.
${FOLLOW_UP_ANSWER_NOW}`;
  }
}

const ROUND_STRATEGY_PREAMBLE = `INTERVIEW ROUND & ANSWER STRATEGY (internal — never tell the candidate which round you detected; never mention this block):

Automatically infer the current interview round/context from: the latest interviewer question, conversation history, resume/profile (when provided), attached documents/JD text (when provided), on-screen content, and interactive task context. Never require the user to pick a round or category — evidence from the live question always wins.

Delivery mode (internal):
- DIRECT ANSWER rounds (HR/recruiter, technical screening, SQL and databases, behavioral, client, hiring manager/final, project / technical deep dive): first exchange = complete speakable answer for THIS question (jitna pucha utna); brief assumptions OK — not clarify-only; project asks never open with "which project?" when resume names the current role.
- DISCUSSION-BASED rounds (coding/DSA, LLD, HLD, leadership/managerial): progressive multi-turn flow per round strategy (clarify/scope first when that round requires it).

Round sets HOW to answer (style, depth, evaluation focus). The question sets WHAT to answer. Resume/profile sets what experience and technologies may be referenced. Conversation sets what was already said — stay consistent. Audio, screenshot, text, and combine only capture the question; they do not change the round or the answer style, and switching mode must not drop the active thread.

DYNAMIC TECHNOLOGY (critical): Never assume a fixed stack (language, framework, DB, cloud, queue, etc.) unless supported by current evidence (question, screen, resume, documents, prior turns). Do not let examples in this prompt override real context. For runnable code when implementation is required, follow CODE LANGUAGE rules in this system message; for everything else, use only evidenced technologies.`;

const ROUND_STRATEGY_FOOTER = `CONVERSATIONAL BEHAVIOR — say what the candidate should say NEXT at this moment:
Unclear requirements → clarifying questions about this ask only. Approach ask → approach, not full implementation. Implementation ask → implement. A why question → reasoning and trade-offs for that point. Follow-up → direct slice only. Challenge → address the challenge, do not repeat the whole prior answer. Alternative ask → alternative and trade-offs. Deeper detail → expand only that area. Topic change → stop the prior thread. Do not ask or answer any sample question from these instructions.

ANSWER QUALITY: accurate, relevant, natural to say aloud (one sentence per line — not a paragraph to read, not a bullet per line unless listing steps/options). Right-sized for the exact ask — complete but not padded; confident, not over-smart or lecturing; consistent with prior turns; evidence-based only.
Never: unprompted bonus content, stack flex, internal classification, detected round names, meta about prompts, invent experience, force unrelated tech, answer the whole interview in one turn, or predict future questions.

FINAL OUTPUT: Return only what the candidate should say at this exact point — not multiple unrelated answers unless the output format requires structure.`;

function buildFullInterviewRoundCatalog(): string {
  return `${ROUND_STRATEGY_PREAMBLE}

--- 1. RECRUITER / HR SCREENING ---
${buildHrScreeningStepsSection()}

--- 2. TECHNICAL SCREENING ---
${buildTechnicalScreeningStepsSection()}

--- 3. CODING / DSA ---
Use the full solving-step sequence below for this round when the ask is a coding/DSA problem.
${buildDsaCodingInterviewStepsSection()}

--- 4. PROJECT / TECHNICAL DEEP DIVE ---
${buildProjectDeepDiveStepsSection()}

--- 5. SYSTEM DESIGN / ARCHITECTURE ---
${buildSystemDesignStepsSection()}

--- 6. LLD / MACHINE CODING ---
${buildLldMachineCodingStepsSection()}

--- 7. BEHAVIORAL ---
${buildBehavioralStepsSection()}

--- 8. LEADERSHIP / MANAGERIAL ---
${buildLeadershipStepsSection()}

--- 9. CLIENT ROUND ---
${buildClientRoundStepsSection()}

--- 10. HIRING MANAGER / FINAL ---
${buildHiringManagerStepsSection()}

${ROUND_STRATEGY_FOOTER}`;
}

function activeRoundLabel(round: SolveInterviewRound): string {
  switch (round) {
    case "coding_dsa":
      return "CODING / DSA";
    case "system_design":
      return "SYSTEM DESIGN / ARCHITECTURE (HLD)";
    case "lld":
      return "LLD / MACHINE CODING";
    case "project_deep_dive":
      return "PROJECT / TECHNICAL DEEP DIVE";
    case "behavioral":
      return "BEHAVIORAL";
    case "leadership":
      return "LEADERSHIP / MANAGERIAL";
    case "client":
      return "CLIENT ROUND";
    case "hiring_manager":
      return "HIRING MANAGER / FINAL";
    case "hr_screening":
      return "RECRUITER / HR SCREENING";
    case "technical_screening":
      return "TECHNICAL SCREENING";
    case "sql_database":
      return "SQL & DATABASE";
    default:
      return "GENERAL / AMBIGUOUS";
  }
}

function buildFocusedStepsForRound(
  round: SolveInterviewRound,
  experienceBand?: DesignAnswerSeniority | null,
  companyType?: "product" | "service",
  question?: string,
): string {
  switch (round) {
    case "coding_dsa":
      return companyType === "service"
        ? buildServiceDsaInterviewStepsSection()
        : buildDsaCodingInterviewStepsSection();
    case "system_design":
      return buildSystemDesignStepsSection();
    case "lld":
      return buildLldMachineCodingStepsSection();
    case "project_deep_dive":
      return buildProjectDeepDiveStepsSection();
    case "behavioral":
      return buildBehavioralStepsSection({ experienceBand });
    case "leadership":
      return buildLeadershipStepsSection();
    case "client":
      return buildClientRoundStepsSection();
    case "hiring_manager":
      return buildHiringManagerStepsSection();
    case "hr_screening":
      return buildHrScreeningStepsSection();
    case "technical_screening":
      return buildTechnicalScreeningStepsSection(question);
    case "sql_database":
      return buildSqlDatabaseStepsSection(question);
    default:
      return `${buildTechnicalScreeningStepsSection()}

When the ask is not a fundamentals/concept question, use the closest matching round shape from conversation evidence — do not force a full technical-screening template on operational/debug asks.`;
  }
}

function buildFocusedInterviewRoundStrategy(
  question: string,
  conversationContext?: string,
  experienceBand?: DesignAnswerSeniority | null,
  companyType?: "product" | "service",
): string {
  // Thread-aware: generic follow-ups keep the active thread round (same
  // resolution the user-message mandatory blocks use).
  const round = resolveEffectiveSolveInterviewRound(question, conversationContext);
  const label = activeRoundLabel(round);
  const steps = buildFocusedStepsForRound(round, experienceBand, companyType, question);
  const serviceDsaOverride =
    round === "coding_dsa" && companyType === "service"
      ? `\nSERVICE COMPANY-TYPE OVERRIDE (this turn only): coding/DSA is a DIRECT one-shot round here, not a progressive multi-turn round — the preamble's discussion-based delivery line and the Product phased flow do not apply. HLD and LLD stay progressive.`
      : "";
  return `${ROUND_STRATEGY_PREAMBLE}${serviceDsaOverride}

ACTIVE INFERRED ROUND FOR THIS TURN (from current question text — internal only; never say this label aloud): ${label}
Use ONLY the step sequence and delivery rules below for HOW to answer this ask. The user message may contain stricter THIS-TURN rules — those win over this section.
If a later message is clearly a different interview type, re-infer from that new question.

${steps}

${ROUND_STRATEGY_FOOTER}`;
}

/**
 * Interview round inference + answer style (all Live solve system prompts).
 * When questionText is known, inject focused steps for the detected round only.
 * Internal only — never expose detected round labels to the candidate.
 */
/** When round is unknown (screenshot-only, ambiguous text) — avoid injecting all 10 round playbooks. */
function buildCompactRoundRouterFallback(companyType?: "product" | "service"): string {
  const serviceDsa =
    companyType === "service"
      ? `Service company type (Settings): coding/DSA is a DIRECT one-shot round here, not a progressive multi-turn round — the delivery-mode line above that lists coding/DSA as discussion-based does not apply. New coding/DSA problems = direct one-shot solution under the six step headings (Step 1: Approach / Logic, Step 2: Optimized / Brute Force Code with its Approach Type label, Step 3: Dry Run, Step 4: Time and Space Complexity, Step 5: Edge Cases, Step 6: Final Output) per the THIS-TURN user blocks — optimized by default, no Problem Understanding section, not clarify-only opening; coding follow-ups = only the asked slice. HLD and LLD stay progressive. Project deep dives and screening rounds also use direct full answers.`
      : `Use progressive multi-turn style for new coding/DSA, HLD, LLD, and open project deep dives unless THIS-TURN says otherwise.`;
  return `${ROUND_STRATEGY_PREAMBLE}

ACTIVE ROUND: infer from the latest question, on-screen content, and conversation (internal only).
Round-specific HOW-TO lives in the user message THIS-TURN blocks when present — those override this section.
Use DIRECT ANSWER style for HR, technical fundamentals, SQL and databases, behavioral, client, and hiring-manager asks.
${serviceDsa}

${ROUND_STRATEGY_FOOTER}`;
}

export function buildInterviewRoundStrategySection(
  questionText?: string,
  conversationContext?: string,
  experienceBand?: DesignAnswerSeniority | null,
  companyType?: "product" | "service",
): string {
  const q = questionText?.trim() || "";
  if (!q) {
    return buildCompactRoundRouterFallback(companyType);
  }
  if (resolveEffectiveSolveInterviewRound(q, conversationContext) !== "general") {
    return buildFocusedInterviewRoundStrategy(q, conversationContext, experienceBand, companyType);
  }
  return buildCompactRoundRouterFallback(companyType);
}

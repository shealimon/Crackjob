/**
 * Cross-round prompt assembly + shared DSA flow (no company pack — removed from product).
 * Run: npx tsx src/lib/service-dsa-strategy.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import { buildDsaCodingUserMandatoryBlock } from "./interview-round-strategy";
import { selectSolveSystemPrompt } from "./prompts";
import {
  detectSolveInterviewRound,
  getAnswerMaxTokens,
  type SolveInterviewRound,
} from "./solve-routing";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const TWO_SUM =
  "Given an array of integers and a target, return the indices of two numbers whose sum equals the target.";
const HLD = "Design a URL shortener that must work at global scale for millions of users.";
const LLD = "Design a parking lot with multiple floors and different spot types — LLD.";

const dsaThread = `Q: ${TWO_SUM}\nA: Before I start, is the array zero-indexed, and is exactly one solution guaranteed?`;
const dsaSolvedThread = `Q: ${TWO_SUM}\nA: I would use a hash map of value to index and scan once. Python code follows. Time O(n), space O(n).`;
const hldThread = `Q: ${HLD}\nA: For the URL shortener, are custom aliases and analytics in scope, and what traffic should I plan for?`;
const lldThread = `Q: ${LLD}\nA: We are building a parking lot with several floors. Should we support payments and multiple gates?`;

function user(
  question: string,
  opts: { ctx?: string; source?: "text" | "voice"; codeLanguage?: string; companyType?: "product" | "service" } = {},
) {
  return assembleSolveUserText({
    mode: "auto",
    questionText: question,
    source: opts.source ?? "text",
    conversationContext: opts.ctx,
    codeLanguage: opts.codeLanguage,
    companyType: opts.companyType ?? "product",
  });
}

const PRODUCT_FIRST = /CODING \/ DSA — CANDIDATE-LED OPENING/;
const INTEGRITY = /ANSWER INTEGRITY \(THIS-TURN/;

const firstDefault = user(TWO_SUM, { companyType: "service" });
assert(/SERVICE-BASED DIRECT SOLUTION/.test(firstDefault), "default service: direct DSA opening");

const first = user(TWO_SUM, { companyType: "product" });
assert(PRODUCT_FIRST.test(first), "product DSA first turn uses candidate-led opening");
assert(first.includes(buildDsaCodingUserMandatoryBlock({ turn: "first_clarify" })), "first block verbatim");
assert(/Then STOP\. No approach/i.test(first), "ambiguous opening stops before the solution");

const next = user("yes go ahead", { ctx: dsaThread });
assert(/CANDIDATE CONTINUES/.test(next), "continue block");
assert(next.includes(buildDsaCodingUserMandatoryBlock({ turn: "continue" })), "continue block verbatim");

const fu = user("What is the time complexity?", { ctx: dsaSolvedThread });
assert(/CODING \/ DSA FOLLOW-UP/.test(fu), "follow-up block");

const javaSys = selectSolveSystemPrompt({
  questionText: "Solve two sum in Java.",
  codeLanguage: "Java",
});
assert(
  /use Java from Settings/.test(javaSys) && /tagged `java`/.test(javaSys),
  "code language in system prompt",
);

const prevMax = process.env.OPENAI_MAX_TOKENS;
const prevVoice = process.env.OPENAI_VOICE_MAX_TOKENS;
process.env.OPENAI_MAX_TOKENS = "2400";
process.env.OPENAI_VOICE_MAX_TOKENS = "700";
const voiceInput = { source: "voice" as const, questionText: TWO_SUM };
const voiceCap = getAnswerMaxTokens(voiceInput, TWO_SUM);
assert(voiceCap >= 2400, `DSA voice opening keeps full budget (got ${voiceCap})`);
if (prevMax === undefined) delete process.env.OPENAI_MAX_TOKENS;
else process.env.OPENAI_MAX_TOKENS = prevMax;
if (prevVoice === undefined) delete process.env.OPENAI_VOICE_MAX_TOKENS;
else process.env.OPENAI_VOICE_MAX_TOKENS = prevVoice;

const phased: Array<[string, string, string | undefined]> = [
  ["hld first", HLD, undefined],
  ["hld follow-up", "How would you shard the database?", hldThread],
  ["lld first", LLD, undefined],
  ["lld follow-up", "What classes would you create?", lldThread],
];
for (const [label, q, ctx] of phased) {
  assert(!INTEGRITY.test(user(q, { ctx })), `${label}: integrity not added to phased design rounds`);
}
assert(/STEP 1 ONLY/.test(user(HLD)) && /STAGE 1 ONLY/.test(user(LLD)), "HLD/LLD first-turn blocks intact");

type Case = { id: string; round: SolveInterviewRound; q: string; block: RegExp; integrity: boolean };
const CASES: Case[] = [
  { id: "hr", round: "hr_screening", q: "Tell me about yourself.", block: /HR \/ RECRUITER SCREENING — FULL ANSWER TURN/, integrity: true },
  { id: "tech", round: "technical_screening", q: "Explain the CAP theorem and when it matters in production.", block: /TECHNICAL SCREENING — COMPLETE ONE-SHOT/, integrity: true },
  { id: "dsa", round: "coding_dsa", q: TWO_SUM, block: PRODUCT_FIRST, integrity: false },
  { id: "project", round: "project_deep_dive", q: "Walk me through the architecture of the system you built in your last role.", block: /OPEN WALKTHROUGH/, integrity: true },
  { id: "lld", round: "lld", q: LLD, block: /STAGE 1 ONLY/, integrity: false },
  { id: "hld", round: "system_design", q: HLD, block: /STEP 1 ONLY/, integrity: false },
  { id: "behavioral", round: "behavioral", q: "Tell me about a time you made a mistake in production.", block: /BEHAVIORAL — COMPLETE ONE-SHOT STORY/, integrity: true },
  { id: "leadership", round: "leadership", q: "Describe how you mentored junior engineers under tight delivery pressure.", block: /LEADERSHIP \/ MANAGERIAL — COMPLETE ONE-SHOT/, integrity: true },
  { id: "client", round: "client", q: "The client wants the dashboard tomorrow but 12% of rows have missing region — what do you do?", block: /CLIENT ROUND — COMPLETE DIRECT ANSWER/, integrity: true },
  { id: "hm", round: "hiring_manager", q: "Why should we hire you for this senior backend role?", block: /HIRING MANAGER \/ FINAL — FULL ANSWER TURN/, integrity: true },
];
for (const c of CASES) {
  assert(detectSolveInterviewRound(c.q) === c.round, `${c.id}: round detection`);
  const t = user(c.q);
  assert(c.block.test(t), `${c.id}: round block present`);
  assert(INTEGRITY.test(t) === c.integrity, `${c.id}: integrity block presence = ${c.integrity}`);
}

const ambiguous = "Can you take me through how you would approach that?";
const ambUser = user(ambiguous);
const ambSys = selectSolveSystemPrompt({ questionText: ambiguous });
assert(
  /Live interview copilot/.test(ambSys) && /THIS-TURN rules in the user message/.test(ambSys),
  "ambiguous: compact system",
);
assert(INTEGRITY.test(ambUser), "ambiguous: integrity in user");

assert(/Write how you would actually talk/.test(selectSolveSystemPrompt({ questionText: "Tell me about yourself." })), "speakable output format preserved");

console.log("service-dsa-strategy.verify: all checks passed");

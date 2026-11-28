/**
 * Interview rounds — detection + mandatory user-message blocks.
 * Run: npx tsx src/lib/interview-rounds-all.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import { detectSolveInterviewRound, type SolveInterviewRound } from "./solve-routing";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

type RoundCase = {
  id: string;
  round: SolveInterviewRound;
  question: string;
  /** Must appear in assembled user text (no conversation context). */
  mandatory: RegExp;
  /** Settings company type for this case (unset resolves to Service on coding/DSA). */
  companyType?: "product" | "service";
};

const ROUND_CASES: RoundCase[] = [
  {
    id: "hr-intro",
    round: "hr_screening",
    question: "Tell me about yourself.",
    mandatory: /HR \/ RECRUITER SCREENING — FULL ANSWER TURN/i,
  },
  {
    id: "tech-cap",
    round: "technical_screening",
    question: "Explain the CAP theorem and when it matters in production.",
    mandatory: /TECHNICAL SCREENING — COMPLETE ONE-SHOT ANSWER/i,
  },
  {
    id: "sql-acid",
    round: "sql_database",
    question: "What are ACID properties in a database transaction?",
    mandatory: /SQL & DATABASE — COMPLETE ANSWER/i,
  },
  {
    id: "dsa-two-sum",
    round: "coding_dsa",
    question:
      "Given an array of integers and a target, return indices of two numbers that add up to the target.",
    mandatory: /CODING \/ DSA — CANDIDATE-LED OPENING/i,
    companyType: "product",
  },
  {
    id: "project-walkthrough",
    round: "project_deep_dive",
    question: "Walk me through the architecture of the system you built in your last role.",
    mandatory: /PROJECT \/ TECHNICAL DEEP DIVE — OPEN WALKTHROUGH/i,
  },
  {
    id: "lld-parking",
    round: "lld",
    question: "Design a parking lot with multiple floors and different spot types.",
    mandatory: /LLD \/ MACHINE CODING — STAGE 1 ONLY/i,
  },
  {
    id: "hld-url",
    round: "system_design",
    question: "Design a URL shortener at global scale.",
    mandatory: /SYSTEM DESIGN \(HLD\) — STEP 1 ONLY/i,
  },
  {
    id: "behavioral-mistake",
    round: "behavioral",
    question: "Tell me about a time you made a mistake in production.",
    mandatory: /BEHAVIORAL — COMPLETE ONE-SHOT STORY/i,
  },
  {
    id: "leadership-mentor",
    round: "leadership",
    question: "Describe how you mentored junior engineers under tight delivery pressure.",
    mandatory: /LEADERSHIP \/ MANAGERIAL — COMPLETE ONE-SHOT ANSWER/i,
  },
  {
    id: "client-deadline",
    round: "client",
    question:
      "The client wants the analytics dashboard tomorrow but 12% of rows have missing region — what do you do?",
    mandatory: /CLIENT ROUND — (CLARIFY FIRST|FULL RESPONSE TURN|COMPLETE DIRECT ANSWER)/i,
  },
  {
    id: "hm-hire",
    round: "hiring_manager",
    question: "Why should we hire you for this senior backend role?",
    mandatory: /HIRING MANAGER \/ FINAL — FULL ANSWER TURN/i,
  },
];

for (const c of ROUND_CASES) {
  const detected = detectSolveInterviewRound(c.question);
  assert(detected === c.round, `${c.id}: expected round ${c.round}, got ${detected}`);
  const userText = assembleSolveUserText({
    mode: "auto",
    questionText: c.question,
    source: "text",
    companyType: c.companyType,
  });
  assert(c.mandatory.test(userText), `${c.id}: mandatory block missing in user message`);
  assert(/Question:/i.test(userText), `${c.id}: question block present`);
}

// Same coding problem under the Service company type (and the unset default): one-shot block.
for (const companyType of ["service", undefined] as const) {
  const serviceDsa = assembleSolveUserText({
    mode: "auto",
    questionText: ROUND_CASES.find((c) => c.id === "dsa-two-sum")!.question,
    source: "text",
    companyType,
  });
  assert(
    /CODING \/ DSA — SERVICE-BASED DIRECT SOLUTION/.test(serviceDsa) &&
      !/CANDIDATE-LED OPENING/.test(serviceDsa),
    `dsa-two-sum (${companyType ?? "unset"}): service one-shot block`,
  );
}

// Coverage checklist snippets (regression — technical + HR depth)
const techUser = assembleSolveUserText({
  mode: "auto",
  questionText: "What is the difference between TCP and UDP?",
  source: "text",
});
assert(/precise behaviour/i.test(techUser) && /core difference/i.test(techUser), "technical: correctness bar in mandatory block");

const hrUser = assembleSolveUserText({
  mode: "auto",
  questionText: "Tell me about yourself",
  source: "text",
});
assert(/60–120 words|HR screening/i.test(hrUser), "HR: unified output cap");

console.log(`interview-rounds-all.verify: all ${ROUND_CASES.length} rounds passed`);

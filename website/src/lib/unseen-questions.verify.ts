/**
 * Generic routing for questions that are NOT in any whitelist: personal /
 * soft-skill asks must reach the HR or behavioral round WITH the resume, and
 * concept asks must stay technical. No model calls.
 * Run: npx tsx src/lib/unseen-questions.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import { classifyAnswerLength } from "./answer-length";
import { detectSolveInterviewRound, shouldGroundAnswerInResume } from "./solve-routing";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

// [question, expected round, resume grounding expected]
const CASES: Array<[string, string, boolean]> = [
  // HR / personal — wording not in any pattern list
  ["What motivates you?", "hr_screening", true],
  ["Do you prefer remote or office work?", "hr_screening", true],
  ["What is your work style?", "hr_screening", true],
  ["What do you do in your free time?", "hr_screening", true],
  ["How would your colleagues describe you?", "hr_screening", true],
  ["What are you most proud of?", "hr_screening", true],
  ["Describe your ideal manager.", "hr_screening", true],
  ["Are you willing to work night shifts?", "hr_screening", true],
  ["Can you work in a different time zone?", "hr_screening", true],
  ["Would you be open to a contract role?", "hr_screening", true],
  ["What is your greatest weakness?", "hr_screening", true],
  ["What would your previous manager say about you?", "hr_screening", true],
  ["Tell me something that is not on your resume.", "hr_screening", true],
  ["What salary range are you looking at?", "hr_screening", true],
  // No resume to ground: company knowledge / questions for the interviewer
  ["What do you know about our company?", "hr_screening", false],
  ["Do you have any questions for us?", "hiring_manager", false],
  // Behavioral soft skills ("how do you…") must not become technical definitions
  ["How do you handle criticism?", "behavioral", true],
  ["How do you handle stress?", "behavioral", true],
  ["How do you deal with conflict at work?", "behavioral", true],
  ["How do you manage your time?", "behavioral", true],
  ["How do you balance speed and quality?", "behavioral", true],
  ["Have you ever disagreed with your manager?", "behavioral", true],
  ["What did you learn from your last project?", "behavioral", true],
  ["How have you contributed to your team's success?", "behavioral", true],
  // Hiring manager
  ["What makes you different from other candidates?", "hiring_manager", true],
  ["What would you improve about our product?", "hiring_manager", true],
  ["Where do you see this role taking you?", "hiring_manager", true],
  // Technical concept asks without the usual openers — stay technical, no resume
  ["Tell me about Docker.", "technical_screening", false],
  ["What happens when you type a URL in the browser?", "technical_screening", false],
  ["Is Python compiled or interpreted?", "technical_screening", false],
  ["Which is better, REST or GraphQL?", "technical_screening", false],
  ["Can you explain how HashMap works internally in Java?", "technical_screening", false],
  ["How do you ensure thread safety in Go?", "technical_screening", false],
  // Client
  ["The client says the app is slow, what will you do?", "client", false],
  ["Can you deliver this feature by Friday?", "client", false],
  ["How will you keep the client updated on progress?", "client", false],
];

for (const [q, round, ground] of CASES) {
  const detected = detectSolveInterviewRound(q);
  assert(detected === round, `round: "${q}" -> ${detected}, want ${round}`);
  assert(shouldGroundAnswerInResume(q) === ground, `resume grounding: "${q}" want ${ground}`);
  const len = classifyAnswerLength({ round: detected, question: q });
  assert(len.maxSeconds >= 20 && len.maxSeconds <= 150, `length sane: "${q}" -> ${len.category}`);
}

// Unseen personal question: the CV must be in the assembled prompt.
const user = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: "What motivates you at work?",
  extraContext: "Senior Backend Engineer. Built a payment reconciliation dashboard in Node.js and PostgreSQL.",
});
assert(/FULL RESUME TEXT/i.test(user), "unseen personal question: resume attached");
assert(/payment reconciliation dashboard/i.test(user), "unseen personal question: real CV facts reach the model");

// Unseen technical question: no resume attached (saves tokens, no fake experience).
const tech = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: "Is Python compiled or interpreted?",
  extraContext: "Senior Backend Engineer. Built a payment reconciliation dashboard.",
});
assert(!/FULL RESUME TEXT/i.test(tech), "technical concept question: resume not attached");

console.log(`unseen-questions.verify: all ${CASES.length} cases passed`);

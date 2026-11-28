/**
 * HR master prompt wiring — intent-based mandatory blocks (no per-question code paths).
 * Run: npx tsx src/lib/hr-screening-master.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import { classifyAnswerLength } from "./answer-length";
import { detectSolveInterviewRound, shouldGroundAnswerInResume } from "./solve-routing";

function assert(c: unknown, msg: string): asserts c {
  if (!c) throw new Error(msg);
}

const HR_QUESTIONS = [
  "Tell me about yourself.",
  "What is your notice period?",
  "Why are you looking for a change?",
  "What are your strengths and weaknesses?",
];

for (const q of HR_QUESTIONS) {
  assert(detectSolveInterviewRound(q) === "hr_screening", `detect HR: ${q}`);
  const user = assembleSolveUserText({ mode: "auto", questionText: q, source: "text" });
  assert(/HR \/ RECRUITER SCREENING — FULL ANSWER TURN/i.test(user), `mandatory block: ${q}`);
  assert(/infer intent from the question/i.test(user), `intent rule: ${q}`);
  assert(/THIS-TURN ANSWER LENGTH/i.test(user) && /seconds spoken/i.test(user), `dynamic length: ${q}`);
  assert(/ANSWER SCOPE/i.test(user), `global scope: ${q}`);
}

const followUp = assembleSolveUserText({
  mode: "auto",
  questionText: "And expected CTC?",
  source: "text",
  conversationContext: "Q: Tell me about yourself\nA: I have twelve years in backend…",
});
assert(/HR SCREENING FOLLOW-UP/i.test(followUp), "follow-up block");
assert(/answer ONLY the new question/i.test(followUp), "follow-up slice");

// Frequently asked HR questions: round + resume grounding + length category.
// Every personal round question carries the CV; only "questions for us" / company
// knowledge asks skip it (nothing about the candidate to ground).
const FAQ25: Array<[string, string, boolean, string]> = [
  ["Tell me about yourself.", "hr_screening", true, "hr-introduction"],
  ["Can you walk me through your resume?", "hr_screening", true, "hr-experience-career"],
  ["Tell me about your current role and responsibilities.", "hr_screening", true, "hr-current-role"],
  ["What are your key strengths?", "hr_screening", true, "hr-strengths-weaknesses"],
  ["What makes you a good fit for this role?", "hiring_manager", true, "hm-strengths-fit"],
  ["Why are you looking for a job change?", "hr_screening", true, "hr-motivation"],
  ["Why do you want to join our company?", "hr_screening", true, "hr-motivation"],
  ["Why are you interested in this role?", "hr_screening", true, "hr-motivation"],
  ["What are you looking for in your next opportunity?", "hr_screening", true, "hr-career-goals"],
  ["Why should we hire you?", "hiring_manager", true, "hm-fit"],
  ["What is your biggest professional achievement?", "hr_screening", true, "hr-achievement"],
  ["What kind of projects have you worked on?", "hr_screening", true, "hr-experience-career"],
  ["What are your short-term and long-term career goals?", "hr_screening", true, "hr-career-goals"],
  ["Where do you see yourself in five years?", "hiring_manager", true, "hm-goals-motivation"],
  ["What is your notice period?", "hr_screening", true, "hr-notice-availability"],
  ["What is your current CTC?", "hr_screening", true, "hr-compensation"],
  ["What is your expected CTC?", "hr_screening", true, "hr-compensation"],
  ["Do you have any competing offers?", "hr_screening", true, "hr-competing-offers"],
  ["How soon can you join?", "hr_screening", true, "hr-notice-availability"],
  ["Are you open to relocation or working from the office?", "hr_screening", true, "hr-direct"],
  ["What type of work environment do you prefer?", "hr_screening", true, "hr-preference"],
  ["Are you comfortable working with cross-functional teams?", "hr_screening", true, "hr-direct"],
  ["What are your expectations from your manager?", "hr_screening", true, "hr-manager-expectations"],
  ["Do you have any questions for us?", "hiring_manager", false, "hm-questions-for-interviewer"],
  ["Is there anything else you would like us to know about you?", "hr_screening", true, "hr-closing-summary"],
];
for (const [q, round, ground, category] of FAQ25) {
  const detected = detectSolveInterviewRound(q);
  assert(detected === round, `FAQ round: "${q}" -> ${detected}, want ${round}`);
  assert(shouldGroundAnswerInResume(q) === ground, `FAQ resume grounding: "${q}" want ${ground}`);
  const len = classifyAnswerLength({ round: detected, question: q });
  assert(len.category === category, `FAQ length: "${q}" -> ${len.category}, want ${category}`);
}

console.log("hr-screening-master.verify: all checks passed");

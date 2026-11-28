/**
 * Five direct rounds (HR, technical screening, behavioral, client, hiring
 * manager) — per-category spoken-length targets + assembled structure blocks.
 * No model calls. Run: npx tsx src/lib/five-rounds-quality.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import { classifyAnswerLength } from "./answer-length";
import type { SolveInterviewRound } from "./solve-routing";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

function t(round: SolveInterviewRound, q: string, ctx?: string) {
  return classifyAnswerLength({ round, question: q, conversationContext: ctx });
}

function range(round: SolveInterviewRound, q: string, min: number, max: number, cat: string) {
  const r = t(round, q);
  assert(r.category === cat, `${cat}: got ${r.category} for "${q}"`);
  assert(r.minSeconds === min && r.maxSeconds === max, `${cat}: ${r.minSeconds}-${r.maxSeconds} != ${min}-${max}`);
}

// HR / recruiter screening (spec §1)
range("hr_screening", "Tell me about yourself", 60, 90, "hr-introduction");
range("hr_screening", "What do you do in your current role?", 45, 75, "hr-current-role");
range("hr_screening", "Why are you looking for a change?", 30, 60, "hr-motivation");
range("hr_screening", "Why do you want this role?", 30, 60, "hr-motivation");
range("hr_screening", "What are your strengths and weaknesses?", 45, 75, "hr-strengths-weaknesses");
range("hr_screening", "What are your career goals?", 30, 60, "hr-career-goals");
range("hr_screening", "What is your notice period?", 15, 30, "hr-notice-availability");
range("hr_screening", "What salary do you expect?", 20, 45, "hr-compensation");
range("hr_screening", "Walk me through your previous experience", 45, 90, "hr-experience-career");
range("hr_screening", "What kind of projects have you worked on?", 45, 90, "hr-experience-career");
range("hr_screening", "Can you explain the employment gap in your resume?", 30, 60, "hr-gap-transition");

// Technical screening (spec §2) — across languages/domains, not Python-only
range("technical_screening", "What is a goroutine in Go?", 20, 40, "technical-definition");
range("technical_screening", "What is the difference between TCP and UDP?", 40, 60, "technical-comparison-pair");
range("technical_screening", "Explain how the Java garbage collector works", 45, 75, "technical-mechanism");
range("technical_screening", "Why is Redis used for caching?", 30, 60, "technical-why-used");
range("technical_screening", "How would you troubleshoot an intermittent production API failure?", 60, 120, "technical-troubleshooting");
range("technical_screening", "How would you optimize a slow SQL query in PostgreSQL?", 60, 120, "technical-performance");
assert(t("technical_screening", "How do you handle concurrency and race conditions in a distributed C++ service with scalability trade-offs?").mode === "DETAILED", "tech complex internals DETAILED");
assert(t("technical_screening", "How does a distributed consensus protocol handle network partitions, replication failures, consistency trade-offs, and recovery when multiple nodes fail at scale").maxSeconds === 150, "tech hardest internals up to 150s");
assert(t("technical_screening", "Explain closures in short").maxSeconds <= 45, "explicit brevity caps any round");
assert(t("technical_screening", "Explain the event loop in detail").mode === "DETAILED", "explicit detail expands");

// Behavioral (spec §3)
range("behavioral", "Tell me about a time you worked with a team to deliver under a deadline", 50, 75, "behavioral-teamwork");
range("behavioral", "Tell me about a time you resolved a conflict with a teammate", 50, 75, "behavioral-complex");
range("behavioral", "Tell me about a time you made a mistake at work", 50, 75, "behavioral-complex");
range("behavioral", "How do you handle pressure?", 20, 35, "behavioral-pressure");
range("behavioral", "Tell me about a time you received difficult feedback", 50, 75, "behavioral-feedback");
range("behavioral", "What is your biggest weakness?", 20, 35, "behavioral-weakness");
range("behavioral", "Tell me about your biggest achievement", 50, 75, "behavioral-achievement");

// Client round (spec §4)
range("client", "Can you clarify the requirement and scope?", 30, 60, "client-requirement-clarification");
range("client", "Please introduce yourself to the client team", 45, 75, "client-introduction");
range("client", "What solution would you propose for the client reporting problem?", 60, 120, "client-solution");
range("client", "How would you handle changing requirements from the client mid-project?", 60, 120, "client-change");
range("client", "The client disagrees with your technical approach, how do you handle it?", 60, 120, "client-disagreement");
range("client", "What are the delivery expectations and timeline for this release?", 45, 90, "client-delivery");
assert(t("client", "What is your name?").mode === "SHORT", "client direct question stays short");

// Hiring manager / final (spec §5)
range("hiring_manager", "Why should we hire you?", 60, 90, "hm-fit");
range("hiring_manager", "Why do you want this role?", 45, 90, "hm-goals-motivation");
range("hiring_manager", "Tell me about a difficult technical decision you made", 60, 120, "hm-technical-decision");
range("hiring_manager", "How do you handle competing priorities?", 60, 120, "hm-prioritization");
range("hiring_manager", "Describe the business impact of your engineering work", 60, 120, "hm-business-impact");
range("hiring_manager", "How have you mentored junior engineers?", 60, 120, "hm-leadership-mentoring");
range("hiring_manager", "What are your strengths and development areas?", 45, 90, "hm-strengths-fit");
range("hiring_manager", "What are your expectations from this role?", 45, 90, "hm-expectations");

// Seniority must not inflate duration (spec §5/§6); follow-ups shrink to the new slice.
const jr = classifyAnswerLength({ round: "hiring_manager", question: "Why should we hire you?", experienceBand: "early", experienceYears: 2 });
const sr = classifyAnswerLength({ round: "hiring_manager", question: "Why should we hire you?", experienceBand: "senior", experienceYears: 12 });
assert(jr.maxSeconds === sr.maxSeconds && /lower half/.test(jr.seniorityNote) && /Seniority: senior/.test(sr.seniorityNote), "seniority changes depth note, not minutes");
const fu = t("behavioral", "What did you learn from it?", "Q: Tell me about a time you failed\nA: story…");
assert(fu.isFollowUp && fu.maxSeconds <= 90, "follow-up answers only the new slice");

// Assembled user text carries each round's structure + truthfulness guardrails.
const ASSEMBLED: Array<[string, RegExp, string]> = [
  ["Tell me about yourself", /professional identity and current role/i, "HR intro structure"],
  ["Why are you looking for a change?", /never desperate/i, "HR motivation guardrail"],
  ["What is a closure in JavaScript?", /direct definition, primary purpose/i, "technical definition shape"],
  ["How would you optimize a slow Go service?", /targeted fix/i, "technical performance shape"],
  ["Tell me about a time you made a mistake", /one specific event/i, "behavioral mistake structure"],
  ["Tell me about a time you disagreed with a teammate", /other perspective/i, "behavioral conflict structure"],
  ["The client disagrees with your approach, what do you do?", /acknowledge the client concern/i, "client disagreement structure"],
  ["The project will be delayed by two weeks, how do you tell the client?", /corrective action/i, "client delay structure"],
  ["Why should we hire you for this role?", /value you would contribute/i, "HM role-fit structure"],
  ["For the hiring manager round: what is the most difficult decision you have made in your career?", /alternatives genuinely considered/i, "HM decision structure"],
  ["For the hiring manager round: how do you handle competing priorities?", /impact, urgency, dependencies/i, "HM prioritization structure"],
];
for (const [q, needle, label] of ASSEMBLED) {
  const user = assembleSolveUserText({ mode: "auto", questionText: q, source: "text" });
  assert(needle.test(user), `${label}: missing in assembled prompt for "${q}"`);
  assert(/THIS-TURN ANSWER LENGTH/.test(user), `${label}: dynamic length present`);
  assert(/ANSWER INTEGRITY/.test(user), `${label}: no-fabrication guardrail present`);
}

// Missing candidate context: prompts must forbid inventing facts, not fill gaps.
const noResume = assembleSolveUserText({ mode: "auto", questionText: "Tell me about a time you led a project", source: "text" });
assert(/never invent|do not invent|Never invent/i.test(noResume), "missing-context fabrication ban present");

console.log("five-rounds-quality.verify: all checks passed");

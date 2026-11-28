/**
 * Client-round FAQ routing (communication, requirements, delivery, scenarios).
 * Run: npx tsx src/lib/client-faq-routing.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import { detectSolveInterviewRound, looksLikeClientRoundQuestion } from "./solve-routing";

function assert(c: unknown, msg: string): asserts c {
  if (!c) throw new Error(msg);
}

const CLIENT_FAQ: string[] = [
  "How do you handle unclear or incomplete requirements?",
  "What would you do if the client frequently changed requirements?",
  "How do you explain a complex technical issue to a non-technical client?",
  "How do you handle a client who disagrees with your proposed solution?",
  "What would you do if the client's expectations were technically infeasible?",
  "How do you handle tight deadlines?",
  "What would you do if a committed delivery date were at risk?",
  "How do you communicate project delays to a client?",
  "How would you handle an unhappy client?",
  "Tell me about a time you resolved a client escalation.",
  "The client reports a critical production bug just before a release. What would you do?",
  "The client wants a feature delivered in two days, but your estimate is one week. What would you do?",
];

const PROJECT_IN_CLIENT_PREP: Array<[string, string]> = [
  ["Can you walk me through your current project?", "project_deep_dive"],
  ["Can you explain your project architecture?", "project_deep_dive"],
  ["What are your roles and responsibilities in your current project?", "project_deep_dive"],
];

for (const q of CLIENT_FAQ) {
  assert(looksLikeClientRoundQuestion(q), `client FAQ detect: ${q}`);
  assert(detectSolveInterviewRound(q) === "client", `client FAQ round: ${q}`);
  const user = assembleSolveUserText({ mode: "auto", questionText: q, source: "text" });
  assert(/CLIENT ROUND — COMPLETE DIRECT ANSWER/i.test(user), `client block: ${q}`);
  assert(/direct response → reasoning/i.test(user), `client flow shape: ${q}`);
}

for (const [q, round] of PROJECT_IN_CLIENT_PREP) {
  assert(detectSolveInterviewRound(q) === round, `client prep project-shaped: ${q} → ${round}`);
}

console.log("client-faq-routing.verify: all checks passed");

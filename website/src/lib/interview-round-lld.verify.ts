/**
 * LLD progressive interview + thread continuity contract tests.
 * Run: npx tsx src/lib/interview-round-lld.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import {
  buildLldMachineCodingStepsSection,
  buildLldUserMandatoryBlock,
  resolveLldInterviewTurn,
} from "./interview-round-strategy";
import {
  detectSolveInterviewRound,
  getAnswerMaxTokens,
  looksLikeLldFollowUpUtterance,
  resolveEffectiveSolveInterviewRound,
} from "./solve-routing";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const PARKING_LOT = "Design a parking lot with multiple floors and different spot types.";
const PRIOR_LLD_CTX = `Q: ${PARKING_LOT}
A: I'd treat this as a parking facility where vehicles enter, get assigned a spot, and pay on exit. Core flows are entry, spot allocation, ticket or pass issuance, and payment. I'd assume multiple floors and spot types like compact, regular, and handicapped.`;

assert(
  resolveLldInterviewTurn(PARKING_LOT, "") === "first_clarify",
  "new LLD → stage 1 turn",
);
assert(
  /STAGE 1 ONLY/i.test(buildLldUserMandatoryBlock({ turn: "first_clarify" })),
  "first block is requirements/scope",
);
assert(/Domain model/i.test(buildLldMachineCodingStepsSection()), "LLD steps include the domain model");
assert(/Never substitute pseudocode/i.test(buildLldMachineCodingStepsSection()), "implementation is working code");
assert(/product or a service company/i.test(buildLldMachineCodingStepsSection()), "same LLD flow for both company types");

const userNew = assembleSolveUserText({
  mode: "auto",
  questionText: PARKING_LOT,
  source: "text",
});
assert(/STAGE 1 ONLY/i.test(userNew), "assembled user: stage 1 mandatory");
assert(/LLD stage 1/i.test(userNew), "assembled user: LLD output cap");
assert(!/LLD THREAD CONTINUITY/i.test(userNew), "no continuity block on fresh problem");

assert(looksLikeLldFollowUpUtterance("What classes would you create?"), "class follow-up detected");
assert(
  resolveEffectiveSolveInterviewRound("What classes would you create?", PRIOR_LLD_CTX) === "lld",
  "effective round lld from thread",
);
assert(
  resolveLldInterviewTurn("What classes would you create?", PRIOR_LLD_CTX) === "follow_up",
  "class question → follow_up turn",
);

const userClasses = assembleSolveUserText({
  mode: "auto",
  questionText: "What classes would you create?",
  source: "text",
  conversationContext: PRIOR_LLD_CTX,
});
assert(/LLD FOLLOW-UP/i.test(userClasses), "follow-up mandatory block");
assert(/LLD THREAD CONTINUITY/i.test(userClasses), "continuity block with context");
assert(
  /Never reopen requirements from scratch/i.test(userClasses),
  "forbids requirements restart",
);

const userPattern = assembleSolveUserText({
  mode: "auto",
  questionText: "How would you support different pricing strategies?",
  source: "text",
  conversationContext: `${PRIOR_LLD_CTX}\n\nQ: What classes would you create?\nA: I'd use ParkingLot, Floor, Spot, Vehicle, Ticket, PaymentService…`,
});
assert(/LLD FOLLOW-UP/i.test(userPattern), "pricing strategy → LLD follow-up block");
assert(/patterns/i.test(buildLldUserMandatoryBlock({ turn: "follow_up" })), "pattern intent in follow-up rules");

const userConcurrency = assembleSolveUserText({
  mode: "auto",
  questionText: "What if two vehicles try to reserve the same spot simultaneously?",
  source: "text",
  conversationContext: PRIOR_LLD_CTX,
});
assert(/LLD FOLLOW-UP/i.test(userConcurrency), "concurrency follow-up uses LLD block");
assert(/do not substitute pseudocode/i.test(userClasses), "follow-up keeps the implementation rules");
assert(/CODE LANGUAGE/i.test(userClasses), "follow-up uses the session language");
assert(/only that/i.test(buildLldUserMandatoryBlock({ turn: "follow_up" })), "a single method stays a single change");

const userCode = assembleSolveUserText({
  mode: "auto",
  questionText: "Write the code for spot allocation.",
  source: "text",
  conversationContext: PRIOR_LLD_CTX,
  codeLanguage: "Java",
});
assert(/LLD FOLLOW-UP/i.test(userCode), "code ask stays on the LLD thread");
assert(/Java/i.test(userCode), "selected language is Java, not an assumed default");
assert(
  getAnswerMaxTokens(
    {
      source: "text",
      questionText: "Write the code for spot allocation.",
      conversationContext: PRIOR_LLD_CTX,
    },
    "Write the code for spot allocation.",
  ) >= 4096,
  "implementation budget fits a runnable core",
);

const userStale = assembleSolveUserText({
  mode: "auto",
  questionText: PARKING_LOT,
  source: "text",
  conversationContext: "Q: Explain database indexes\nA: B-tree indexes speed lookups…",
});
assert(/STAGE 1 ONLY/i.test(userStale), "new LLD flushes unrelated SQL context for turn");
assert(!/Clarifications done/i.test(userStale), "not continue turn after stale ctx");

assert(detectSolveInterviewRound("What is TCP?") === "technical_screening", "TCP concept → technical screening");

console.log("interview-round-lld.verify: all checks passed");

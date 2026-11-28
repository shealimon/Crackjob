import type { SolveInterviewRound } from "@/lib/solve-routing";

/** One sample question per technical round — used by verify scripts (not user-facing). */
export type TechnicalInterviewFixture = {
  id: string;
  round: Extract<
    SolveInterviewRound,
    "coding_dsa" | "system_design" | "lld"
  >;
  question: string;
  /** Must appear in assembled user text on first turn (no conversation context). */
  firstTurnMandatory: RegExp;
  /** Must not appear on first turn when round uses phased clarify-only opening. */
  firstTurnForbidden?: RegExp;
};

export const TECHNICAL_INTERVIEW_FIXTURES: TechnicalInterviewFixture[] = [
  {
    id: "dsa-two-sum",
    round: "coding_dsa",
    question:
      "Given an array of integers and a target, return the indices of two numbers whose sum equals the target.",
    firstTurnMandatory: /CANDIDATE-LED OPENING/i,
  },
  {
    id: "dsa-duplicate-transactions",
    round: "coding_dsa",
    question:
      "Suppose you're processing transactions for a payment system. You receive a list of transaction IDs, and sometimes the same transaction ID can appear more than once. We need to identify whether there is any duplicate transaction. How would you approach this?",
    firstTurnMandatory: /CANDIDATE-LED OPENING/i,
  },
  {
    id: "hld-url-shortener",
    round: "system_design",
    question: "Design a URL shortener that must work at global scale for millions of users.",
    firstTurnMandatory: /STEP 1 ONLY/i,
  },
  {
    id: "hld-notifications-narrative",
    round: "system_design",
    question:
      "Suppose your team needs to deliver real-time push notifications to about ten million mobile users when events happen. How would you approach the system design?",
    firstTurnMandatory: /STEP 1 ONLY/i,
  },
  {
    id: "lld-parking-lot",
    round: "lld",
    question: "Design a parking lot with multiple floors and different spot types — LLD.",
    firstTurnMandatory: /STAGE 1 ONLY/i,
  },
  {
    id: "lld-elevator-narrative",
    round: "lld",
    question:
      "Imagine you're asked to model an elevator control system for a building with multiple lifts. How would you approach the class design and main operations?",
    firstTurnMandatory: /STAGE 1 ONLY/i,
  },
];

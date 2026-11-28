/**
 * Run: npx tsx src/lib/interview-round-strategy.verify.ts
 */
import {
  buildBehavioralUserMandatoryBlock,
  buildClientRoundUserMandatoryBlock,
  buildDsaCodingUserMandatoryBlock,
  buildHrScreeningUserMandatoryBlock,
  buildHiringManagerUserMandatoryBlock,
  buildInterviewRoundStrategySection,
  buildLeadershipUserMandatoryBlock,
  buildLldMachineCodingStepsSection,
  buildLldUserMandatoryBlock,
  buildProjectDeepDiveUserMandatoryBlock,
  buildSystemDesignStepsSection,
  buildSystemDesignUserMandatoryBlock,
  buildTechnicalScreeningUserMandatoryBlock,
  resolveBehavioralInterviewTurn,
  resolveClientRoundTurn,
  resolveCodingInterviewTurn,
  resolveHrScreeningTurn,
  resolveHiringManagerInterviewTurn,
  resolveLeadershipInterviewTurn,
  resolveLldInterviewTurn,
  resolveProjectDeepDiveTurn,
  resolveSystemDesignInterviewTurn,
  resolveTechnicalScreeningTurn,
} from "./interview-round-strategy";
import { assembleSolveUserText } from "./ai";
import { detectSolveInterviewRound } from "./solve-routing";
import {
  buildLiveAnswerCalibrationSections,
  buildInterviewResponseIntelligenceSection,
} from "./interview-intelligence";
import { buildInteractiveHandsOnPrompt, buildStreamPrompt } from "./prompts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const round = buildInterviewRoundStrategySection();

assert(/INTERVIEW ROUND & ANSWER STRATEGY/i.test(round), "round section title");
assert(
  /ACTIVE INFERRED ROUND FOR THIS TURN/i.test(
    buildInterviewRoundStrategySection(
      "Given an array of integers and a target return two indices whose sum is the target.",
    ),
  ),
  "known DSA question → focused strategy",
);
assert(
  detectSolveInterviewRound("What is the difference between TCP and UDP?") === "technical_screening",
  "TCP vs UDP → technical screening",
);
assert(
  /ACTIVE INFERRED ROUND FOR THIS TURN[\s\S]*TECHNICAL SCREENING/i.test(
    buildInterviewRoundStrategySection("What is the difference between TCP and UDP?"),
  ),
  "technical screening → focused strategy",
);
assert(
  /precise behaviour/i.test(
    buildTechnicalScreeningUserMandatoryBlock({
      turn: "full_response",
      question: "What is the difference between TCP and UDP?",
    }),
  ) &&
    /core difference in behaviour/i.test(
      buildTechnicalScreeningUserMandatoryBlock({
        turn: "full_response",
        question: "What is the difference between TCP and UDP?",
      }),
    ),
  "technical pair comparison uses the pair shape",
);
assert(
  /one clear sentence per named item/i.test(
    buildTechnicalScreeningUserMandatoryBlock({
      turn: "full_response",
      question: "What are the differences between lists, tuples, sets and dictionaries?",
    }),
  ),
  "technical multi-item comparison names each item",
);
assert(
  /each part in order/.test(
    buildTechnicalScreeningUserMandatoryBlock({
      turn: "full_response",
      question: "What are solid principles explain with practical examples.",
    }),
  ) &&
    /each part in order/.test(
      buildTechnicalScreeningUserMandatoryBlock({
        turn: "full_response",
        question: "What are the four pillars of OOP?",
      }),
    ),
  "principles and pillars share one multi-part rule",
);
assert(
  resolveHrScreeningTurn("Tell me about yourself", "") === "full_response" &&
    /infer intent from the question/i.test(
      buildHrScreeningUserMandatoryBlock({ turn: "full_response" }),
    ),
  "HR full response — intent-based, no single-question fork",
);
assert(
  /TECHNICAL SCREENING — COMPLETE ONE-SHOT/i.test(
    assembleSolveUserText({
      mode: "auto",
      questionText: "Explain how Redis caching works.",
      source: "text",
    }),
  ),
  "assembled user text includes technical screening mandatory block",
);
assert(/Never require the user to pick a round/i.test(round), "no manual round");
assert(/ACTIVE ROUND: infer from the latest question/i.test(round), "compact router without question");
assert(!/--- 1\. RECRUITER/i.test(round), "no full 10-round catalog without question");

const hrRound = buildInterviewRoundStrategySection("Tell me about yourself");
assert(/RECRUITER \/ HR SCREENING/i.test(hrRound), "HR round focused");

const dsaRound = buildInterviewRoundStrategySection(
  "Given an array of integers and a target return two indices whose sum is the target.",
);
assert(/CODING \/ DSA/i.test(dsaRound), "DSA round focused");
assert(/Understand the problem/i.test(dsaRound), "8-stage DSA flow");
assert(/FIRST turn on a new coding problem/i.test(dsaRound), "candidate-led first turn");
assert(/candidate leads/i.test(dsaRound), "candidate drives DSA stages");
assert(
  resolveCodingInterviewTurn("Given an array and a target", "") === "first_clarify",
  "new problem → clarify",
);
assert(
  resolveCodingInterviewTurn("what about edge cases?", "Q: two sum\nA: I'd clarify…") === "continue",
  "edge-case ask after clarify continues the solution",
);
assert(
  resolveCodingInterviewTurn(
    "what about edge cases?",
    "Q: two sum\nA: I would use a hash map. Time O(n).\n```python\npass\n```",
  ) === "follow_up",
  "edge-case ask after a solution is only that slice",
);
assert(
  /Then STOP\. No approach/i.test(buildDsaCodingUserMandatoryBlock({ turn: "first_clarify" })),
  "ambiguous opening stops before the solution",
);
assert(
  /ONE next stage only/i.test(buildDsaCodingUserMandatoryBlock({ turn: "continue" })),
  "continue is one stage, not the full solution",
);
assert(/Dry run/i.test(dsaRound), "DSA dry run step");
assert(/Explain while writing/i.test(dsaRound), "code stage explains while writing");
assert(
  /separate from the code comments/i.test(dsaRound),
  "dry run stays outside the code comments",
);
const hldRound = buildInterviewRoundStrategySection("Design a URL shortener at global scale");
assert(/SYSTEM DESIGN/i.test(hldRound), "system design focused");
assert(/Functional requirements/i.test(hldRound), "HLD step flow in round section");
const lldRound = buildInterviewRoundStrategySection("Design a parking lot LLD");
assert(/LLD \/ MACHINE CODING/i.test(lldRound), "LLD section focused");
const projectRound = buildInterviewRoundStrategySection("Walk me through your latest project architecture");
assert(/OWNERSHIP/i.test(projectRound), "project ownership in round section");
const behavioralRound = buildInterviewRoundStrategySection(
  "Tell me about a time you missed a deadline",
);
assert(/BEHAVIORAL/i.test(behavioralRound), "behavioral focused");
assert(/Situation and responsibility/i.test(behavioralRound), "behavioral checklist in round section");
const leadershipRound = buildInterviewRoundStrategySection("How did you handle conflict with a stakeholder?");
assert(/LEADERSHIP \/ MANAGERIAL/i.test(leadershipRound), "leadership section focused");
const clientRound = buildInterviewRoundStrategySection(
  "The client promised a dashboard tomorrow — what do you do?",
);
assert(/CLIENT ROUND/i.test(clientRound), "client section focused");
const hmRound = buildInterviewRoundStrategySection("Why should we hire you for this role?");
assert(/HIRING MANAGER/i.test(hmRound), "HM section focused");
assert(/Never assume a fixed stack/i.test(round), "dynamic tech");

assert(
  resolveSystemDesignInterviewTurn("Design a URL shortener at global scale", "") === "first_clarify",
  "new HLD → clarify",
);
assert(
  /STRICTLY FORBIDDEN THIS TURN[\s\S]*architecture/i.test(
    buildSystemDesignUserMandatoryBlock({ turn: "first_clarify" }),
  ),
  "HLD step 1 forbids full design",
);
assert(/50–90 words/i.test(buildSystemDesignUserMandatoryBlock({ turn: "first_clarify" })), "HLD spoken length");
assert(
  /main design tension|real-time vs eventual/i.test(
    buildSystemDesignUserMandatoryBlock({ turn: "first_clarify" }),
  ),
  "HLD step 1 forbids tension/NFR-openings",
);
assert(/Final design summary/i.test(buildSystemDesignStepsSection()), "HLD step 10 in sequence");
assert(
  resolveLldInterviewTurn("Design a parking lot with multiple floors", "") === "first_clarify",
  "new LLD → clarify",
);
assert(
  /STRICTLY FORBIDDEN THIS TURN[\s\S]*class list/i.test(
    buildLldUserMandatoryBlock({ turn: "first_clarify" }),
  ),
  "LLD stage 1 forbids full model dump",
);
assert(/Core workflow/i.test(buildLldMachineCodingStepsSection()), "LLD 10-step includes workflow");
assert(
  resolveProjectDeepDiveTurn("Walk me through your most recent project", "") === "full_deep_dive",
  "project walkthrough → full answer",
);
assert(
  resolveProjectDeepDiveTurn("Tell me about your project architecture.", "") === "focused_topic",
  "architecture-only → focused topic",
);
assert(
  resolveProjectDeepDiveTurn(
    "Explain the architecture of your current project.",
    "Q: Tell me about yourself\nA: I work on a mobile ERP…",
  ) === "focused_topic",
  "current-project architecture with prior Q&A still direct focused answer",
);
assert(
  /would you like|which project|questions back to the interviewer/i.test(
    buildProjectDeepDiveUserMandatoryBlock({ turn: "focused_topic" }),
  ),
  "focused project forbids cross-questions to interviewer",
);
assert(
  /THIS-TURN ANSWER LENGTH/.test(buildProjectDeepDiveUserMandatoryBlock({ turn: "focused_topic" })),
  "focused project uses dynamic length",
);
assert(
  /THIS-TURN ANSWER LENGTH/.test(buildProjectDeepDiveUserMandatoryBlock({ turn: "full_deep_dive" })),
  "open walkthrough uses dynamic length",
);

assert(
  resolveBehavioralInterviewTurn("Tell me about a time you made a mistake at work", "") === "full_story",
  "behavioral → full story",
);
assert(
  /I will be straight with you|dramatic incident/i.test(buildBehavioralUserMandatoryBlock({ turn: "full_story" })),
  "behavioral forbids meta openers",
);
assert(
  /resume will not contain the anecdote|almost never contains the anecdote/i.test(
    buildBehavioralUserMandatoryBlock({ turn: "full_story" }),
  ),
  "behavioral tells the incident even when the CV has no written story",
);
assert(
  resolveLeadershipInterviewTurn("Describe how you mentored junior engineers under delivery pressure", "") ===
    "full_story",
  "leadership → full story",
);
assert(
  /Hypothetical or "how do you/i.test(buildLeadershipUserMandatoryBlock({ turn: "full_story" })),
  "leadership one-shot block",
);
assert(
  resolveClientRoundTurn(
    "The client wants the dashboard tomorrow but 12% of rows have missing region — what do you do?",
    "",
  ) === "full_response",
  "client scenario → direct full answer",
);
assert(
  /COMPLETE DIRECT ANSWER/i.test(buildClientRoundUserMandatoryBlock({ turn: "full_response" })),
  "client direct one-shot block",
);
assert(
  resolveHiringManagerInterviewTurn("Why should we hire you for this role?", "") === "full_story",
  "HM → full answer",
);
assert(
  /Role fit/i.test(buildHiringManagerUserMandatoryBlock({ turn: "full_story" })),
  "HM block",
);

const cal = buildLiveAnswerCalibrationSections(5);
assert(cal.includes(round), "calibration includes round strategy");

const interactive = buildInteractiveHandsOnPrompt({ liveExperienceYears: 5 });
assert(!interactive.includes("INTERVIEW ROUND & ANSWER STRATEGY"), "interactive system does not duplicate the round catalog");
assert(
  /TECHNICAL SCREENING — COMPLETE ONE-SHOT/.test(
    assembleSolveUserText({
      mode: "auto",
      interactiveHandsOn: true,
      questionText: "What is the difference between TCP and UDP?",
    }),
  ),
  "interactive user message carries the detected round",
);

const stream = buildStreamPrompt({ liveExperienceYears: 5 });
assert(/INTERVIEW ROUND & ANSWER STRATEGY/.test(stream), "stream includes round strategy");
assert(!/App mode hint/i.test(stream), "no manual mode hint in prompt");

const intel = buildInterviewResponseIntelligenceSection();
assert(/not a bullet per line/i.test(intel), "prose default in intel");

console.log("interview-round-strategy.verify: all checks passed");

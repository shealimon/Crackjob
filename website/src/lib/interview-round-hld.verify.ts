/**
 * HLD progressive interview + thread continuity contract tests.
 * Run: npx tsx src/lib/interview-round-hld.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import {
  buildHldThreadContinuityBlock,
  buildSystemDesignStepsSection,
  buildSystemDesignUserMandatoryBlock,
  resolveSystemDesignInterviewTurn,
} from "./interview-round-strategy";
import {
  detectSolveInterviewRound,
  looksLikeHldFollowUpUtterance,
  looksLikeSystemDesignQuestion,
  resolveEffectiveSolveInterviewRound,
} from "./solve-routing";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const URL_SHORTENER = "Design a URL shortener that must work at global scale for millions of users.";
const PRIOR_HLD_CTX = `Q: ${URL_SHORTENER}
A: I'd focus on shortening long URLs, redirecting with low latency, and supporting custom aliases optionally. Assumptions: 100M DAU, mostly reads, strong availability for redirects.`;

assert(looksLikeSystemDesignQuestion("Design WhatsApp at scale"), "WhatsApp HLD detect");
assert(looksLikeSystemDesignQuestion("Design a distributed rate limiter"), "rate limiter HLD");
assert(!looksLikeSystemDesignQuestion("Given an array find two sum"), "DSA not HLD");

assert(
  resolveSystemDesignInterviewTurn(URL_SHORTENER, "") === "first_clarify",
  "new HLD → step 1 turn",
);
assert(/STEP 1 ONLY/i.test(buildSystemDesignUserMandatoryBlock({ turn: "first_clarify" })), "step 1 block");
assert(/Capacity estimation/i.test(buildSystemDesignStepsSection()), "10-step HLD sequence");
assert(/API design/i.test(buildSystemDesignStepsSection()), "HLD includes API step");

const userNew = assembleSolveUserText({
  mode: "auto",
  questionText: URL_SHORTENER,
  source: "text",
});
assert(/STEP 1 ONLY/i.test(userNew), "assembled: step 1 mandatory");
assert(/50–90 words|SPOKEN OPENING/i.test(userNew), "HLD opening: short spoken style");
assert(/You asked me to|which is a service that/i.test(userNew), "HLD: forbid echo/defining product");
assert(/Do not use a fixed list of questions/i.test(userNew), "HLD: no scripted questions");
assert(!/custom short links/i.test(userNew), "HLD: no sample question in the prompt");
assert(/full words|never I'd/i.test(userNew), "HLD opening: no contractions rule");
assert(/EXPERIENCE-AWARE|experience band/i.test(userNew), "HLD opening: defers to experience calibration");

const userNewStaff = assembleSolveUserText({
  mode: "auto",
  questionText: URL_SHORTENER,
  source: "text",
  liveExperience: { years: 14, band: "staff", source: "profile" },
});
assert(/VOICE \(staff\)/i.test(userNewStaff), "HLD opening: staff band when profile says staff");
assert(/main design tension/i.test(userNew), "HLD step 1: tension opening forbidden in mandatory block");

const userInstagram = assembleSolveUserText({
  mode: "auto",
  questionText: "Design Instagram.",
  source: "text",
});
assert(/STEP 1 ONLY/i.test(userInstagram), "Instagram → HLD step 1");
assert(/FORBIDDEN.*main design tension|main design tension openings/i.test(userInstagram), "Instagram: no tension essay");
assert(/HLD step 1/i.test(userNew), "HLD output cap");
assert(!/HLD THREAD CONTINUITY/i.test(userNew), "no continuity on fresh problem");

assert(looksLikeHldFollowUpUtterance("How would you shard the database?"), "sharding follow-up");
assert(
  resolveEffectiveSolveInterviewRound("How would you shard the database?", PRIOR_HLD_CTX) ===
    "system_design",
  "effective round HLD from thread",
);
assert(
  resolveSystemDesignInterviewTurn("How would you shard the database?", PRIOR_HLD_CTX) === "follow_up",
  "sharding → follow_up",
);

const userShard = assembleSolveUserText({
  mode: "auto",
  questionText: "How would you shard the database?",
  source: "text",
  conversationContext: PRIOR_HLD_CTX,
});
assert(/HLD FOLLOW-UP/i.test(userShard), "sharding uses HLD follow-up block");
assert(/HLD THREAD CONTINUITY/i.test(userShard), "continuity with context");
assert(/do not restart requirements/i.test(userShard), "no requirements restart");

const user10x = assembleSolveUserText({
  mode: "auto",
  questionText: "What if traffic grows 10x overnight?",
  source: "text",
  conversationContext: PRIOR_HLD_CTX,
});
assert(/HLD FOLLOW-UP/i.test(user10x), "10x traffic follow-up");

const userWhySql = assembleSolveUserText({
  mode: "auto",
  questionText: "Why would you choose SQL over NoSQL here?",
  source: "text",
  conversationContext: PRIOR_HLD_CTX,
});
assert(/HLD FOLLOW-UP/i.test(userWhySql), "technology challenge follow-up");

const userStale = assembleSolveUserText({
  mode: "auto",
  questionText: URL_SHORTENER,
  source: "text",
  conversationContext: "Q: Explain binary search\nA: Binary search halves the range…",
});
assert(/STEP 1 ONLY/i.test(userStale), "new HLD flushes unrelated context");
assert(detectSolveInterviewRound("Tell me about a conflict at work") !== "system_design", "behavioral not HLD");

console.log("interview-round-hld.verify: all checks passed");

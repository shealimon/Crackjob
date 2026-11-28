/**
 * Dynamic answer-length selection — all rounds, modes, follow-ups, seniority, explicit cues.
 * No model calls. Run: npx tsx src/lib/answer-length.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import {
  buildAnswerLengthUserBlock,
  classifyAnswerLength,
  modelOutputTokenBudget,
  resolveSpokenWpm,
  wordsForSeconds,
  DEFAULT_SPOKEN_WPM,
} from "./answer-length";
import type { SolveInterviewRound } from "./solve-routing";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

// WPM formula (140 default): 60s ≈ 140w, 90s ≈ 210w, 30s ≈ 70w
assert(DEFAULT_SPOKEN_WPM === 140, "default wpm 140");
assert(wordsForSeconds(60, 140) === 140, "60s = 140w");
assert(wordsForSeconds(30, 140) === 70, "30s = 70w");
assert(wordsForSeconds(90, 140) === 210, "90s = 210w");
assert(resolveSpokenWpm() >= 100 && resolveSpokenWpm() <= 180, "wpm clamped");

function t(round: SolveInterviewRound, q: string, ctx?: string, band?: string, years?: number) {
  return classifyAnswerLength({
    round,
    question: q,
    conversationContext: ctx,
    experienceBand: band as never,
    experienceYears: years,
  });
}

// HR sub-types
assert(t("hr_screening", "What is your notice period?").category === "hr-notice-availability" && t("hr_screening", "What is your notice period?").maxSeconds === 30, "HR notice 15-30");
assert(t("hr_screening", "What salary are you expecting?").category === "hr-compensation" && t("hr_screening", "What salary are you expecting?").maxSeconds === 45, "HR salary 20-45");
assert(t("hr_screening", "Tell me about yourself").minSeconds === 60, "HR intro 60-90");
assert(t("hr_screening", "What are your strengths and weaknesses?").maxSeconds === 75, "HR strengths 45-75");
assert(t("hr_screening", "Why are you looking for a change?").maxSeconds === 60, "HR motivation 30-60");
assert(t("hr_screening", "How would you explain your employment gap?").maxSeconds === 60, "HR gap 30-60");

// Technical sub-types
assert(t("technical_screening", "What is a closure?").category === "technical-definition" && t("technical_screening", "What is a closure?").maxSeconds === 40, "tech simple definition stays 20-40s");
const solidPlain = t("technical_screening", "What are the SOLID principles?");
assert(solidPlain.category === "technical-multipart" && solidPlain.minSeconds === 45 && solidPlain.maxSeconds === 80, "a set of principles is not a 20-40s definition");
const solidExamples = t("technical_screening", "What are solid principles explain with practical examples.");
assert(solidExamples.category === "technical-multipart" && solidExamples.minSeconds === 60 && solidExamples.maxSeconds === 110, "explain with examples has room for one example per part");
assert(t("technical_screening", "What are the four pillars of OOP?").category === "technical-multipart", "pillars use the same multi-part rule");
assert(t("technical_screening", "Explain polymorphism with examples.").category === "technical-multipart", "explain-with-examples uses the same rule");
assert(t("technical_screening", "What is solid about this design?").category !== "technical-multipart", "an adjective is not a multi-part set");
assert(t("technical_screening", "Explain how connection pooling works").category === "technical-mechanism", "tech mechanism 45-75");
assert(t("technical_screening", "What is the full form of HTTP?").mode === "SHORT", "tech flashcard SHORT");
assert(t("technical_screening", "Compare SQL vs NoSQL, when would you use each?").category === "technical-comparison-pair" && t("technical_screening", "What is the difference between inheritance and composition?").maxSeconds === 60, "tech pair comparison stays near one minute");
assert(t("technical_screening", "What are the differences between lists, tuples, sets and dictionaries?").category === "technical-comparison" && t("technical_screening", "What are the differences between lists, tuples, sets and dictionaries?").maxSeconds === 100, "tech multi-item comparison keeps room per item");
assert(t("technical_screening", "How would you implement rate limiting with Redis and handle concurrency, race conditions and distributed failures at scale?").mode === "DETAILED", "tech complex DETAILED");
const rateLimitPractical = t("technical_screening", "How would you implement API rate limiting?");
assert(rateLimitPractical.category === "technical-implementation-practical", "rate limit practical category");
assert(rateLimitPractical.maxSeconds <= 55 && rateLimitPractical.maxWords <= 130, "rate limit practical stays ~one short paragraph");

// DSA discussion stages preserved (mode only, stage flow elsewhere)
assert(t("coding_dsa", "Given an array and target, return indices").mode === "DISCUSSION", "DSA DISCUSSION");
assert(t("coding_dsa", "Given an array and target, return indices").category === "dsa-clarification", "DSA opening clarification");
assert(t("coding_dsa", "What is the time complexity?", "Q: Two sum\nA: hash map code").maxSeconds === 30, "DSA complexity 15-30");

// Project: architecture != full memoir category; overview separate
const arch = t("project_deep_dive", "Tell me about your project architecture.");
assert(
  arch.category === "project-architecture" && arch.minSeconds === 40 && arch.maxWords <= 140,
  "project architecture short target (40-60s, <=140w)",
);
const overview = t("project_deep_dive", "Walk me through your project end to end");
assert(overview.category === "project-overview", "project overview");

// LLD / HLD discussion sections
assert(t("lld", "Design a parking lot").category === "lld-clarifying", "LLD opening clarifying");
assert(t("lld", "What classes would you create?", "Q: Design parking lot\nA: scope").category.includes("lld-class-design"), "LLD classes");
assert(t("system_design", "Design a URL shortener").category === "hld-opening-scope", "HLD opening scope short");
assert(t("system_design", "How would you design the database schema and data model?", "Q: Design X\nA: scope done").category.includes("hld-data"), "HLD data section");

// Behavioral / leadership / client / HM
assert(t("behavioral", "Tell me about a time you made a mistake in production").minSeconds === 50, "behavioral standard story");
assert(t("behavioral", "Tell me about a time you resolved a difficult conflict with a stakeholder under pressure").category === "behavioral-complex", "behavioral complex");
assert(t("leadership", "How do you mentor junior engineers?").category === "leadership-mentoring", "leadership mentoring");
assert(t("client", "The client wants the dashboard tomorrow but data is missing, what do you do?").category === "client-scenario", "client scenario");
assert(t("hiring_manager", "Why should we hire you for this role?").category === "hm-fit", "HM fit");

// Follow-up shrinks and flags
const fu = t("project_deep_dive", "Why did you choose PostgreSQL?", "Q: Tell me about your project architecture.\nA: Django APIs with PostgreSQL.");
assert(fu.isFollowUp && fu.maxSeconds <= 105, "follow-up shorter, only new slice");

// Explicit brevity / detail override
assert(t("technical_screening", "Explain CAP theorem in short").maxSeconds <= 45, "brief requested caps");
assert(t("technical_screening", "Explain CAP theorem in detail").mode === "DETAILED", "detail requested expands");

// Seniority changes depth note, not a hardcoded 12y or longer target
const sr = t("technical_screening", "Explain caching", undefined, "senior", 12);
const jr = t("technical_screening", "Explain caching", undefined, "early", 2);
assert(/Seniority: senior/.test(sr.seniorityNote) && /lower half/.test(jr.seniorityNote), "seniority notes differ");
assert(sr.maxSeconds === jr.maxSeconds, "seniority does not inflate duration");

// User assembly carries dynamic block for every round sample
for (const q of [
  "Tell me about yourself",
  "What is a closure?",
  "Tell me about your project architecture.",
  "Tell me about a time you failed",
  "Why should we hire you?",
]) {
  const user = assembleSolveUserText({ mode: "auto", source: "text", questionText: q });
  assert(/THIS-TURN ANSWER LENGTH/.test(user), `dynamic length block present: ${q}`);
  assert(/words at 140 wpm/.test(user), `wpm in block: ${q}`);
}
const archUser = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: "Tell me about your project architecture.",
});
assert(/project-architecture/.test(archUser), "architecture category in user prompt");
assert(/FOCUSED DIRECT ANSWER/.test(archUser), "architecture still focused scope (not full memoir)");

const block = buildAnswerLengthUserBlock({ round: "general", question: "What is REST?" });
assert(/mode SHORT/.test(block), "general definition SHORT block");

const loose = 1600;
const noticeBudget = modelOutputTokenBudget("claude-haiku-5-5", loose, {
  round: "hr_screening",
  question: "What is your notice period?",
});
const introBudget = modelOutputTokenBudget("claude-haiku-5-5", loose, {
  round: "hr_screening",
  question: "Tell me about yourself",
});
assert(noticeBudget < introBudget, "Haiku notice answer is shorter than an intro");
assert(introBudget < loose, "Haiku intro stays under the loose completion budget");
assert(
  modelOutputTokenBudget("gpt-6-luna", loose, {
    round: "hr_screening",
    question: "What is your notice period?",
  }) === loose,
  "non-Haiku models keep the existing token budget",
);
assert(
  modelOutputTokenBudget("claude-haiku-5-5", loose, {
    round: "coding_dsa",
    question: "Given an array of integers and a target, return two indices.",
  }) === loose,
  "Haiku coding turns keep room for code",
);
const solidSpeech = modelOutputTokenBudget("claude-haiku-5-5", 2400, {
  round: "technical_screening",
  question: "What are the SOLID principles?",
  exampleFence: false,
});
const solidWithExample = modelOutputTokenBudget("claude-haiku-5-5", 2400, {
  round: "technical_screening",
  question: "What are the SOLID principles?",
  exampleFence: true,
});
assert(
  solidWithExample >= solidSpeech + 600,
  "Haiku illustrative example has room to finish after the spoken answer",
);

console.log("answer-length.verify: all checks passed");

/**
 * Direct Answer rounds stay on their strategies across audio, screenshot, text, and combine.
 * Discussion rounds keep their own blocks. Shared continuity text is modality-independent.
 * Run: npx tsx src/lib/direct-answer-multimodal.verify.ts
 */
import { assembleSolveUserText, type SolveOptions } from "./ai";
import { selectSolveSystemPrompt } from "./prompts";
import { buildInterviewRoundStrategySection } from "./interview-round-strategy";
import {
  detectSolveInterviewRound,
  getInterviewAnswerDeliveryMode,
  looksLikeContextDependentFollowUp,
  resolveEffectiveSolveInterviewRound,
} from "./solve-routing";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const HR_CTX = "Q: Tell me about yourself.\nA: I have worked on backend services for several years.";
const HLD_CTX =
  "Q: Design a URL shortener at global scale.\nA: For the URL shortener, are custom aliases in scope, and what traffic should I plan for?";
const DSA_CTX =
  "Q: Given an array of integers and a target, return indices of two numbers that add up to the target.\nA: Before I start, is the array zero-indexed?";

function assemble(
  partial: Partial<SolveOptions> & { questionText?: string; source?: SolveOptions["source"] },
): string {
  return assembleSolveUserText({
    mode: "auto",
    ...partial,
  });
}

const SOURCES = ["text", "voice", "screenshot"] as const;

const DIRECT_ROUNDS = [
  {
    id: "hr",
    q: "Tell me about yourself.",
    round: "hr_screening",
    block: /HR \/ RECRUITER SCREENING — FULL ANSWER TURN/,
  },
  {
    id: "tech",
    q: "Explain the CAP theorem and when it matters in production.",
    round: "technical_screening",
    block: /TECHNICAL SCREENING — COMPLETE ONE-SHOT/,
  },
  {
    id: "behavioral",
    q: "Tell me about a time you made a mistake in production.",
    round: "behavioral",
    block: /BEHAVIORAL — COMPLETE ONE-SHOT STORY/,
  },
  {
    id: "client",
    q: "The client wants the dashboard tomorrow but 12% of rows have missing region — what do you do?",
    round: "client",
    block: /CLIENT ROUND — COMPLETE DIRECT ANSWER/,
  },
  {
    id: "hm",
    q: "Why should we hire you for this senior backend role?",
    round: "hiring_manager",
    block: /HIRING MANAGER \/ FINAL — FULL ANSWER TURN/,
  },
] as const;

for (const c of DIRECT_ROUNDS) {
  assert(detectSolveInterviewRound(c.q) === c.round, `${c.id}: detection`);
  for (const source of SOURCES) {
    const user = assemble({
      questionText: c.q,
      source,
      imageBase64: source === "screenshot" ? "aGVsbG8=" : undefined,
    });
    assert(c.block.test(user), `${c.id}/${source}: direct-answer block`);
    const experienceDepth =
      c.id === "behavioral"
        ? /BEHAVIORAL EXPERIENCE DEPTH|Experience depth \(use session calibration/.test(user)
        : /Experience depth \(use session calibration/.test(user);
    assert(experienceDepth, `${c.id}/${source}: experience depth`);
    assert(/ANSWER INTEGRITY/.test(user), `${c.id}/${source}: integrity`);
    assert(!/CODING \/ DSA — CANDIDATE-LED OPENING/.test(user), `${c.id}/${source}: not DSA`);
    assert(!/STEP 1 ONLY/.test(user), `${c.id}/${source}: not HLD`);
    assert(!/STAGE 1 ONLY/.test(user), `${c.id}/${source}: not LLD`);
  }
}

for (const source of SOURCES) {
  const follow = assemble({
    questionText: "And the notice period?",
    source,
    conversationContext: HR_CTX,
    imageBase64: source === "screenshot" ? "aGVsbG8=" : undefined,
  });
  assert(/HR SCREENING FOLLOW-UP/.test(follow), `${source}: HR follow-up block`);
  assert(/CONVERSATION CONTINUITY \(audio, screenshot, text, and combine/.test(follow), `${source}: shared continuity`);
  assert(/Do not answer the same interviewer turn twice/.test(follow), `${source}: no duplicate turn`);
  assert(/new independent question/.test(follow), `${source}: intent split`);
}

const switched = assemble({
  questionText:
    "Explain the CAP theorem and when it matters in production, including which property you would relax during a network partition and why.",
  source: "voice",
  conversationContext: HR_CTX,
});
assert(/TECHNICAL SCREENING — COMPLETE ONE-SHOT/.test(switched), "unrelated ask keeps technical strategy");
assert(!/HR \/ RECRUITER SCREENING — FULL ANSWER TURN/.test(switched), "unrelated ask is not an HR full turn");
assert(!/HR SCREENING FOLLOW-UP/.test(switched), "unrelated ask is not an HR follow-up");
assert(/New independent question/.test(switched), "continuity allows dropping the prior topic");

const hldShot = assemble({
  questionText: "How would you shard the database?",
  source: "screenshot",
  imageBase64: "aGVsbG8=",
  conversationContext: HLD_CTX,
});
assert(/HLD FOLLOW-UP/.test(hldShot), "screenshot follow-up keeps HLD strategy");
assert(/HLD THREAD CONTINUITY/.test(hldShot), "screenshot follow-up keeps HLD thread");
assert(/CONVERSATION CONTINUITY/.test(hldShot), "screenshot follow-up uses shared continuity");
assert(!/TECHNICAL SCREENING — COMPLETE ONE-SHOT/.test(hldShot), "HLD follow-up is not technical screening");

const dsaShotDefault = assemble({
  questionText:
    "Given an array of integers and a target, return indices of two numbers that add up to the target.",
  source: "screenshot",
  imageBase64: "aGVsbG8=",
});
assert(/SERVICE-BASED DIRECT SOLUTION/.test(dsaShotDefault), "default company type: service DSA on screenshot");

const dsaShot = assemble({
  questionText:
    "Given an array of integers and a target, return indices of two numbers that add up to the target.",
  source: "screenshot",
  imageBase64: "aGVsbG8=",
  companyType: "product",
});
assert(/CODING \/ DSA — CANDIDATE-LED OPENING/.test(dsaShot), "product DSA opening on screenshot");
assert(!/Experience depth \(use session calibration/.test(dsaShot), "DSA does not use direct-answer depth");

const dsaAfterClarify = assemble({
  questionText: "What is the time complexity?",
  source: "text",
  conversationContext: DSA_CTX,
  companyType: "product",
});
assert(/CANDIDATE CONTINUES/.test(dsaAfterClarify), "complexity ask after clarify continues the solution");
assert(/CONVERSATION CONTINUITY/.test(dsaAfterClarify), "DSA continue still gets shared continuity");
assert(!/TECHNICAL SCREENING/.test(dsaAfterClarify), "DSA continue is not technical screening");

const dsaFollow = assemble({
  questionText: "What is the time complexity?",
  source: "text",
  conversationContext:
    "Q: Given an array of integers and a target, return indices of two numbers that add up to the target.\nA: I would use a hash map. Time is O(n) and auxiliary space is O(n).\n```python\npass\n```",
  companyType: "product",
});
assert(/CODING \/ DSA FOLLOW-UP/.test(dsaFollow), "complexity ask after a solution is a follow-up");

// --- Discussion-thread continuity: generic follow-ups keep their round across modalities ---
const PROJECT_CTX =
  "Q: Walk me through your latest project architecture.\nA: I built a payments service with an API layer, a Postgres store, and async workers.";
const LEADERSHIP_CTX =
  "Q: Describe how you mentored junior engineers under delivery pressure.\nA: I paired with two junior engineers and set weekly goals.";
const BEHAVIORAL_CTX =
  "Q: Tell me about a time you made a mistake in production.\nA: I deployed a config change that broke logins and rolled it back.";

assert(looksLikeContextDependentFollowUp("Why did you choose that database?"), "deictic follow-up detected");
assert(!looksLikeContextDependentFollowUp("What is photosynthesis?"), "standalone general question is not a follow-up");

for (const source of SOURCES) {
  const img = source === "screenshot" ? "aGVsbG8=" : undefined;
  const projectFollow = assemble({
    questionText: "Can you go deeper on that database choice?",
    source,
    conversationContext: PROJECT_CTX,
    imageBase64: img,
  });
  assert(/PROJECT DEEP DIVE FOLLOW-UP/.test(projectFollow), `${source}: project follow-up keeps deep-dive block`);
  assert(!/TECHNICAL SCREENING — COMPLETE ONE-SHOT/.test(projectFollow), `${source}: project follow-up is not tech screening`);
  assert(/previous AI-generated answers/.test(projectFollow), `${source}: prior A marked as generated, not candidate speech`);
  assert(
    resolveEffectiveSolveInterviewRound("Can you go deeper on that database choice?", PROJECT_CTX) === "project_deep_dive",
    `${source}: project thread round resolved`,
  );

  const leadershipFollow = assemble({
    questionText: "How did you handle pushback on that?",
    source,
    conversationContext: LEADERSHIP_CTX,
    imageBase64: img,
  });
  assert(/LEADERSHIP FOLLOW-UP/.test(leadershipFollow), `${source}: leadership follow-up keeps leadership block`);

  const behavioralFollow = assemble({
    questionText: "What would you do differently there?",
    source,
    conversationContext: BEHAVIORAL_CTX,
    imageBase64: img,
  });
  assert(/BEHAVIORAL FOLLOW-UP/.test(behavioralFollow), `${source}: behavioral follow-up keeps behavioral block`);
}

// Unrelated new topic must not inherit the previous thread round.
const unrelated = assemble({
  questionText: "What is photosynthesis?",
  source: "text",
  conversationContext: PROJECT_CTX,
});
assert(!/PROJECT DEEP DIVE/.test(unrelated), "unrelated ask does not inherit project thread");
assert(
  resolveEffectiveSolveInterviewRound("What is photosynthesis?", PROJECT_CTX) === "technical_screening",
  "unrelated ask gets its own round, not the project thread",
);

// Delivery modes: five direct + five discussion rounds.
for (const r of ["hr_screening", "technical_screening", "behavioral", "client", "hiring_manager"] as const) {
  assert(getInterviewAnswerDeliveryMode(r) === "direct", `${r}: direct delivery`);
}
for (const r of ["coding_dsa", "project_deep_dive", "lld", "system_design", "leadership"] as const) {
  assert(getInterviewAnswerDeliveryMode(r) === "discussion", `${r}: discussion delivery`);
}

// Screenshot-only with a prior thread: context attaches as background, image stays primary,
// and no round block is forced before the question is known.
const shotWithCtx = assemble({
  imageBase64: "aGVsbG8=",
  source: "screenshot",
  conversationContext: PROJECT_CTX,
});
assert(/Answer the on-screen interview question/.test(shotWithCtx), "screenshot-only+ctx: screen instruction primary");
assert(/CONVERSATION CONTINUITY/.test(shotWithCtx), "screenshot-only+ctx: thread continuity attached");
assert(!/PROJECT DEEP DIVE FOLLOW-UP/.test(shotWithCtx), "screenshot-only+ctx: no forced round block");

// Round strategy (focused section) is thread-aware on generic follow-ups; live solve uses compact system + user blocks.
const focusedStrategy = buildInterviewRoundStrategySection(
  "Can you go deeper on that database choice?",
  PROJECT_CTX,
);
assert(
  /ACTIVE INFERRED ROUND FOR THIS TURN[\s\S]*PROJECT \/ TECHNICAL DEEP DIVE/.test(focusedStrategy),
  "round strategy: project thread focused on generic follow-up",
);
const focusedPrompt = selectSolveSystemPrompt({
  questionText: "Can you go deeper on that database choice?",
  conversationContext: PROJECT_CTX,
});
assert(/Live interview copilot/.test(focusedPrompt), "compact system prompt when question text is present");

// Project walkthrough wording grounds in the resume even without a literal
// "your project/resume" match, and so does its generic follow-up.
const RESUME =
  "Senior Backend Engineer at PayKart. Built payments reconciliation service with PostgreSQL partitioned by month and Redis idempotency keys.";
const projectOpen = assemble({
  questionText: "Walk me through your latest project architecture",
  source: "text",
  extraContext: RESUME,
} as Partial<SolveOptions> & { questionText: string });
assert(/FULL RESUME TEXT/.test(projectOpen), "project walkthrough attaches resume");
assert(projectOpen.includes("PayKart"), "project walkthrough includes resume body");
const projectFollowResume = assemble({
  questionText: "Can you go deeper on that database choice?",
  source: "voice",
  conversationContext: PROJECT_CTX,
  extraContext: RESUME,
} as Partial<SolveOptions> & { questionText: string });
assert(/FULL RESUME TEXT/.test(projectFollowResume), "project follow-up attaches resume via thread round");

const shotOnly = assemble({ imageBase64: "aGVsbG8=", source: "screenshot" });
assert(/Answer the on-screen interview question/.test(shotOnly), "screenshot-only pipeline unchanged");
assert(!/CONVERSATION CONTINUITY/.test(shotOnly), "screenshot-only does not invent prior context");

console.log("direct-answer-multimodal.verify: all checks passed");

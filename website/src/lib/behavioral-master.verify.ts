/**
 * Behavioral master prompt wiring.
 * Run: npx tsx src/lib/behavioral-master.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import { classifyAnswerLength } from "./answer-length";
import {
  buildBehavioralExperienceDepthBlock,
  buildBehavioralStepsSection,
  buildBehavioralUserMandatoryBlock,
} from "./interview-round-strategy";
import { roundPromptFor } from "./interview-prompt-composition";
import { detectSolveInterviewRound } from "./solve-routing";

function assert(c: unknown, msg: string): asserts c {
  if (!c) throw new Error(msg);
}

const STORIES = [
  "Describe a conflict with your manager and how you resolved it.",
  "Tell me about a time you made a mistake at work.",
  "Tell me about a time you led without a formal title.",
  "Tell me about a time you worked with a difficult teammate.",
  "Tell me about a successful team project you contributed to.",
  "Describe your most meaningful contribution to your previous organization.",
];

const masterSample = assembleSolveUserText({
  mode: "auto",
  questionText: "Tell me about a time you made a mistake at work.",
  source: "text",
});
assert(/one specific event/i.test(masterSample), "failure: one incident");
assert(/other perspective/i.test(masterSample), "conflict shape in master");
assert(/No managerial title required/i.test(masterSample), "leadership shape in master");
assert(/how collaboration produced the result/i.test(masterSample), "teamwork shape in master");
assert(/I will be straight with you|dramatic incident|dress up/i.test(masterSample), "meta opener banned");
assert(/BEHAVIORAL SPOKEN OPEN/i.test(masterSample), "spoken open rule");
assert(/BEHAVIORAL FOCUS/i.test(masterSample), "behavior not project pitch");
assert(/Do not name the employer|do not recite employer name/i.test(masterSample), "no resume name spam");

for (const q of STORIES) {
  assert(detectSolveInterviewRound(q) === "behavioral", `detect: ${q}`);
  const user = assembleSolveUserText({ mode: "auto", questionText: q, source: "text" });
  assert(/BEHAVIORAL — COMPLETE ONE-SHOT STORY/i.test(user), `mandatory: ${q}`);
  assert(/BEHAVIORAL ANSWER INTEGRITY/i.test(user), `behavioral integrity replaces generic: ${q}`);
  assert(!/If a fact is not in the evidence, say so briefly/i.test(user), `no generic missing-fact line: ${q}`);
  assert(/realistic illustrative story/i.test(user), `illustrative fallback: ${q}`);
  assert(/Never invent a metric, company name/i.test(user), `no invented facts: ${q}`);
  assert(/Return ONLY the interview answer/i.test(user), `spoken only: ${q}`);
  assert(/THIS-TURN ANSWER LENGTH/i.test(user), `length: ${q}`);
}

const follow = assembleSolveUserText({
  mode: "auto",
  questionText: "What did you learn from it?",
  source: "text",
  conversationContext: "Q: Describe a conflict with your manager\nA: We disagreed on the approach…",
});
assert(/BEHAVIORAL FOLLOW-UP/i.test(follow), "follow-up block");
assert(/as short as the new question allows/i.test(follow), "follow-up length");
const followLen = classifyAnswerLength({
  round: "behavioral",
  question: "What did you learn from it?",
  conversationContext: "Q: Describe a conflict\nA: story",
});
assert(followLen.isFollowUp && followLen.maxSeconds === 45 && followLen.minSeconds === 20, "follow-up stays shorter than a full story");

const withResume = assembleSolveUserText({
  mode: "auto",
  questionText: "Describe a conflict with your manager and how you resolved it.",
  source: "text",
  extraContext: "Software engineer. Built the billing API at Northwind.",
});
assert(/how the candidate behaved|Score behavior/i.test(withResume), "resume is plausibility not project pitch");
assert(/do not lead with or repeat employer\/product names/i.test(withResume), "no name spam in resume wrapper");
assert(!/Answer ONLY from the resume and profile context below/.test(withResume), "behavioral skips the HR-only resume wrapper");

const hr = assembleSolveUserText({
  mode: "auto",
  questionText: "Tell me about yourself",
  source: "text",
  extraContext: "Software engineer at Northwind.",
});
assert(/Answer ONLY from the resume and profile context below/.test(hr), "HR resume wrapper unchanged");
assert(!/BEHAVIORAL — COMPLETE ONE-SHOT STORY/.test(hr), "HR does not get the behavioral master");

const round = roundPromptFor("behavioral");
assert(/Do not announce a framework name/.test(round), "composition mark");
assert(/no line that a story is missing/.test(round), "composition forbids the disclaimer");

const story = classifyAnswerLength({
  round: "behavioral",
  question: "Describe a conflict with your manager and how you resolved it.",
});
assert(story.minSeconds === 50 && story.maxSeconds === 75, "example ask has room for context, actions, and result");
const simple = classifyAnswerLength({ round: "behavioral", question: "How do you handle pressure?" });
assert(simple.minSeconds === 20 && simple.maxSeconds === 35, "simple ask stays short");
const storyUser = assembleSolveUserText({
  mode: "auto",
  questionText: "Describe a conflict with your manager and how you resolved it.",
  source: "text",
});
assert(/Completeness for this story wins/i.test(storyUser), "story asks require full answer");
assert(/Too thin \(one or two sentences/i.test(storyUser), "story rejects thin answers");

// ── Experience-level adaptation (spec §2): maturity changes, length does not ──
const BANDS: Array<[string, RegExp, string]> = [
  ["fresher", /academic projects, internships/i, "fresher sources"],
  ["fresher", /Do not fabricate professional work experience/i, "fresher no fabricated jobs"],
  ["early", /individual contribution/i, "junior individual contribution"],
  ["early", /learning from mistakes/i, "junior learning from mistakes"],
  ["mid", /without constant supervision/i, "mid independent ownership"],
  ["mid", /delivering results/i, "mid delivering results"],
  ["senior", /stakeholder communication/i, "senior stakeholders"],
  ["senior", /trade-offs you weighed/i, "senior trade-offs"],
  ["staff", /cross-functional alignment/i, "staff cross-functional"],
  ["staff", /organizational impact/i, "staff org impact"],
  ["staff", /Do not assume formal managerial responsibilities/i, "staff no assumed management"],
  ["principal", /cross-functional alignment/i, "principal uses lead/staff depth"],
];
for (const [band, needle, label] of BANDS) {
  const block = buildBehavioralExperienceDepthBlock(band as never);
  assert(needle.test(block), `experience depth ${label}`);
  assert(/does not add minutes/i.test(block), `experience depth ${label}: length unchanged`);
  assert(
    needle.test(buildBehavioralUserMandatoryBlock({ turn: "full_story", experienceBand: band as never })),
    `experience depth ${label}: in user mandatory block`,
  );
  assert(
    needle.test(buildBehavioralStepsSection({ experienceBand: band as never })),
    `experience depth ${label}: in steps section`,
  );
}
assert(/keep ownership modest/i.test(buildBehavioralExperienceDepthBlock(null)), "unknown band stays modest");

// End-to-end: session calibration reaches the assembled behavioral prompt.
const fresherUser = assembleSolveUserText({
  mode: "auto",
  questionText: "Tell me about a time you worked in a team",
  source: "text",
  liveExperience: { years: 0, band: "fresher", source: "profile" },
});
assert(/academic projects, internships/i.test(fresherUser), "fresher band assembled end-to-end");
const seniorUser = assembleSolveUserText({
  mode: "auto",
  questionText: "Tell me about a time you worked in a team",
  source: "text",
  liveExperience: { years: 10, band: "senior", source: "profile" },
});
assert(/stakeholder communication/i.test(seniorUser), "senior band assembled end-to-end");

// Seniority must not inflate behavioral length.
const frLen = classifyAnswerLength({ round: "behavioral", question: "Tell me about a time you made a mistake", experienceBand: "fresher", experienceYears: 0 });
const srLen = classifyAnswerLength({ round: "behavioral", question: "Tell me about a time you made a mistake", experienceBand: "senior", experienceYears: 12 });
assert(frLen.minSeconds === srLen.minSeconds && frLen.maxSeconds === srLen.maxSeconds, "behavioral seniority changes depth, not duration");

// ── STAR arc, unlabeled, Action-heavy (spec §3) ──
assert(/Situation and responsibility/i.test(masterSample), "STAR: situation + responsibility present");
assert(/This is most of the answer/i.test(masterSample), "STAR: action carries most weight");
assert(/Never say STAR/i.test(masterSample), "STAR: framework never announced");
assert(/NATURAL SPOKEN DELIVERY/i.test(masterSample), "natural spoken delivery block");
assert(/repeating the interviewer/i.test(masterSample), "do not repeat the question");
assert(/It is important to note/i.test(masterSample), "hedging filler banned");

// ── Question-type adaptation (spec §7) ──
assert(/Conflict with a manager/i.test(masterSample), "type: conflict with manager");
assert(/prevent recurrence/i.test(masterSample), "type: mistake correction + prevention");
assert(/Difficult deadline/i.test(masterSample), "type: difficult deadline");
assert(/Adaptability:/i.test(masterSample), "type: adaptability");
assert(/Problem-solving:/i.test(masterSample), "type: problem-solving");

// ── Hypotheticals: practical response, no invented incident (spec §3/§6) ──
const hypothetical = assembleSolveUserText({
  mode: "auto",
  // "Conflict with a teammate" routes to leadership by existing precedence;
  // a soft-skill hypothetical routes here and must not invent an incident.
  questionText: "How would you handle stress at work?",
  source: "text",
});
assert(/do not invent a past incident/i.test(hypothetical), "hypothetical forbids inventing an incident");
assert(/action-oriented/i.test(hypothetical), "hypothetical stays practical and action-oriented");

// ── Expanded behavioral integrity (spec §6) ──
assert(/Evidence priority/i.test(masterSample), "behavioral evidence priority present");
assert(/past conflicts or incidents/i.test(masterSample), "no invented past conflicts");
assert(/management responsibilities/i.test(masterSample), "no invented management responsibilities");
assert(/technologies you supposedly used/i.test(masterSample), "no invented technologies");

// ── Follow-up keeps depth without escalating (spec §4) ──
assert(/do not escalate maturity/i.test(follow), "follow-up does not escalate experience depth");

// ── No behavioral leakage into other rounds ──
const technicalUser = assembleSolveUserText({
  mode: "auto",
  questionText: "What is a closure in JavaScript?",
  source: "text",
  liveExperience: { years: 0, band: "fresher", source: "profile" },
});
assert(!/BEHAVIORAL EXPERIENCE DEPTH/.test(technicalUser), "technical round does not inherit behavioral depth");
assert(!/BEHAVIORAL EXPERIENCE DEPTH/.test(roundPromptFor("technical_screening")), "technical composition has no behavioral block");
// Experience depth lives in the behavioral steps section (band-calibrated), not
// in the band-free composition one-liner — assert it where it is actually built.
assert(/academic projects/i.test(buildBehavioralStepsSection({ experienceBand: "fresher" })), "steps section carries fresher experience depth");
assert(/no line that a story is missing/i.test(roundPromptFor("behavioral")), "composition forbids missing-story disclaimer");

console.log("behavioral-master.verify: all checks passed");

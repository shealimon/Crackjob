/**
 * Interactive Live experience resolution + prompt calibration tests.
 * Run: npx tsx src/lib/live-experience.verify.ts
 */
import { assembleSolveUserText, type SolveOptions } from "./ai";
import {
  buildInteractiveHandsOnPrompt,
  buildScreenshotStreamPrompt,
  buildStreamPrompt,
  selectSolveSystemPrompt,
} from "./prompts";
import {
  buildInteractiveExperienceSystemSection,
  buildLiveExperienceUserBlock,
  experienceBandForYears,
  liveExperienceBandForPrompt,
  liveExperienceYearsForPrompt,
  resolveCandidateExperience,
  type ResolvedLiveExperience,
} from "./live-experience";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const RESUME_EXPLICIT = `
Jane Doe
Software Engineer
Total professional experience: 10+ years
Acme 2018 - Present
`;

const RESUME_DATES = `
John Smith
Senior Engineer
Foo Corp Jan 2016 - Dec 2019
Bar Inc Jan 2020 - Present
`;

const RESUME_THIN = `
Alex Dev
Built a college todo app in React.
`;

// 1. Profile experience wins
{
  const r = resolveCandidateExperience({ profileYears: 8, resumeText: RESUME_EXPLICIT });
  assert(r.source === "profile" && r.years === 8, "T1: profile years used");
}

// 2. Resume explicit when profile missing
{
  const r = resolveCandidateExperience({ profileYears: null, resumeText: RESUME_EXPLICIT });
  assert(r.source === "resume_explicit" && r.years === 10, "T2: resume explicit used");
}

// 3. Unknown when profile and resume have no reliable years (resolution — not prompt default)
{
  const r = resolveCandidateExperience({ profileYears: null, resumeText: RESUME_THIN });
  assert(r.source === "unknown" && r.years === null && r.band === null, "T3: unknown not fake 5");
}

// 3c. Prompt calibration defaults to 5 years when resolution is unknown
{
  const unknown: ResolvedLiveExperience = { years: null, band: null, source: "unknown" };
  assert(liveExperienceYearsForPrompt(unknown) === 5, "T3c: default 5 years for prompts");
  assert(liveExperienceBandForPrompt(unknown) === "mid", "T3c: default mid band");
  assert(buildLiveExperienceUserBlock(unknown).includes("5 years"), "T3c: user block uses default");
}

// 3d. Profile 12+ uses profile (senior band at 12)
{
  const r = resolveCandidateExperience({ profileYears: 12, resumeText: RESUME_EXPLICIT });
  assert(r.source === "profile" && r.years === 12 && r.band === "senior", "T3d: profile 12y senior band");
}

// 3b. Computed from employment dates when no explicit total
{
  const r = resolveCandidateExperience({ profileYears: undefined, resumeText: RESUME_DATES });
  assert(r.source === "resume_computed" && r.years >= 5, "T3b: resume computed from dates");
}

// 4. DSA prompt depth differs by experience band (screenshot calibration, not the compact interactive system)
{
  const fresher = buildInteractiveExperienceSystemSection(0);
  const mid = buildInteractiveExperienceSystemSection(5);
  const senior = buildInteractiveExperienceSystemSection(10);
  assert(fresher.includes("simple step-by-step reasoning"), "T4: fresher DSA");
  assert(mid.includes("production-style constraints") || mid.includes("shipped and maintained"), "T4: mid DSA");
  assert(senior.includes("quickly identify the pattern"), "T4: senior DSA");
  assert(
    buildInteractiveHandsOnPrompt({ liveExperienceYears: 0 }) !==
      buildInteractiveHandsOnPrompt({ liveExperienceYears: 10 }),
    "T4: interactive system still differs by band",
  );
}

// 5. LLD-shaped depth guidance present at all bands (screenshot calibration)
{
  for (const years of [0, 5, 10]) {
    const p = buildInteractiveExperienceSystemSection(years);
    assert(
      /object\/module\/API design/.test(p) && /Do not give overly short design answers when the question is design-sized/.test(p),
      `T5: LLD-shaped section years=${years}`,
    );
  }
}

// 6. HLD-shaped depth guidance (screenshot calibration)
{
  for (const years of [0, 5, 10]) {
    const p = buildInteractiveExperienceSystemSection(years);
    assert(
      /system architecture \/ scale/.test(p) && /Progressive HLD/.test(p),
      `T6: HLD-shaped years=${years}`,
    );
  }
}

// 7. Follow-ups: same experience block in user content (interactive + voice/text)
{
  const resolved: ResolvedLiveExperience = {
    years: 10,
    band: "senior",
    source: "profile",
  };
  const a = assembleSolveUserText({
    mode: "dsa",
    interactiveHandsOn: true,
    questionText: "What is the time complexity?",
    liveExperience: resolved,
  });
  const b = assembleSolveUserText({
    mode: "lld",
    interactiveHandsOn: true,
    questionText: "Add a new entity for notifications",
    liveExperience: resolved,
    conversationContext: "Q: Design parking lot\nA: I'd start with EntryGate",
  });
  const cSys = selectSolveSystemPrompt({
    questionText: "Can you show the code?",
    liveExperienceYears: 10,
  });
  assert(!a.includes("10 years") && !b.includes("10 years"), "T7: interactive user text does not hand the model a year count");
  assert(/THIS-TURN ANSWER LENGTH/.test(a) && /THIS-TURN ANSWER LENGTH/.test(b), "T7: interactive follow-ups get the same length rules");
  assert(/senior/.test(cSys) && !/10 years/.test(cSys), "T7: compact system uses band, not a spoken year count");
  assert(
    /senior/.test(selectSolveSystemPrompt({ interactiveHandsOn: true, liveExperienceYears: 10 })),
    "T7: interactive system carries the band",
  );
}

// 8. Simple questions stay concise (prompt rule)
{
  const p = buildInteractiveExperienceSystemSection(15);
  assert(/Trivial yes\/no or single-fact asks stay short/i.test(p), "T8: narrow asks stay short for senior");
}

// 9. Complex DSA — sufficient explanation guidance
{
  const fresher = buildInteractiveExperienceSystemSection(0);
  const mid = buildInteractiveExperienceSystemSection(5);
  assert(/Do not give only a one-liner or a bare code dump/.test(fresher), "T9: anti code-dump");
  assert(/Understand the problem/.test(mid), "T9: DSA candidate-led stages");
  assert(/ANTI-THIN \(mid\)/.test(mid), "T9: mid anti-thin depth rule");
}

// 10. Complex LLD/HLD-shaped — not overly short
{
  const p = buildInteractiveExperienceSystemSection(10);
  assert(/Progressive LLD/.test(p), "T10: LLD-shaped length");
  assert(/Progressive HLD/.test(p) && /senior band/.test(p), "T10: HLD-shaped length");
  assert(/do not give outline-only or definition-only/i.test(p), "T10: senior anti-thin");
  assert(/ANTI-THIN \(senior\)/.test(p), "T10: anti-thin label");
}

// 13. Step 10A — DSA/LLD/HLD are examples; other domains explicitly supported
{
  const p = buildInteractiveHandsOnPrompt({ liveExperienceYears: 5 });
  assert(/There is no closed domain enum/.test(p), "T13: no closed enum");
  assert(!/DevOps \/ cloud \/ SRE/.test(p), "T13: interactive system has no domain laundry list");
  const exp = buildInteractiveExperienceSystemSection(5);
  assert(/do not remap them into DSA\/LLD\/HLD unless/.test(exp), "T13: experience section non-routing");
}

// 11. Experience does not change non-interactive mode routing
{
  const shot = buildScreenshotStreamPrompt({ liveExperienceYears: 5 });
  const selected = selectSolveSystemPrompt({
    questionText: "Design Twitter",
    imageBase64: undefined,
    interactiveHandsOn: false,
    liveExperienceYears: 5,
  });
  assert(/mid/.test(selected) && !selected.includes("App mode hint"), "T11: experience band wired, no mode hint");
  const liveA = selectSolveSystemPrompt({ interactiveHandsOn: true, liveExperienceYears: 5 });
  const liveB = selectSolveSystemPrompt({ interactiveHandsOn: true, liveExperienceYears: 5 });
  assert(liveA === liveB, "T11: Live prompt is mode-agnostic (auto-detect from evidence)");
}

// 12. Non-Live default uses shared live prompt (vision lead-in only when image attached)
{
  const base = selectSolveSystemPrompt({ interactiveHandsOn: false });
  const screenshotStream = buildStreamPrompt();
  assert(/Live interview copilot/.test(base), "T12: default without screenshot uses compact system");
  assert(/INTERVIEW ROUND & ANSWER STRATEGY/.test(screenshotStream), "T12: screenshot-only keeps stream prompt");
  assert(base !== screenshotStream, "T12: compact default differs from screenshot stream");
}

// Bands cover requested ranges
{
  assert(experienceBandForYears(0) === "fresher", "band fresher");
  assert(experienceBandForYears(3) === "early", "band 2-4");
  assert(experienceBandForYears(6) === "mid", "band 5-7");
  assert(experienceBandForYears(10) === "senior", "band 8-12");
  assert(experienceBandForYears(15) === "staff", "band 13-17");
  assert(experienceBandForYears(20) === "principal", "band 18+");
}

// User block must not instruct candidate to announce years
{
  const block = buildLiveExperienceUserBlock({
    years: 10,
    band: "senior",
    source: "profile",
  });
  assert(/never mention years/i.test(block), "user block is internal");
}

{
  const unknown = buildLiveExperienceUserBlock({
    years: null,
    band: null,
    source: "unknown",
  });
  assert(unknown.includes("5 years") && unknown.includes("mid band"), "unknown → default 5y user block");
}

{
  const none = buildInteractiveHandsOnPrompt();
  assert(/mid/.test(none) && !/5 years/.test(none), "interactive default band, no spoken year count");
}

console.log("live-experience.verify: all checks passed");

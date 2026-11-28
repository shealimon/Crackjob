/**
 * Interview response intelligence + Live calibration wiring tests.
 * Run: npx tsx src/lib/interview-intelligence.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import {
  buildInterviewResponseIntelligenceSection,
  buildLiveAnswerCalibrationSections,
} from "./interview-intelligence";
import {
  buildScreenshotStreamPrompt,
  buildStreamPrompt,
  selectSolveSystemPrompt,
} from "./prompts";
import { buildInteractiveExperienceSystemSection } from "./live-experience";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const intel = buildInterviewResponseIntelligenceSection();

// 1. Simple question → concise answer (prompt rule)
{
  assert(/jitna pucha utna/i.test(intel), "T1: match ask length");
  assert(/neither thin nor padded/i.test(intel), "T1: right-sized answers");
  assert(/experience band/i.test(intel), "T1: length scales with experience");
}

// 2. Senior-level complex question → sufficiently deep (experience + intelligence)
{
  const senior = buildLiveAnswerCalibrationSections(12);
  assert(/senior band/i.test(senior), "T2: senior band present");
  assert(/ANTI-THIN \(senior\)/i.test(senior), "T2: senior anti-thin depth");
  assert(/THIS-TURN ANSWER LENGTH/i.test(intel) && /140 words ≈ one minute/i.test(intel), "T2: dynamic length in intelligence");
}

// 3. "Show me code" → code included
{
  assert(/show me code/i.test(intel), "T3: show me code cue");
  assert(/fenced blocks when the candidate must write or run code/i.test(intel), "T3: code fences");
  assert(/INTERVIEW ROUND & ANSWER STRATEGY/i.test(buildLiveAnswerCalibrationSections()), "T3b: round in calibration");
}

// 4. "How would you implement" → implementation details
{
  assert(/how would you implement/i.test(intel), "T4: implement cue");
  const shot = buildScreenshotStreamPrompt({ liveExperienceYears: 8 });
  assert(/When the ask requires runnable code/i.test(shot), "T4: implementation on screen");
}

// 5. Question requiring SQL → SQL included
{
  assert(/SQL/i.test(intel), "T5: SQL as component");
  assert(/write the query/i.test(intel), "T5: write query cue");
  const text = buildStreamPrompt({ liveExperienceYears: 5 });
  assert(/INTERVIEW RESPONSE INTELLIGENCE/i.test(text), "T5: stream prompt includes response intelligence");
}

// 6. Follow-up → only required continuation
{
  assert(/follow-ups continue the same thread and cover only the next slice/i.test(intel), "T6: follow-up slice");
  const user = assembleSolveUserText({
    mode: "dsa",
    questionText: "What about edge cases?",
    conversationContext: "Q: Two sum\nA: I'd use a hash map",
    liveExperience: { years: 6, band: "mid", source: "profile" },
  });
  assert(/Answer ONLY that latest ask/i.test(user), "T6: follow-up user rules");
  assert(!user.includes("INTERACTIVE"), "T6: non-interactive text path");
}

// 7. Same question at different experience levels → maturity/depth changes
{
  const j = buildInteractiveExperienceSystemSection(1);
  const s = buildInteractiveExperienceSystemSection(12);
  assert(j.includes("fundamentals") && s.includes("architecture and design decisions"), "T7: band depth differs");
  assert(j !== s, "T7: sections differ by years");
  const shotJunior = buildScreenshotStreamPrompt({ liveExperienceYears: 1 });
  const shotSenior = buildScreenshotStreamPrompt({ liveExperienceYears: 12 });
  assert(shotJunior !== shotSenior, "T7: screenshot prompts differ by experience");
}

// Non-interactive paths receive intelligence + experience when years passed
{
  const selected = selectSolveSystemPrompt({
    questionText: "Explain CAP theorem",
    liveExperienceYears: 10,
  });
  assert(/Live interview copilot/.test(selected), "T8: compact system for text question");
  assert(/senior/.test(selected) && !/10 years/.test(selected), "T8: compact system has band, not a year count");
  assert(
    buildLiveAnswerCalibrationSections(10, "Explain CAP theorem").includes(
      "INTERVIEW RESPONSE INTELLIGENCE",
    ),
    "T8: intelligence lives in calibration (user mandatory blocks carry round rules)",
  );
}

// Intelligence + round strategy without explicit years (defaults to 5y calibration)
{
  const shot = buildScreenshotStreamPrompt();
  assert(shot.includes("INTERVIEW RESPONSE INTELLIGENCE"), "T9: intelligence without years");
  assert(shot.includes("INTERVIEW ROUND & ANSWER STRATEGY"), "T9: round strategy without years");
  assert(shot.includes("EXPERIENCE-AWARE ANSWER DEPTH"), "T9: default experience block");
  assert(shot.includes("5 years"), "T9: default 5 years when years not passed");
}

console.log("interview-intelligence.verify: all checks passed");

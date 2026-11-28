/**
 * Run: npx tsx src/lib/interview-round-fixtures.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import { buildInterviewRoundStrategySection } from "./interview-round-strategy";
import { buildLiveAnswerCalibrationSections } from "./interview-intelligence";
import { TECHNICAL_INTERVIEW_FIXTURES } from "./interview-round-fixtures";
import { detectSolveInterviewRound } from "./solve-routing";
import { selectSolveSystemPrompt } from "./prompts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

for (const fx of TECHNICAL_INTERVIEW_FIXTURES) {
  assert(
    detectSolveInterviewRound(fx.question) === fx.round,
    `${fx.id}: detect round`,
  );

  // The coding fixtures pin the Product candidate-led opening. An unset company type
  // resolves to Service (one-shot), so the Product flow has to be selected explicitly.
  const user = assembleSolveUserText({
    mode: "auto",
    questionText: fx.question,
    source: "text",
    companyType: fx.round === "coding_dsa" ? "product" : undefined,
  });
  assert(fx.firstTurnMandatory.test(user), `${fx.id}: mandatory block in user text`);
  if (fx.round === "coding_dsa") {
    const service = assembleSolveUserText({
      mode: "auto",
      questionText: fx.question,
      source: "text",
      companyType: "service",
    });
    assert(
      /SERVICE-BASED DIRECT SOLUTION/.test(service) && !fx.firstTurnMandatory.test(service),
      `${fx.id}: service company type gets the one-shot block, not the product opening`,
    );
  }
  if (fx.firstTurnForbidden) {
    assert(!fx.firstTurnForbidden.test(user), `${fx.id}: forbidden snippet absent from user prompt`);
  }

  const focused = buildInterviewRoundStrategySection(fx.question);
  assert(/ACTIVE INFERRED ROUND FOR THIS TURN/i.test(focused), `${fx.id}: focused system strategy`);
  assert(!/--- 3\. CODING \/ DSA ---[\s\S]*--- 5\. SYSTEM DESIGN/i.test(focused), `${fx.id}: not full catalog`);

  const system = selectSolveSystemPrompt({ questionText: fx.question, codeLanguage: "Python" });
  assert(/Live interview copilot/.test(system), `${fx.id}: compact system when question present`);
}

assert(
  /ACTIVE ROUND: infer from the latest question/i.test(buildInterviewRoundStrategySection()),
  "no question → compact router (not full catalog)",
);

assert(
  !/--- 3\. CODING \/ DSA ---/i.test(buildInterviewRoundStrategySection()),
  "no question → not full round catalog",
);

console.log("interview-round-fixtures.verify: all checks passed");

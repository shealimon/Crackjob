/**
 * Per-request dynamic settings reach system + user assembly (not hardcoded in optimize paths).
 * Run: npx tsx src/lib/prompt-dynamic.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import { selectSolveSystemPrompt } from "./prompts";
import { experienceBandForYears } from "./live-experience";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const TINY = "abc";

// Code + output language from client settings → system prompt each request
{
  const sysEnJava = selectSolveSystemPrompt({
    questionText: "Implement two sum",
    codeLanguage: "Java",
    outputLanguage: "English",
  });
  const sysHiCpp = selectSolveSystemPrompt({
    questionText: "Implement two sum",
    codeLanguage: "C++",
    outputLanguage: "Hindi",
  });
  assert(/use Java from Settings/.test(sysEnJava) && !/Speak in Hindi/.test(sysEnJava), "Java + English");
  assert(/use C\+\+ from Settings/.test(sysHiCpp) && /Speak in Hindi/.test(sysHiCpp), "C++ + Hindi output");
}

// Question + round blocks follow the actual question text
{
  const q = "Tell me about a time you handled production pressure.";
  const user = assembleSolveUserText({ mode: "auto", source: "text", questionText: q });
  assert(user.includes(q), "question echoed in user");
  assert(/BEHAVIORAL/.test(user), "round block matches question");
}

// Experience years from session → compact system (user block omitted on text path)
{
  const years = 12;
  const sys = selectSolveSystemPrompt({
    questionText: "Why should we hire you?",
    liveExperienceYears: years,
  });
  const band = experienceBandForYears(years);
  assert(new RegExp(band).test(sys) && !new RegExp(`${years} years`).test(sys), "band in system, year count not spoken");
}

// Fused question + screenshot: code language still dynamic; LeetCode UI ignore in system
{
  const sys = selectSolveSystemPrompt({
    questionText: "Two sum",
    imageBase64: TINY,
    codeLanguage: "Python",
  });
  assert(/use Python from Settings/.test(sys) && /ignore it/.test(sys), "fused turn: settings + screen rule");
}

// Screenshot-only: stream prompt carries client code language
{
  const sys = selectSolveSystemPrompt({
    imageBase64: TINY,
    codeLanguage: "Go",
  });
  assert(/use Go from Settings/.test(sys), "screenshot-only code language");
}

console.log("prompt-dynamic.verify: all checks passed");

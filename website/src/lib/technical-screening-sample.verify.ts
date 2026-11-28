/**
 * Technical screening — prompt wiring + optional live answer shape check.
 * Run: npx tsx src/lib/technical-screening-sample.verify.ts
 * Requires OPENAI_API_KEY in website/.env for live sample (skips if missing).
 */
import "dotenv/config";
import { assembleSolveUserText } from "./ai";
import { selectSolveSystemPrompt } from "./prompts";
import { detectSolveInterviewRound } from "./solve-routing";
import OpenAI from "openai";

function assert(c: unknown, msg: string): asserts c {
  if (!c) throw new Error(msg);
}

const QUESTIONS = [
  "What is the difference between TCP and UDP?",
  "Explain how Redis caching works.",
  "TCP vs UDP",
];

for (const q of QUESTIONS) {
  assert(detectSolveInterviewRound(q) === "technical_screening", `detect: ${q}`);
  const user = assembleSolveUserText({ mode: "auto", questionText: q, source: "text" });
  assert(/TECHNICAL SCREENING — COMPLETE ONE-SHOT ANSWER/i.test(user), `mandatory block: ${q}`);
  assert(/THIS-TURN OUTPUT CAP[\s\S]*Technical screening/i.test(user), `output cap: ${q}`);
  assert(user.includes("precise behaviour"), `correctness bar for: ${q}`);
  if (/difference|vs/i.test(q)) {
    assert(user.includes("core difference"), `pair shape for: ${q}`);
  } else {
    assert(/Concept:|how it works/i.test(user), `concept shape for: ${q}`);
  }
}

const apiKey = process.env.OPENAI_API_KEY?.trim();
if (!apiKey) {
  console.log("technical-screening-sample.verify: wiring OK (no OPENAI_API_KEY — skipped live sample)");
  process.exit(0);
}

const sampleQ = QUESTIONS[0]!;
const system = selectSolveSystemPrompt({
  questionText: sampleQ,
  codeLanguage: "Python",
  liveExperienceYears: 5,
});
const user = assembleSolveUserText({
  mode: "auto",
  questionText: sampleQ,
  source: "text",
  liveExperience: { years: 5, band: "mid", source: "profile" },
});

async function runLiveSample(): Promise<void> {
  const client = new OpenAI({ apiKey: apiKey! });
  const model =
    process.env.OPENAI_SOL_MODEL?.trim() ||
    process.env.OPENAI_FAST_MODEL?.trim() ||
    "gpt-6-luna";

  const reasoningModel = /gpt-(5|6)/i.test(model);
  const completion = await client.chat.completions.create({
    model,
    ...(reasoningModel ? { reasoning_effort: "low" as const } : { temperature: 0.2 }),
    max_completion_tokens: 900,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });

  const answer = completion.choices[0]?.message?.content?.trim() || "";
  assert(answer.length > 200, "live sample: answer not too thin");

  const lower = answer.toLowerCase();
  const signals = {
    directOrComparison:
      /\b(tcp|udp)\b/i.test(answer) && (/\bdiffer/i.test(answer) || /\bwhereas\b/i.test(lower)),
    mechanism: /\b(connection|reliable|packet|handshake|order|datagram|stream)/i.test(answer),
    usage: /\b(use|when|application|choose|pick|production|api|video|dns)/i.test(lower),
    tradeoff: /\b(trade[- ]off|however|limitation|overhead|slower|faster|less reliable|more reliable)/i.test(
      lower,
    ),
  };

  const hit = Object.values(signals).filter(Boolean).length;
  assert(hit >= 3, `live sample: expected ≥3 substance signals, got ${hit}\n---\n${answer.slice(0, 1200)}`);

  console.log("technical-screening-sample.verify: wiring + live sample passed");
  console.log("--- sample answer (first ~600 chars) ---");
  console.log(answer.slice(0, 600));
}

void runLiveSample().catch((e) => {
  console.error(e);
  process.exit(1);
});

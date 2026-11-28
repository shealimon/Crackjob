/**
 * Fair HR prompt builder.
 *
 * Both models receive the identical system and user messages:
 * production voice system prompt + production user assembly, with interview
 * modules stamped using a neutral model key (no Luna or Haiku adapter).
 * Questions that production routes outside hr_screening are retargeted to the
 * HR screening instructions so this benchmark measures that round only.
 * Conversation history is empty for every question.
 */
import { createHash } from "node:crypto";
import type OpenAI from "openai";
import { assembleSolveUserText, type SolveOptions } from "../../src/lib/ai";
import { selectSolveSystemPrompt } from "../../src/lib/prompts";
import { buildAnswerLengthUserBlock, classifyAnswerLength, type AnswerLengthTarget } from "../../src/lib/answer-length";
import { applyModelPromptModules } from "../../src/lib/interview-prompt-composition";
import { experienceBandForYears, resolveCandidateExperience } from "../../src/lib/live-experience";
import { getAnswerMaxTokens, detectSolveInterviewRound, type SolveInterviewRound } from "../../src/lib/solve-routing";
import { CANDIDATE_RESUME } from "../../tests/answer-quality/fixtures";
import type { HrBenchmarkQuestion } from "./questions";

const NEUTRAL_MODEL_KEY = "shared-hr-benchmark";

const DIRECT_ANSWER_TURN_OUTPUT_CAP = `THIS-TURN OUTPUT CAP (DIRECT ANSWER round): Complete speakable answer for THIS question in one reply — jitna pucha utna. Stay inside THIS-TURN ANSWER LENGTH above (spoken only). If a DIRECT-ANSWER ILLUSTRATIVE EXAMPLE block is present, put the fence after the spoken answer — the example does not count toward that length. Brief assumptions OK; do NOT defer the main answer to follow-ups.`;

const HR_FULL_RESPONSE_OUTPUT_CAP = `THIS-TURN OUTPUT CAP (HR screening): Stay inside THIS-TURN ANSWER LENGTH (logistics short, intro/experience longer). Stop when answered. No bullet lists unless they asked.`;

export type BuiltHrPrompt = {
  questionId: string;
  question: string;
  productionRound: SolveInterviewRound;
  promptRound: "hr_screening";
  retargetedToHr: boolean;
  maxOutputTokens: number;
  lengthTarget: AnswerLengthTarget;
  systemPrompt: string;
  userPrompt: string;
  promptSha256: string;
  messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[];
};

function candidateExperience() {
  const resolved = resolveCandidateExperience({ resumeText: CANDIDATE_RESUME });
  if (resolved.source === "unknown" || resolved.years == null || resolved.band == null) {
    return { years: 8, band: experienceBandForYears(8), source: "resume_explicit" as const };
  }
  return resolved;
}

export function sharedSolveOptions(question: string): SolveOptions {
  return {
    mode: "auto",
    source: "voice",
    questionText: question,
    extraContext: CANDIDATE_RESUME,
    outputLanguage: "English",
    codeLanguage: "Python",
    databaseLanguage: "PostgreSQL",
    companyType: "service",
    liveExperience: candidateExperience(),
  };
}

/**
 * Keep resume, profile, and the question. When production would use another
 * round, swap in the HR screening scope tail from a known HR question and
 * replace only the length block so this ask gets its own spoken target.
 */
function userPromptForHr(question: string): { text: string; productionRound: SolveInterviewRound; retargeted: boolean } {
  const productionRound = detectSolveInterviewRound(question);
  const assembled = assembleSolveUserText(sharedSolveOptions(question));
  if (productionRound === "hr_screening") {
    return { text: assembled, productionRound, retargeted: false };
  }
  const marker = "⚠️ ANSWER SCOPE";
  const scopeAt = assembled.indexOf(marker);
  if (scopeAt < 0) throw new Error(`Missing ANSWER SCOPE for: ${question}`);
  const reference = assembleSolveUserText(sharedSolveOptions("What is your notice period?"));
  const refAt = reference.indexOf(marker);
  if (refAt < 0) throw new Error("Reference HR prompt is missing ANSWER SCOPE");
  const experience = candidateExperience();
  const length = buildAnswerLengthUserBlock({
    round: "hr_screening",
    question,
    experienceBand: experience.band,
    experienceYears: experience.years,
  });
  let tail = reference.slice(refAt);
  const replaced = tail.replace(
    /THIS-TURN ANSWER LENGTH \(dynamic guideline[\s\S]*?(?=\n\nHR \/ RECRUITER SCREENING)/,
    length,
  );
  if (replaced === tail) throw new Error(`Could not retarget HR length for: ${question}`);
  tail = replaced;
  if (!tail.includes(DIRECT_ANSWER_TURN_OUTPUT_CAP) || !tail.includes(HR_FULL_RESPONSE_OUTPUT_CAP)) {
    throw new Error(`Retargeted HR tail is incomplete for: ${question}`);
  }
  return { text: `${assembled.slice(0, scopeAt).trimEnd()}\n\n${tail}`, productionRound, retargeted: true };
}

export function sharedMaxOutputTokens(): number {
  return getAnswerMaxTokens(
    { source: "voice", questionText: "Tell me about yourself." },
    "Tell me about yourself.",
  );
}

export function buildSharedHrPrompt(q: HrBenchmarkQuestion): BuiltHrPrompt {
  const experience = candidateExperience();
  const { text: userPrompt, productionRound, retargeted } = userPromptForHr(q.question);
  const baseSystem = selectSolveSystemPrompt({
    interactiveHandsOn: false,
    voiceOnlyFast: true,
    liveExperienceYears: experience.years,
    questionText: q.question,
    extraContext: CANDIDATE_RESUME,
    outputLanguage: "English",
    codeLanguage: "Python",
    databaseLanguage: "PostgreSQL",
  });
  const messages = applyModelPromptModules(
    [
      { role: "system" as const, content: baseSystem },
      { role: "user" as const, content: userPrompt },
    ],
    NEUTRAL_MODEL_KEY,
    { question: q.question, round: "hr_screening", companyType: "service" },
  );
  const systemPrompt = typeof messages[0]?.content === "string" ? messages[0].content : baseSystem;
  const promptSha256 = createHash("sha256").update(systemPrompt).update("\n---\n").update(userPrompt).digest("hex");
  return {
    questionId: q.id,
    question: q.question,
    productionRound,
    promptRound: "hr_screening",
    retargetedToHr: retargeted,
    maxOutputTokens: sharedMaxOutputTokens(),
    lengthTarget: classifyAnswerLength({
      round: "hr_screening",
      question: q.question,
      experienceBand: experience.band,
      experienceYears: experience.years,
    }),
    systemPrompt,
    userPrompt,
    promptSha256,
    messages,
  };
}

/**
 * Builds the production project_deep_dive prompt for both models.
 * System and user text come from assembleSolveUserText + selectSolveSystemPrompt.
 * A neutral model key keeps the Luna and Haiku adapters out, so both models
 * see the same words. Questions that do not route to project_deep_dive throw.
 */
import { createHash } from "node:crypto";
import type OpenAI from "openai";
import { assembleSolveUserText, type SolveOptions } from "../../src/lib/ai";
import { selectSolveSystemPrompt } from "../../src/lib/prompts";
import { classifyAnswerLength, type AnswerLengthTarget } from "../../src/lib/answer-length";
import { applyModelPromptModules } from "../../src/lib/interview-prompt-composition";
import { experienceBandForYears, resolveCandidateExperience } from "../../src/lib/live-experience";
import {
  detectSolveInterviewRound,
  getAnswerMaxTokens,
  resolveEffectiveSolveInterviewRound,
  type SolveInterviewRound,
} from "../../src/lib/solve-routing";
import type { ProjectBenchmarkQuestion } from "../../src/lib/project-deep-dive-benchmark-questions";
import { PRODUCT_PROFILE } from "./profile";

const NEUTRAL_MODEL_KEY = "shared-project-benchmark";

export type BuiltProjectPrompt = {
  questionId: string;
  question: string;
  core: boolean;
  parentId?: string;
  productionRound: SolveInterviewRound;
  effectiveRound: SolveInterviewRound;
  maxOutputTokens: number;
  lengthTarget: AnswerLengthTarget;
  systemPrompt: string;
  userPrompt: string;
  promptSha256: string;
  messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[];
};

function candidateExperience() {
  const resolved = resolveCandidateExperience({ resumeText: PRODUCT_PROFILE });
  if (resolved.source === "unknown" || resolved.years == null || resolved.band == null) {
    return { years: 8, band: experienceBandForYears(8), source: "resume_explicit" as const };
  }
  return resolved;
}

export function sharedSolveOptions(question: string, conversationContext?: string): SolveOptions {
  return {
    mode: "auto",
    source: "voice",
    questionText: question,
    extraContext: PRODUCT_PROFILE,
    conversationContext,
    outputLanguage: "English",
    codeLanguage: "Python",
    databaseLanguage: "PostgreSQL",
    companyType: "service",
    liveExperience: candidateExperience(),
  };
}

export function buildProjectPrompt(
  q: ProjectBenchmarkQuestion,
  conversationContext?: string,
): BuiltProjectPrompt {
  const experience = candidateExperience();
  const options = sharedSolveOptions(q.question, conversationContext);
  const productionRound = detectSolveInterviewRound(q.question);
  const effectiveRound = resolveEffectiveSolveInterviewRound(q.question, conversationContext);
  if (effectiveRound !== "project_deep_dive") {
    throw new Error(
      `${q.id} effective round is ${effectiveRound} (context-free ${productionRound}), not project_deep_dive`,
    );
  }
  const userPrompt = assembleSolveUserText(options);
  if (!userPrompt.includes("Ledgerly Payouts") && !userPrompt.includes("Ledgerly Payments")) {
    throw new Error(`${q.id} prompt is missing the synthetic product profile`);
  }
  if (!/PROJECT|project deep dive/i.test(userPrompt)) {
    throw new Error(`${q.id} prompt is missing the project deep-dive block`);
  }
  const baseSystem = selectSolveSystemPrompt({
    interactiveHandsOn: false,
    voiceOnlyFast: true,
    liveExperienceYears: experience.years,
    questionText: q.question,
    extraContext: PRODUCT_PROFILE,
    conversationContext,
    outputLanguage: "English",
    codeLanguage: "Python",
    databaseLanguage: "PostgreSQL",
    companyType: "service",
  });
  const messages = applyModelPromptModules(
    [
      { role: "system" as const, content: baseSystem },
      { role: "user" as const, content: userPrompt },
    ],
    NEUTRAL_MODEL_KEY,
    { question: q.question, round: "project_deep_dive", companyType: "service" },
  );
  const systemPrompt = typeof messages[0]?.content === "string" ? messages[0].content : baseSystem;
  const promptSha256 = createHash("sha256")
    .update(systemPrompt)
    .update("\n---\n")
    .update(userPrompt)
    .digest("hex");
  return {
    questionId: q.id,
    question: q.question,
    core: q.core,
    parentId: q.parentId,
    productionRound,
    effectiveRound,
    maxOutputTokens: getAnswerMaxTokens(options, q.question),
    lengthTarget: classifyAnswerLength({
      round: "project_deep_dive",
      question: q.question,
      conversationContext,
      experienceBand: experience.band,
      experienceYears: experience.years,
    }),
    systemPrompt,
    userPrompt,
    promptSha256,
    messages,
  };
}

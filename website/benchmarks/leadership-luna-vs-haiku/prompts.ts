/**
 * Production leadership prompt for the benchmark.
 * Generation itself goes through runSolveWithForcedModel.
 * This builder is the same assembly that entry point uses, so a dry run can
 * show the round, the profile, and the length target before any model call.
 */
import { createHash } from "node:crypto";
import type OpenAI from "openai";
import { assembleSolveUserText, type SolveOptions } from "../../src/lib/ai";
import { classifyAnswerLength, modelOutputTokenBudget, type AnswerLengthTarget } from "../../src/lib/answer-length";
import { selectSolveSystemPrompt } from "../../src/lib/prompts";
import { applyModelPromptModules } from "../../src/lib/interview-prompt-composition";
import { experienceBandForYears, resolveCandidateExperience } from "../../src/lib/live-experience";
import {
  detectSolveInterviewRound,
  getAnswerMaxTokens,
  resolveEffectiveSolveInterviewRound,
  type SolveInterviewRound,
} from "../../src/lib/solve-routing";
import type { LeadershipBenchmarkQuestion } from "../../src/lib/leadership-benchmark-questions";
import { LEADERSHIP_PROFILE } from "./profile";

export type BuiltLeadershipPrompt = {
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
  profileMarker: string;
};

export function candidateExperience(resumeText: string) {
  const resolved = resolveCandidateExperience({ resumeText });
  if (resolved.source === "unknown" || resolved.years == null || resolved.band == null) {
    return { years: 8, band: experienceBandForYears(8), source: "resume_explicit" as const };
  }
  return resolved;
}

export function sharedSolveOptions(
  question: string,
  resumeText = LEADERSHIP_PROFILE,
  conversationContext?: string,
): SolveOptions {
  return {
    mode: "auto",
    source: "voice",
    questionText: question,
    extraContext: resumeText,
    conversationContext,
    outputLanguage: "English",
    codeLanguage: "Python",
    databaseLanguage: "PostgreSQL",
    companyType: "service",
    liveExperience: candidateExperience(resumeText),
  };
}

function profileMarker(resumeText: string): string {
  const line = resumeText.split("\n").map((row) => row.trim()).find((row) => row && !row.startsWith("SUMMARY"));
  return line || "profile";
}

export function buildLeadershipPrompt(
  q: LeadershipBenchmarkQuestion,
  conversationContext?: string,
  resumeText = LEADERSHIP_PROFILE,
  modelId = "gpt-6-luna",
): BuiltLeadershipPrompt {
  const experience = candidateExperience(resumeText);
  const options = sharedSolveOptions(q.question, resumeText, conversationContext);
  const productionRound = detectSolveInterviewRound(q.question);
  const effectiveRound = resolveEffectiveSolveInterviewRound(q.question, conversationContext);
  if (effectiveRound !== "leadership") {
    throw new Error(
      `${q.id} effective round is ${effectiveRound} (context-free ${productionRound}), not leadership`,
    );
  }
  const userPrompt = assembleSolveUserText(options);
  const marker = profileMarker(resumeText);
  if (!userPrompt.includes(marker.split("|")[0]!.trim())) {
    throw new Error(`${q.id} prompt is missing the synthetic profile`);
  }
  if (!/LEADERSHIP/i.test(userPrompt)) {
    throw new Error(`${q.id} prompt is missing the leadership block`);
  }
  const baseSystem = selectSolveSystemPrompt({
    voiceOnlyFast: true,
    liveExperienceYears: experience.years,
    questionText: q.question,
    extraContext: resumeText,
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
    modelId,
    { question: q.question, round: "leadership", companyType: "service" },
  );
  const systemPrompt = typeof messages[0]?.content === "string" ? messages[0].content : baseSystem;
  const baseMax = getAnswerMaxTokens(options, q.question);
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
    maxOutputTokens: modelOutputTokenBudget(modelId, baseMax, {
      round: "leadership",
      question: q.question,
      conversationContext,
    }),
    lengthTarget: classifyAnswerLength({
      round: "leadership",
      question: q.question,
      conversationContext,
      experienceBand: experience.band,
      experienceYears: experience.years,
    }),
    systemPrompt,
    userPrompt,
    promptSha256,
    messages,
    profileMarker: marker,
  };
}

/**
 * Production-compatible prompt builder for fair Luna vs Haiku comparison.
 *
 * Uses the EXACT production prompt pipeline from Crackjob:
 * - selectSolveSystemPrompt() (voice/text compact system prompt)
 * - assembleSolveUserText() (all mandatory technical_screening / sql_database blocks,
 *   THIS-TURN ANSWER LENGTH, DIRECT-ANSWER ILLUSTRATIVE EXAMPLE, CODE/DB LANGUAGE)
 * - applyModelPromptModules() with a neutral model key so COMMON_CORE, roundPromptFor(),
 *   and responseModeBlock() are applied identically to BOTH Luna and Haiku (without
 *   divergent per-model adapters or Haiku-only token truncation).
 */
import type OpenAI from "openai";
import { assembleSolveUserText, type SolveOptions } from "../../src/lib/ai";
import { classifyAnswerLength, type AnswerLengthTarget } from "../../src/lib/answer-length";
import { shouldAttachDirectAnswerExample } from "../../src/lib/direct-answer-example";
import { applyModelPromptModules } from "../../src/lib/interview-prompt-composition";
import { selectSolveSystemPrompt } from "../../src/lib/prompts";
import {
  getAnswerMaxTokens,
  resolveEffectiveSolveInterviewRound,
  type SolveInterviewRound,
} from "../../src/lib/solve-routing";
import type { BenchmarkConfig } from "./config";
import type { BenchmarkQuestion } from "./dataset";

export type BuiltBenchmarkPrompt = {
  questionId: string;
  detectedRound: SolveInterviewRound;
  codeLanguage: string;
  databaseLanguage: string;
  maxOutputTokens: number;
  exampleFenceRequired: boolean;
  lengthTarget: AnswerLengthTarget;
  systemPrompt: string;
  userPrompt: string;
  messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[];
};

function codeLanguageForQuestion(q: BenchmarkQuestion): string {
  switch (q.language) {
    case "Python":
    case "Java":
    case "C#":
    case "JavaScript":
    case "TypeScript":
    case "PHP":
    case "Go":
    case "C++":
      return q.language;
    case "SQL":
      return "Python";
    default:
      return "Python";
  }
}

export function buildSharedBenchmarkPrompt(
  q: BenchmarkQuestion,
  cfg: BenchmarkConfig,
): BuiltBenchmarkPrompt {
  const codeLanguage = codeLanguageForQuestion(q);
  const databaseLanguage = "PostgreSQL";
  const detectedRound = resolveEffectiveSolveInterviewRound(q.question);

  const solveOptions: SolveOptions = {
    mode: "auto",
    source: "voice",
    questionText: q.question,
    outputLanguage: "English",
    codeLanguage,
    databaseLanguage,
    liveExperience: {
      years: cfg.candidateYears,
      band: cfg.candidateBand,
      source: "profile",
    },
  };

  const baseSystem = selectSolveSystemPrompt({
    interactiveHandsOn: false,
    voiceOnlyFast: true,
    liveExperienceYears: cfg.candidateYears,
    questionText: q.question,
    outputLanguage: "English",
    codeLanguage,
    databaseLanguage,
  });

  const userPrompt = assembleSolveUserText(solveOptions);
  const maxOutputTokens = getAnswerMaxTokens(solveOptions, q.question);
  const exampleFenceRequired = shouldAttachDirectAnswerExample(detectedRound, q.question);
  const lengthTarget = classifyAnswerLength({
    round: detectedRound,
    question: q.question,
    experienceBand: cfg.candidateBand,
    experienceYears: cfg.candidateYears,
  });

  // Neutral model key ("shared-benchmark") gives both models the EXACT same
  // COMMON_CORE + roundPromptFor(round) + responseModeBlock(...) with zero model-adapter bias.
  const messages = applyModelPromptModules(
    [
      { role: "system" as const, content: baseSystem },
      { role: "user" as const, content: userPrompt },
    ],
    "shared-benchmark",
    {
      question: q.question,
      round: detectedRound,
    },
  );

  const systemPrompt =
    typeof messages[0]?.content === "string" ? messages[0].content : baseSystem;

  return {
    questionId: q.id,
    detectedRound,
    codeLanguage,
    databaseLanguage,
    maxOutputTokens,
    exampleFenceRequired,
    lengthTarget,
    systemPrompt,
    userPrompt,
    messages,
  };
}

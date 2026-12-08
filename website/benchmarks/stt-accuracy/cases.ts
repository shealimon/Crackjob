/**
 * Builds the list of benchmark cases: which audio, which reference, which
 * condition. A case id is stable between runs, so a baseline and a re-run can
 * be compared case by case.
 */
import {
  HINGLISH_QUESTIONS,
  QUESTIONS,
  hasNumbers,
  hasSpecialCharacters,
  lengthBucket,
  wordCount,
  type BenchQuestion,
  type Critical,
  type LengthBucket,
} from "./dataset";
import { ENVIRONMENT_CONDITIONS, type ConditionId } from "./conditions";
import type { HumanClip } from "./human";
import { clipPath } from "./tts";
import { INDIAN_VOICES, voicesForQuestion, type AccentGroup, type Voice } from "./voices";

export type CaseSet = "interview" | "hinglish" | "human" | "conditions";

export type BenchCase = {
  id: string;
  set: CaseSet;
  questionId: string | null;
  reference: string;
  /** Text given to the TTS engine (AI voices only). */
  spoken: string | null;
  critical: Critical[];
  category: string;
  bucket: LengthBucket;
  wordCount: number;
  hasSpecialCharacters: boolean;
  hasNumbers: boolean;
  speakerType: "AI" | "Human";
  voiceId: string;
  accentGroup: AccentGroup;
  accent: string;
  accentSource: "native" | "instructed" | "recorded";
  gender: string;
  style: string;
  pace: string;
  condition: ConditionId;
  /** Clean 48 kHz mono clip. */
  clip: string;
  /** Hesitation sounds are not scored (spontaneous human speech). */
  dropFillers: boolean;
  source: string;
};

function aiCase(set: CaseSet, question: BenchQuestion, voice: Voice, condition: ConditionId): BenchCase {
  const spoken = question.spoken ?? question.reference;
  const words = wordCount(question.reference);
  return {
    id: `${question.id}|${voice.id}|${condition}`,
    set,
    questionId: question.id,
    reference: question.reference,
    spoken,
    critical: question.critical,
    category: set === "hinglish" ? "hinglish" : question.category,
    bucket: lengthBucket(words),
    wordCount: words,
    hasSpecialCharacters: hasSpecialCharacters(question),
    hasNumbers: hasNumbers(question),
    speakerType: "AI",
    voiceId: voice.id,
    accentGroup: voice.accentGroup,
    accent: voice.accent,
    accentSource: voice.accentSource,
    gender: voice.gender,
    style: voice.style,
    pace: voice.pace,
    condition,
    clip: clipPath(voice, spoken),
    dropFillers: false,
    source: voice.engine === "aura" ? `Deepgram ${voice.model}` : voice.engine === "openai" ? `OpenAI ${voice.model} (${voice.preset})` : `Windows ${voice.model}`,
  };
}

export function interviewCases(): BenchCase[] {
  const out: BenchCase[] = [];
  QUESTIONS.forEach((question, index) => {
    for (const voice of voicesForQuestion(index)) out.push(aiCase("interview", question, voice, "clean"));
  });
  return out;
}

export function hinglishCases(): BenchCase[] {
  const out: BenchCase[] = [];
  HINGLISH_QUESTIONS.forEach((question, index) => {
    for (let k = 0; k < 4; k += 1) {
      out.push(aiCase("hinglish", question, INDIAN_VOICES[(index * 3 + k * 2) % 10]!, "clean"));
    }
  });
  return out;
}

export function humanCases(clips: HumanClip[]): BenchCase[] {
  return clips.map((clip) => {
    const words = wordCount(clip.reference);
    return {
      id: `${clip.id}|human|clean`,
      set: "human" as const,
      questionId: null,
      reference: clip.reference,
      spoken: null,
      critical: [],
      category: clip.speech === "conversational" ? "human_conversational" : "human_read",
      bucket: lengthBucket(words),
      wordCount: words,
      hasSpecialCharacters: false,
      hasNumbers: /\d/.test(clip.reference),
      speakerType: "Human" as const,
      voiceId: clip.speakerId,
      accentGroup: clip.accentGroup,
      accent: clip.accent,
      accentSource: "recorded" as const,
      gender: clip.gender,
      style: clip.speech,
      pace: "normal",
      condition: "clean" as const,
      clip: clip.wav,
      dropFillers: true,
      source: `${clip.dataset} (${clip.license})`,
    };
  });
}

/**
 * Environment conditions run on a fixed sample of the clean interview cases:
 * every length bucket, half of them Indian voices. Each sampled clip is run
 * under every condition, so a condition is always compared with the same clips.
 */
export function conditionCases(base: BenchCase[], perBucket: Record<LengthBucket, number>): BenchCase[] {
  const picked: BenchCase[] = [];
  for (const bucket of Object.keys(perBucket) as LengthBucket[]) {
    const pool = base.filter((item) => item.bucket === bucket && item.style === "natural");
    const indian = pool.filter((item) => item.accentGroup === "indian");
    const rest = pool.filter((item) => item.accentGroup !== "indian");
    const usedQuestions = new Set<string>();
    const take = (list: BenchCase[], step: number) => {
      for (let i = 0; i < list.length; i += step) {
        const item = list[i]!;
        if (usedQuestions.has(item.questionId ?? "")) continue;
        usedQuestions.add(item.questionId ?? "");
        return item;
      }
      return list.find((item) => !picked.includes(item)) ?? null;
    };
    for (let n = 0; n < perBucket[bucket]; n += 1) {
      const source = n % 2 === 0 ? indian : rest;
      const offset = Math.floor((n * source.length) / Math.max(1, perBucket[bucket]));
      const item = take(source.slice(offset).concat(source.slice(0, offset)), 1);
      if (item && !picked.includes(item)) picked.push(item);
    }
  }
  const out: BenchCase[] = [];
  for (const item of picked) {
    for (const condition of ENVIRONMENT_CONDITIONS) {
      out.push({ ...item, id: `${item.questionId}|${item.voiceId}|${condition}`, set: "conditions", condition });
    }
  }
  return out;
}

export const CONDITION_SAMPLE: Record<LengthBucket, number> = {
  very_short: 5,
  short: 10,
  medium: 8,
  long: 6,
  very_long: 4,
  extended: 3,
};

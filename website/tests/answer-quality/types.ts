import type { DeterministicReport, LengthBand } from "./checks";
import type { JudgeResult } from "./judge";
import type { Verdict } from "./score";

export type Variant = "with-resume" | "no-resume";

export type AnswerRecord = {
  key: string;
  id: string;
  variant: Variant;
  rep: number;
  ok: boolean;
  answer: string;
  rawText: string;
  error?: string;
  model?: string;
  taskCategory?: string;
  detectedRound: string;
  /** Whether the resume actually reached the generator (absent on pre-fix runs). */
  resumeGiven?: boolean;
  routingOk: boolean;
  band: LengthBand | null;
  wpm: number;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  ttftMs: number | null;
  totalMs: number;
  source: string;
  ts: string;
};

export type JudgmentRecord = {
  key: string;
  id: string;
  variant: Variant;
  rep: number;
  deterministic: DeterministicReport;
  /** Whether the judge was shown the resume (absent on pre-fix runs). */
  judgeSawResume?: boolean;
  judge: JudgeResult | null;
  judgeError?: string;
  score: number | null;
  rawScore: number | null;
  verdict: Verdict | null;
  gated: string[];
  manualReview: string[];
  ts: string;
};

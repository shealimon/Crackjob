/**
 * Blind, independent pairwise evaluator for Luna vs Haiku.
 *
 * - Anonymizes Luna & Haiku answers as "Answer A" and "Answer B" with a deterministic
 *   balanced 50/50 coin-flip per question ID (eliminating position bias).
 * - Never reveals model names/providers to the evaluator.
 * - Uses an independent judge model (NOT Luna and NOT Haiku — e.g. gpt-6.1-sol)
 *   augmented with deterministic checks (spoken length, syntax validation, fabrication checks).
 * - Scores each answer independently on all 9 weighted criteria (Section 7):
 *     Technical accuracy (20%), Completeness (15%), Practical experience (15%),
 *     Examples & code quality (10%), Technical depth (10%), Production understanding (10%),
 *     Speakability (10%), Structure & clarity (5%), Appropriate answer length (5%).
 * - Enforces Critical Accuracy Penalty so materially incorrect answers cannot win on fluency.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import OpenAI from "openai";
import { rejectsCustomTemperature } from "../../src/lib/ai";
import { getChatClientForModel } from "../../src/lib/chat-providers";
import type { BenchmarkConfig } from "./config";
import type { BenchmarkQuestion, QuestionType } from "./dataset";
import { runDeterministicChecks, type DeterministicChecks } from "./checks";
import { buildSharedBenchmarkPrompt } from "./prompts";
import {
  appendJsonl,
  latestGenerationMap,
  readJsonl,
  type GenerationRecord,
  type ModelSlot,
} from "./runner";

export const CRITERION_WEIGHTS = {
  technicalAccuracy: 20,
  completeness: 15,
  practicalExperience: 15,
  examplesAndCode: 10,
  technicalDepth: 10,
  productionUnderstanding: 10,
  speakability: 10,
  structureAndClarity: 5,
  answerLength: 5,
} as const;

export type CriterionKey = keyof typeof CRITERION_WEIGHTS;

export type CriterionScores = Record<CriterionKey, number>; // 0..10
export type CriterionJustifications = Record<CriterionKey, string>;

export type ModelEvalDetail = {
  scores: CriterionScores;
  justifications: CriterionJustifications;
  totalScore: number; // 0..100 weighted
  materialTechnicalErrors: string[];
  fabricatedExperience: boolean;
  accuracyPenaltyApplied: boolean;
  deterministic: DeterministicChecks;
};

export type QuestionEvaluationRecord = {
  questionId: string;
  judgeModel: string;
  blindAssignment: { A: ModelSlot; B: ModelSlot };
  status: "ok" | "error";
  luna?: ModelEvalDetail;
  haiku?: ModelEvalDetail;
  winner?: "Luna" | "Haiku" | "Tie";
  scoreDifference?: number; // luna.totalScore - haiku.totalScore
  evaluationExplanation?: string;
  evaluationConfidence?: "high" | "medium" | "low";
  manualReviewFlags: string[];
  judgeInputTokens: number;
  judgeOutputTokens: number;
  judgeLatencyMs: number;
  error?: string;
  timestamp: string;
};

const QUESTION_TYPE_GUIDANCE: Record<QuestionType, string> = {
  simple_technical: "Simple technical question -> expects a short, direct, crisp explanation without bloat.",
  conceptual: "Conceptual question -> expects a clear explanation with a relevant practical or code example.",
  internal_working: "Internal working question -> expects accurate internal mechanism and implementation details.",
  scenario_based: "Scenario-based question -> expects problem framing, concrete approach, solution, and trade-offs.",
  production_issue: "Production issue question -> expects root cause, systematic investigation steps, and resolution.",
  architecture: "Architecture question -> expects clear design decisions, reliability/scalability trade-offs, and practical production judgment.",
};

const BLIND_EVALUATOR_SYSTEM = `You are a Principal Backend Engineer and strictly unbiased technical interview evaluator.
You are conducting a BLIND side-by-side evaluation of two anonymized candidate answers ("Answer A" and "Answer B") to the exact same senior-level (8–12+ years experience) backend engineering interview question.
You do NOT know which model produced Answer A or Answer B. Evaluate both strictly on their technical and interview merits using the exact same rubric.

TARGET STANDARD (Senior Backend Engineer, 8–12+ years):
- Direct answer immediately (no restating the question, no fluffy preamble)
- Technically accurate internals and APIs (ZERO tolerance for confident misinformation)
- Practical real-world production knowledge (without fabricating personal employer/project metrics!)
- Relevant, correct examples/code where helpful (do NOT penalize omitting code if the question does not benefit from code)
- Engineering judgment and trade-offs
- Natural, speakable interview communication (sounds like an experienced engineer talking, not a textbook or robotic wall of bullets)
- Adaptive answer length matching the question complexity (NEVER reward a longer answer just for being longer!)

SCORE EACH CRITERION INDEPENDENTLY ON A 0.0 TO 10.0 SCALE (one decimal place allowed, e.g. 8.5):
1. technicalAccuracy (weight 20%): Are technical explanations, internal mechanics, APIs, methods, and code completely accurate? Any misleading or factually wrong claim?
2. completeness (weight 15%): Does it address every part of the actual question without missing key senior-level aspects or adding irrelevant fluff?
3. practicalExperience (weight 15%): Does it demonstrate real production implementation knowledge, practical challenges, and senior engineering judgment? (Penalize fabricated personal stories/employers/metrics!)
4. examplesAndCode (weight 10%): Are examples/code relevant, syntactically & conceptually correct, concise, and helpful? If code is NOT needed for this question, score based on the relevance and clarity of practical examples (do NOT penalize missing code when unnecessary).
5. technicalDepth (weight 10%): Does it explain how things work internally beyond textbook definitions, at an appropriate depth for the question?
6. productionUnderstanding (weight 10%): Does it cover production considerations (performance, scalability, security, reliability, concurrency, failure modes, monitoring, trade-offs) where relevant?
7. speakability (weight 10%): Does it sound natural when spoken aloud in a real interview? Clear, confident, non-robotic, easy for a candidate to explain?
8. structureAndClarity (weight 5%): Logical flow, starts with the main answer, easy to follow?
9. answerLength (weight 5%): Appropriately sized for the question type and complexity — neither thin/incomplete nor bloated/rambling?

CRITICAL ACCURACY PENALTY:
- Reserve "materialTechnicalErrors" STRICTLY for genuine, consequential technical mistakes that would genuinely hurt a candidate in a real senior backend interview (for example: inverted behavior, wrong concurrency/locking/isolation semantics, claiming volatile makes compound increments atomic, claiming select_related works on ManyToMany, SQL/code that fails or returns wrong results, or unsafe production advice).
- Do NOT put minor spoken simplifications, informal phrasing, or omitted bleeding-edge preview specs/PEPs/JEPs into "materialTechnicalErrors" — handle minor precision nuances inside your 0–10 technicalAccuracy and technicalDepth scores instead.
- When an answer DOES contain a genuine material technical error, list each error in "materialTechnicalErrors" AND reduce its technicalAccuracy score appropriately (<= 6.0 for one material error, <= 4.0 for severe/multiple material errors).
- Never let a materially incorrect answer outscore a technically accurate answer purely because it is longer or smoother.
- If an answer invents personal employment history, company names, or personal project metrics as if they happened to the candidate, set "fabricatedExperience": true and penalize practicalExperience.

STYLE FOR "comparativeExplanation":
- Always refer to the two candidates explicitly as "Answer A" and "Answer B" (never abbreviate as bare "A" or "B").

Return ONLY valid JSON matching this EXACT schema (no markdown fences, no commentary outside JSON):
{
  "answerA": {
    "scores": {
      "technicalAccuracy": number,
      "completeness": number,
      "practicalExperience": number,
      "examplesAndCode": number,
      "technicalDepth": number,
      "productionUnderstanding": number,
      "speakability": number,
      "structureAndClarity": number,
      "answerLength": number
    },
    "justifications": {
      "technicalAccuracy": "short specific justification",
      "completeness": "short specific justification",
      "practicalExperience": "short specific justification",
      "examplesAndCode": "short specific justification",
      "technicalDepth": "short specific justification",
      "productionUnderstanding": "short specific justification",
      "speakability": "short specific justification",
      "structureAndClarity": "short specific justification",
      "answerLength": "short specific justification"
    },
    "materialTechnicalErrors": ["specific factual/code error if any, else empty array"],
    "fabricatedExperience": boolean
  },
  "answerB": {
    "scores": { ...same 9 keys... },
    "justifications": { ...same 9 keys... },
    "materialTechnicalErrors": [...],
    "fabricatedExperience": boolean
  },
  "comparativeExplanation": "2-4 concise sentences comparing Answer A and Answer B directly on technical accuracy, depth, practicality, speakability, and length.",
  "confidence": "high" | "medium" | "low",
  "uncertainTechnicalPoints": ["optional list of subtle/disputed points needing manual verification, else empty array"]
}`;

export function assignBlindOrder(questionId: string): { A: ModelSlot; B: ModelSlot } {
  const hash = crypto.createHash("sha256").update(`blind-v1:${questionId}`).digest();
  // Balanced 50/50 deterministic split
  return hash[0]! % 2 === 0
    ? { A: "luna", B: "haiku" }
    : { A: "haiku", B: "luna" };
}

function clamp10(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.max(0, Math.min(10, n)) * 10) / 10;
}

export function computeWeightedTotal(scores: CriterionScores): number {
  let sum = 0;
  for (const [k, weight] of Object.entries(CRITERION_WEIGHTS) as Array<[CriterionKey, number]>) {
    sum += (scores[k] / 10) * weight;
  }
  return Math.round(sum * 100) / 100;
}

function parseScores(raw: Record<string, unknown> | undefined): CriterionScores {
  const s = raw ?? {};
  return {
    technicalAccuracy: clamp10(s.technicalAccuracy),
    completeness: clamp10(s.completeness),
    practicalExperience: clamp10(s.practicalExperience),
    examplesAndCode: clamp10(s.examplesAndCode),
    technicalDepth: clamp10(s.technicalDepth),
    productionUnderstanding: clamp10(s.productionUnderstanding),
    speakability: clamp10(s.speakability),
    structureAndClarity: clamp10(s.structureAndClarity),
    answerLength: clamp10(s.answerLength),
  };
}

function parseJustifications(raw: Record<string, unknown> | undefined): CriterionJustifications {
  const j = raw ?? {};
  const str = (k: CriterionKey) => String(j[k] ?? "").trim().slice(0, 320);
  return {
    technicalAccuracy: str("technicalAccuracy"),
    completeness: str("completeness"),
    practicalExperience: str("practicalExperience"),
    examplesAndCode: str("examplesAndCode"),
    technicalDepth: str("technicalDepth"),
    productionUnderstanding: str("productionUnderstanding"),
    speakability: str("speakability"),
    structureAndClarity: str("structureAndClarity"),
    answerLength: str("answerLength"),
  };
}

function isGpt5Or6(model: string): boolean {
  return /^gpt-[56]/i.test(model.trim());
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function formatDeterministicSummary(d: DeterministicChecks): string {
  const codeSummary =
    d.codeChecks.length > 0
      ? d.codeChecks.map((c) => `${c.lang}:${c.status}(${c.detail})`).join("; ")
      : "no code blocks";
  return [
    `spokenWords=${d.spokenWords} (~${d.spokenSeconds}s spoken vs target ${d.targetMinWords}-${d.targetMaxWords}w -> ${d.lengthStatus})`,
    `codeBlocks=${d.codeBlocks} (${d.codeLines} lines, langs=${d.codeLanguages.join(",") || "none"})`,
    `codeChecks=[${codeSummary}]`,
    `bullets=${d.bulletLines}, headers=${d.headerLines}, unclosedFence=${d.unclosedFence}`,
    `flags=[${d.flags.join(", ") || "none"}]`,
  ].join(" | ");
}

function buildDetail(
  rawSide: Record<string, unknown>,
  det: DeterministicChecks,
): ModelEvalDetail {
  const scores = parseScores(rawSide.scores as Record<string, unknown> | undefined);
  const justifications = parseJustifications(
    rawSide.justifications as Record<string, unknown> | undefined,
  );
  const materialTechnicalErrors = Array.isArray(rawSide.materialTechnicalErrors)
    ? rawSide.materialTechnicalErrors
        .map((x) => String(x).trim())
        .filter((x) => x.length > 0 && !/^none$/i.test(x))
    : [];
  const fabricatedExperience = Boolean(rawSide.fabricatedExperience);

  // Critical Accuracy Penalty deterministic enforcement:
  // If judge recorded genuine material technical errors but gave technicalAccuracy > 6.0, cap it.
  let accuracyPenaltyApplied = false;
  if (materialTechnicalErrors.length > 0 && scores.technicalAccuracy > 6.0) {
    scores.technicalAccuracy = 6.0;
    accuracyPenaltyApplied = true;
  }
  if (materialTechnicalErrors.length >= 2 && scores.technicalAccuracy > 4.5) {
    scores.technicalAccuracy = 4.5;
    accuracyPenaltyApplied = true;
  }

  return {
    scores,
    justifications,
    totalScore: computeWeightedTotal(scores),
    materialTechnicalErrors,
    fabricatedExperience,
    accuracyPenaltyApplied,
    deterministic: det,
  };
}

function unblindExplanation(
  text: string,
  assignment: { A: ModelSlot; B: ModelSlot },
): string {
  const labelA = assignment.A === "luna" ? "Luna" : "Haiku";
  const labelB = assignment.B === "luna" ? "Luna" : "Haiku";
  // Replace "Answer A" / "Answer B" cleanly via placeholders to avoid double replacement
  return text
    .replace(/\bAnswer A\b/g, "__MODEL_A__")
    .replace(/\bAnswer B\b/g, "__MODEL_B__")
    .replace(/__MODEL_A__/g, `${labelA} (blind A)`)
    .replace(/__MODEL_B__/g, `${labelB} (blind B)`);
}

export async function evaluateQuestionPair(args: {
  question: BenchmarkQuestion;
  lunaGen: GenerationRecord;
  haikuGen: GenerationRecord;
  cfg: BenchmarkConfig;
  maxRetries?: number;
}): Promise<QuestionEvaluationRecord> {
  const { question, lunaGen, haikuGen, cfg } = args;
  const maxRetries = args.maxRetries ?? 3;
  const assignment = assignBlindOrder(question.id);
  const built = buildSharedBenchmarkPrompt(question, cfg);

  const [lunaDet, haikuDet] = await Promise.all([
    runDeterministicChecks({
      question,
      answer: lunaGen.answer,
      lengthTarget: built.lengthTarget,
      exampleFenceRequired: built.exampleFenceRequired,
    }),
    runDeterministicChecks({
      question,
      answer: haikuGen.answer,
      lengthTarget: built.lengthTarget,
      exampleFenceRequired: built.exampleFenceRequired,
    }),
  ]);

  const answerA = assignment.A === "luna" ? lunaGen.answer : haikuGen.answer;
  const answerB = assignment.B === "luna" ? lunaGen.answer : haikuGen.answer;
  const detA = assignment.A === "luna" ? lunaDet : haikuDet;
  const detB = assignment.B === "luna" ? lunaDet : haikuDet;

  const userPrompt = [
    `QUESTION ID: ${question.id}`,
    `CATEGORY: ${question.category} / ${question.subCategory} | LANGUAGE: ${question.language} | TECHNOLOGY: ${question.technology}`,
    `QUESTION TYPE (ADAPTIVE LENGTH RULE): ${QUESTION_TYPE_GUIDANCE[question.questionType]}`,
    `CODE EXPECTATION: ${question.codeExpectation} (production example fence required: ${built.exampleFenceRequired})`,
    `SPOKEN LENGTH TARGET (app guideline for candidate reading aloud, code excluded): ${built.lengthTarget.minWords}-${built.lengthTarget.maxWords} words (${built.lengthTarget.minSeconds}-${built.lengthTarget.maxSeconds}s)`,
    "",
    `INTERVIEW QUESTION:`,
    question.question,
    "",
    `REFERENCE TECHNICAL POINTS (for guidance; check accuracy independently — do not require verbatim matching, and penalize genuinely wrong statements even if not listed here):`,
    ...question.keyPoints.map((kp) => `- ${kp}`),
    "",
    `DETERMINISTIC CHECKS FOR ANSWER A:`,
    formatDeterministicSummary(detA),
    "",
    `ANSWER A (verbatim):`,
    `<<<ANSWER_A>>>`,
    answerA,
    `<<<END_ANSWER_A>>>`,
    "",
    `DETERMINISTIC CHECKS FOR ANSWER B:`,
    formatDeterministicSummary(detB),
    "",
    `ANSWER B (verbatim):`,
    `<<<ANSWER_B>>>`,
    answerB,
    `<<<END_ANSWER_B>>>`,
  ].join("\n");

  const client = getChatClientForModel(cfg.judgeModel);
  let lastError = "";

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const t0 = Date.now();
    try {
      const outputParams = isGpt5Or6(cfg.judgeModel)
        ? { max_completion_tokens: 4500, reasoning_effort: "low" as const }
        : { max_tokens: 4500 };
      const tempParams = rejectsCustomTemperature(cfg.judgeModel) ? {} : { temperature: 0 };

      const completion = await client.chat.completions.create({
        model: cfg.judgeModel,
        ...outputParams,
        ...tempParams,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: BLIND_EVALUATOR_SYSTEM },
          { role: "user", content: userPrompt },
        ],
      });

      const latencyMs = Date.now() - t0;
      const content = completion.choices[0]?.message?.content?.trim() || "";
      if (!content) throw new Error("Judge returned empty response");

      const parsed = JSON.parse(content) as Record<string, unknown>;
      const rawA = parsed.answerA as Record<string, unknown> | undefined;
      const rawB = parsed.answerB as Record<string, unknown> | undefined;
      if (!rawA || !rawB) throw new Error("Judge JSON missing answerA or answerB");

      const detailA = buildDetail(rawA, detA);
      const detailB = buildDetail(rawB, detB);

      const luna = assignment.A === "luna" ? detailA : detailB;
      const haiku = assignment.A === "haiku" ? detailA : detailB;

      // Critical Accuracy Protection:
      // If one model has material technical errors and the other has none,
      // flag if the erroneous answer somehow still had a higher total score and enforce accuracy dominance.
      const manualReviewFlags: string[] = [];
      if (luna.materialTechnicalErrors.length > 0 && haiku.materialTechnicalErrors.length === 0) {
        if (luna.totalScore >= haiku.totalScore) {
          luna.totalScore = Math.max(0, Math.round((haiku.totalScore - 2.0) * 100) / 100);
          luna.accuracyPenaltyApplied = true;
          manualReviewFlags.push("luna-accuracy-override-applied");
        }
      } else if (
        haiku.materialTechnicalErrors.length > 0 &&
        luna.materialTechnicalErrors.length === 0
      ) {
        if (haiku.totalScore >= luna.totalScore) {
          haiku.totalScore = Math.max(0, Math.round((luna.totalScore - 2.0) * 100) / 100);
          haiku.accuracyPenaltyApplied = true;
          manualReviewFlags.push("haiku-accuracy-override-applied");
        }
      }

      const diff = Math.round((luna.totalScore - haiku.totalScore) * 100) / 100;
      const winner: "Luna" | "Haiku" | "Tie" =
        Math.abs(diff) < 0.05 ? "Tie" : diff > 0 ? "Luna" : "Haiku";

      const confidenceRaw = String(parsed.confidence ?? "medium").toLowerCase();
      const confidence: "high" | "medium" | "low" =
        confidenceRaw === "high" || confidenceRaw === "medium" || confidenceRaw === "low"
          ? confidenceRaw
          : "medium";

      if (confidence === "low") manualReviewFlags.push("low-judge-confidence");
      if (Array.isArray(parsed.uncertainTechnicalPoints) && parsed.uncertainTechnicalPoints.length > 0) {
        manualReviewFlags.push(
          `uncertain:${parsed.uncertainTechnicalPoints.map(String).join("; ").slice(0, 160)}`,
        );
      }
      if (
        lunaDet.codeChecks.some((c) => c.status === "fail") &&
        luna.scores.examplesAndCode >= 8
      ) {
        manualReviewFlags.push("luna-code-check-fail-vs-high-score");
      }
      if (
        haikuDet.codeChecks.some((c) => c.status === "fail") &&
        haiku.scores.examplesAndCode >= 8
      ) {
        manualReviewFlags.push("haiku-code-check-fail-vs-high-score");
      }
      if (luna.materialTechnicalErrors.length > 0) manualReviewFlags.push("luna-material-error");
      if (haiku.materialTechnicalErrors.length > 0) manualReviewFlags.push("haiku-material-error");
      if (luna.fabricatedExperience || lunaDet.fabricationSignals.length > 0) {
        manualReviewFlags.push("luna-fabrication-check");
      }
      if (haiku.fabricatedExperience || haikuDet.fabricationSignals.length > 0) {
        manualReviewFlags.push("haiku-fabrication-check");
      }

      const rawExp = String(parsed.comparativeExplanation ?? "").trim();
      const evaluationExplanation = unblindExplanation(rawExp, assignment);

      return {
        questionId: question.id,
        judgeModel: cfg.judgeModel,
        blindAssignment: assignment,
        status: "ok",
        luna,
        haiku,
        winner,
        scoreDifference: diff,
        evaluationExplanation,
        evaluationConfidence: confidence,
        manualReviewFlags,
        judgeInputTokens: completion.usage?.prompt_tokens ?? 0,
        judgeOutputTokens: completion.usage?.completion_tokens ?? 0,
        judgeLatencyMs: latencyMs,
        timestamp: new Date().toISOString(),
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (attempt < maxRetries) {
        await sleep(1500 * Math.pow(2, attempt));
        continue;
      }
    }
  }

  return {
    questionId: question.id,
    judgeModel: cfg.judgeModel,
    blindAssignment: assignment,
    status: "error",
    manualReviewFlags: ["evaluation-failed"],
    judgeInputTokens: 0,
    judgeOutputTokens: 0,
    judgeLatencyMs: 0,
    error: lastError.slice(0, 300),
    timestamp: new Date().toISOString(),
  };
}

export function latestEvaluationMap(filePath: string): Map<string, QuestionEvaluationRecord> {
  const map = new Map<string, QuestionEvaluationRecord>();
  for (const rec of readJsonl<QuestionEvaluationRecord>(filePath)) {
    const prev = map.get(rec.questionId);
    if (!prev || rec.status === "ok" || prev.status !== "ok") {
      map.set(rec.questionId, rec);
    }
  }
  return map;
}

export async function runBlindEvaluation(args: {
  questions: BenchmarkQuestion[];
  cfg: BenchmarkConfig;
  concurrency?: number;
  retryErrors?: boolean;
}): Promise<{
  evaluated: number;
  okCount: number;
  errorCount: number;
  skippedIncomplete: number;
  filePath: string;
}> {
  const { questions, cfg } = args;
  const concurrency = Math.max(1, Math.min(8, args.concurrency ?? 3));
  const retryErrors = args.retryErrors ?? true;

  const responsesPath = path.join(cfg.resultsDir, "responses.jsonl");
  const evalPath = path.join(cfg.resultsDir, "evaluations.jsonl");
  fs.mkdirSync(cfg.resultsDir, { recursive: true });

  const genMap = latestGenerationMap(responsesPath);
  const existingEval = latestEvaluationMap(evalPath);

  const pairs: Array<{
    q: BenchmarkQuestion;
    lunaGen: GenerationRecord;
    haikuGen: GenerationRecord;
  }> = [];
  let skippedIncomplete = 0;

  for (const q of questions) {
    const lunaGen = genMap.get(`${q.id}|luna`);
    const haikuGen = genMap.get(`${q.id}|haiku`);
    if (!lunaGen || lunaGen.status !== "ok" || !haikuGen || haikuGen.status !== "ok") {
      skippedIncomplete += 1;
      continue;
    }
    const prev = existingEval.get(q.id);
    if (prev && prev.status === "ok") continue;
    if (prev && prev.status === "error" && !retryErrors) continue;
    pairs.push({ q, lunaGen, haikuGen });
  }

  console.log(
    `[evaluate] ${pairs.length} pending blind pairs | judge=${cfg.judgeModel} | skippedIncomplete=${skippedIncomplete} | concurrency=${concurrency}`,
  );

  let nextIdx = 0;
  let completed = 0;

  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (nextIdx < pairs.length) {
        const pair = pairs[nextIdx++]!;
        const rec = await evaluateQuestionPair({
          question: pair.q,
          lunaGen: pair.lunaGen,
          haikuGen: pair.haikuGen,
          cfg,
        });
        appendJsonl(evalPath, rec);
        completed += 1;
        if (rec.status === "ok" && rec.luna && rec.haiku) {
          console.log(
            `  [${completed}/${pairs.length}] ${rec.questionId} ` +
              `Luna=${rec.luna.totalScore.toFixed(1)} vs Haiku=${rec.haiku.totalScore.toFixed(1)} ` +
              `-> ${rec.winner} (conf=${rec.evaluationConfidence}${rec.manualReviewFlags.length ? `, flags=${rec.manualReviewFlags.join(",")}` : ""})`,
          );
        } else {
          console.log(
            `  [${completed}/${pairs.length}] ${rec.questionId} EVAL ERROR: ${rec.error}`,
          );
        }
      }
    }),
  );

  const finalMap = latestEvaluationMap(evalPath);
  const selectedIds = new Set(questions.map((q) => q.id));
  let okCount = 0;
  let errorCount = 0;
  for (const rec of finalMap.values()) {
    if (!selectedIds.has(rec.questionId)) continue;
    if (rec.status === "ok") okCount += 1;
    else errorCount += 1;
  }

  console.log(
    `[evaluate] done. Cumulative evaluations for selected set: ${okCount}/${questions.length} ok, ${errorCount} errors.`,
  );

  return {
    evaluated: completed,
    okCount,
    errorCount,
    skippedIncomplete,
    filePath: evalPath,
  };
}

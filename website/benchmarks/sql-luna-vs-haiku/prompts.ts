/**
 * Fair SQL & Database prompt builder for Luna 6 vs Haiku comparison.
 *
 * Both models receive byte-for-byte identical system and user messages for each
 * (question, databaseLanguage) pair, using production `selectSolveSystemPrompt`
 * and `assembleSolveUserText`, with interview modules stamped using a neutral
 * model key so neither model's adapter biases the comparison.
 *
 * In baseline mode (`retargetToSqlRound: true`), questions that production
 * currently misroutes outside `sql_database` (or misses `sqlAnswerNeedsQueryFence`
 * / `shouldApplyDatabaseLanguageContext`) are routed through the EXACT existing
 * unoptimized production `sql_database` prompt blocks so Phase 3 compares Luna 6
 * vs Haiku fairly on SQL generation & dialect compliance without changing any
 * prompt wording. In optimized mode (`retargetToSqlRound: false`), the benchmark
 * calls production `assembleSolveUserText` + `selectSolveSystemPrompt` directly
 * with zero retargeting and verifies 0 misroutes.
 */
import { createHash } from "node:crypto";
import type OpenAI from "openai";
import { assembleSolveUserText, type SolveOptions } from "../../src/lib/ai";
import {
  buildAnswerLengthUserBlock,
  classifyAnswerLength,
  type AnswerLengthTarget,
} from "../../src/lib/answer-length";
import {
  buildDatabaseLanguageContextBlock,
  buildDatabaseLanguageSystemNote,
  databaseLanguageFenceTag,
  shouldApplyDatabaseLanguageContext,
} from "../../src/lib/database-language-context";
import {
  buildDirectAnswerExampleBlock,
  resolveDirectAnswerExampleKind,
} from "../../src/lib/direct-answer-example";
import { applyModelPromptModules } from "../../src/lib/interview-prompt-composition";
import { experienceBandForYears, resolveCandidateExperience } from "../../src/lib/live-experience";
import { selectSolveSystemPrompt } from "../../src/lib/prompts";
import {
  detectSolveInterviewRound,
  type SolveInterviewRound,
} from "../../src/lib/solve-routing";
import {
  buildSqlDatabaseUserMandatoryBlock,
  sqlAnswerNeedsQueryFence,
} from "../../src/lib/sql-database-round";
import { CANDIDATE_RESUME } from "../../tests/answer-quality/fixtures";
import type { SqlBenchmarkQuestion, SqlDialect } from "./questions";

const NEUTRAL_MODEL_KEY = "shared-sql-benchmark";
export const SHARED_MAX_OUTPUT_TOKENS = 1800;

export type BuiltSqlPrompt = {
  itemKey: string; // e.g. SQL-01|PostgreSQL
  questionId: string;
  question: string;
  dialect: SqlDialect;
  expectedFenceTag: string;
  productionRound: SolveInterviewRound;
  productionNeedsFence: boolean;
  productionExampleKind: string;
  productionAppliesDbContext: boolean;
  retargetedToSql: boolean;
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

export function sharedSqlSolveOptions(question: string, dialect: SqlDialect): SolveOptions {
  return {
    mode: "auto",
    source: "voice",
    questionText: question,
    extraContext: CANDIDATE_RESUME,
    outputLanguage: "English",
    codeLanguage: "Python",
    databaseLanguage: dialect,
    companyType: "service",
    liveExperience: candidateExperience(),
  };
}

/**
 * Assemble the exact existing production SQL user prompt for a question,
 * retargeting only when production currently misroutes outside `sql_database`
 * or omits dialect/query-fence blocks for an explicit query-writing ask.
 */
function buildBaselineRetargetedUserPrompt(
  q: SqlBenchmarkQuestion,
  dialect: SqlDialect,
): string {
  const experience = candidateExperience();
  // Use a known production sql_database reference prompt to extract the exact
  // existing global ANSWER SCOPE & SQL output caps without editing their wording.
  const refPrompt = assembleSolveUserText(
    sharedSqlSolveOptions("Write a SQL query to find duplicate records in a table.", dialect),
  );
  const scopeMark = "⚠️ ANSWER SCOPE";
  const scopeStart = refPrompt.indexOf(scopeMark);
  const scopeEnd = refPrompt.indexOf("\n\nTHIS-TURN ANSWER LENGTH");
  const answerScopeBlock =
    scopeStart >= 0 && scopeEnd > scopeStart ? refPrompt.slice(scopeStart, scopeEnd) : "";

  const directCapMark = "THIS-TURN OUTPUT CAP (DIRECT ANSWER round):";
  const directCapStart = refPrompt.indexOf(directCapMark);
  const outputCapsTail = directCapStart >= 0 ? refPrompt.slice(directCapStart) : "";

  const fenceTag = databaseLanguageFenceTag(dialect);
  const parts: string[] = [];

  parts.push(
    [
      "CANDIDATE PREFERENCES (Settings — internal; never say this aloud):",
      `- Database Language: ${dialect}. Runnable SQL/query examples use the ${dialect} dialect in a \`${fenceTag}\` fence — not vendor-neutral "SQL" or a generic \`sql\` tag.`,
      "- Company Type: Service Based. When an example or framing choice is needed, prefer a service-company lens: client and stakeholder requirements, delivery timelines, SLAs, handover, and working across client teams or projects. Do not invent a client, employer, or metric to do this.",
      "- Company framing only on non-DSA rounds. These preferences do not change the detected interview round, difficulty, answer length, or any round-specific rules above or below. On a coding/DSA turn, the THIS-TURN DSA strategy block below (selected from this same Company Type setting) governs the answer structure instead of this framing.",
    ].join("\n"),
  );

  const dbBlock = buildDatabaseLanguageContextBlock(dialect);
  if (dbBlock) parts.push(dbBlock);

  parts.push(`Question:\n${q.question}`);

  if (answerScopeBlock) parts.push(answerScopeBlock);

  // Length target for sql_database (if query-writing, use query shape prompt)
  const effectiveQuestionForExistingHelper = q.expectsSqlQuery
    ? `Write a SQL query to ${q.question.replace(/^(?:find|retrieve|calculate)\s+/i, "")}`
    : q.question;

  parts.push(
    buildAnswerLengthUserBlock({
      round: "sql_database",
      question: effectiveQuestionForExistingHelper,
      experienceBand: experience.band,
      experienceYears: experience.years,
    }),
  );

  if (q.expectsSqlQuery) {
    parts.push(
      buildDirectAnswerExampleBlock("sql", {
        codeLanguage: "Python",
        databaseLanguage: dialect,
        question: effectiveQuestionForExistingHelper,
      }),
    );
  }

  parts.push(
    buildSqlDatabaseUserMandatoryBlock({
      turn: "full_response",
      question: effectiveQuestionForExistingHelper,
    }),
  );

  if (outputCapsTail) parts.push(outputCapsTail);

  return parts.join("\n\n");
}

export function buildSharedSqlPrompt(
  q: SqlBenchmarkQuestion,
  dialect: SqlDialect,
  options?: { retargetToSqlRound?: boolean },
): BuiltSqlPrompt {
  const experience = candidateExperience();
  const productionRound = detectSolveInterviewRound(q.question);
  const productionNeedsFence = sqlAnswerNeedsQueryFence(q.question);
  const productionExampleKind = resolveDirectAnswerExampleKind(q.question, productionRound);
  const productionAppliesDbContext = shouldApplyDatabaseLanguageContext(q.question);

  const needsRetarget =
    productionRound !== "sql_database" ||
    !productionAppliesDbContext ||
    (q.expectsSqlQuery && !productionNeedsFence);

  const retargetedToSql = Boolean(options?.retargetToSqlRound) && needsRetarget;

  const userPrompt = retargetedToSql
    ? buildBaselineRetargetedUserPrompt(q, dialect)
    : assembleSolveUserText(sharedSqlSolveOptions(q.question, dialect));

  const systemQuestion = retargetedToSql
    ? `SQL query in ${dialect}: ${q.question}`
    : q.question;

  const baseSystem = selectSolveSystemPrompt({
    interactiveHandsOn: false,
    voiceOnlyFast: true,
    liveExperienceYears: experience.years,
    questionText: systemQuestion,
    extraContext: CANDIDATE_RESUME,
    outputLanguage: "English",
    codeLanguage: "Python",
    databaseLanguage: dialect,
    companyType: "service",
  });

  // Verify database note is present when retargeted
  let systemWithDb = baseSystem;
  if (retargetedToSql && !baseSystem.includes(dialect)) {
    const dbNote = buildDatabaseLanguageSystemNote({
      databaseLanguage: dialect,
      questionText: `SQL query: ${q.question}`,
    });
    if (dbNote) systemWithDb = `${baseSystem}\n${dbNote}`;
  }

  const effectiveRound: SolveInterviewRound = retargetedToSql
    ? "sql_database"
    : productionRound;

  const messages = applyModelPromptModules(
    [
      { role: "system" as const, content: systemWithDb },
      { role: "user" as const, content: userPrompt },
    ],
    NEUTRAL_MODEL_KEY,
    { question: q.question, round: effectiveRound, companyType: "service" },
  );
  const systemPrompt =
    typeof messages[0]?.content === "string" ? messages[0].content : systemWithDb;
  const promptSha256 = createHash("sha256")
    .update(systemPrompt)
    .update("\n---\n")
    .update(userPrompt)
    .digest("hex");

  return {
    itemKey: `${q.id}|${dialect}`,
    questionId: q.id,
    question: q.question,
    dialect,
    expectedFenceTag: databaseLanguageFenceTag(dialect),
    productionRound,
    productionNeedsFence,
    productionExampleKind,
    productionAppliesDbContext,
    retargetedToSql,
    maxOutputTokens: SHARED_MAX_OUTPUT_TOKENS,
    lengthTarget: classifyAnswerLength({
      round: effectiveRound,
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

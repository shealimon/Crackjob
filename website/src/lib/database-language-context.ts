/**
 * Settings → Database Language: dynamic context for database-related interview turns.
 * Priority: Explicit database in current question (or active thread continuation) >
 *           Settings preference > Generic SQL.
 */
import {
  canonicalizeDatabaseName,
  databaseDialectFenceTag,
  detectDatabaseMentions,
  dialectCompatibilityNote,
  logDatabaseDialectResolution,
  resolveDatabaseDialectContext,
  type DatabaseDialectId,
  type DatabaseDialectResolution,
  type DatabaseDialectResolutionMode,
} from "@/lib/database-dialect";
import { looksLikeSqlDatabaseQuestion } from "@/lib/sql-database-round";
import { looksLikeContextDependentFollowUp } from "@/lib/solve-routing";

export {
  canonicalizeDatabaseName,
  detectDatabaseMentions,
  dialectCompatibilityNote,
  logDatabaseDialectResolution,
  resolveDatabaseDialectContext,
  type DatabaseDialectId,
  type DatabaseDialectResolution,
  type DatabaseDialectResolutionMode,
};

/** Dialect-agnostic database / data-store interview signals (composed patterns). */
const DATABASE_UTTERANCE_PATTERNS: readonly RegExp[] = [
  /\b(?:sql|nosql|dbms|rdbms)\b/i,
  /\b(?:relational database|document store|key[- ]value|wide[- ]column|graph database)\b/i,
  /\bvector (?:database|store|index)\b/i,
  /\btime[- ]series\b/i,
  /\b(?:data store|data layer|data persistence|data modeling|schema design|erd\b|entity[- ]relationship)\b/i,
  /\b(?:select|insert|update|delete|merge|upsert)\b[^?.]{0,40}\b(?:from|into|table|where)\b/i,
  /\b(?:inner|left|right|full|cross)\s+(?:outer\s+)?join\b/i,
  /\bgroup by\b/i,
  /\bhaving\b/i,
  /\b(?:common table expression|\bcte\b|recursive cte)\b/i,
  /\bwindow functions?\b/i,
  /\b(?:row_number|rank|dense_rank|ntile|lead|lag)\s*\(/i,
  /\bsubquer/i,
  /\bcorrelated sub/i,
  /\bunion all\b/i,
  /\btruncate\b[\s\S]{0,60}\b(?:delete|drop)\b|\b(?:delete|drop)\b[\s\S]{0,60}\btruncate\b/i,
  /\b(?:normalize|normalization|denormaliz)/i,
  /\b(?:primary|foreign|unique|check)\s+key\b/i,
  /\b(?:clustered|non[- ]clustered)\s+index/i,
  /\b(?:b[- ]?tree|hash)\s+index\b/i,
  /\bindex(?:es|ing)?\b[^?.]{0,32}\b(?:table|column|query|performance|scan|database|sql)\b|\bexplain\s+indexing\b|\bdatabase\s+indexing\b/i,
  /\b(?:isolation levels?|read committed|repeatable read|serializable|snapshot)\b/i,
  /\b(?:acid|transaction|commit|rollback|deadlocks?|row lock|table lock)\b/i,
  /\b(?:stored procedure|user[- ]defined function|\budfn?\b|trigger|materialized view|cursor)\b/i,
  /\btemp(?:orary)?\s+table\b/i,
  /\bdynamic sql\b/i,
  /\b(?:query plan|execution plan|explain analyze|slow query|query optimi)/i,
  /\bn\+1\b/i,
  /\bconnection pool\b/i,
  /\bbulk insert\b/i,
  /\bpartition(?:ing)?\b/i,
  /\b(?:replicat|shard(?:ing)?|read replica)\b/i,
  /\b(?:write[- ]ahead|wal)\b/i,
  /\b(?:cap theorem|eventual consistency|strong consistency)\b/i,
  /\bpagination\b[^?.]{0,24}\b(?:offset|limit|keyset|cursor)\b/i,
  /\bsecond[-\s]+(?:highest|largest)\b/i,
  /\bnth[-\s]+highest\b/i,
  /\b(?:duplicate (?:record|row)|find duplicates)\b/i,
  /\b(?:running totals?|cumulative sums?|highest[- ]paid)\b/i,
  /\b(?:write a query|write (?:an? )?sql|sql query)\b/i,
  /\bselect\b[^?.]{0,24}\bfrom\b/i,
];

/** Short follow-up cues that often continue a database thread without repeating "SQL". */
const DATABASE_FOLLOWUP_HINT_RE =
  /\b(?:optimi[sz]e this query|window function|same salary|tie(?:s)?|execution plan|explain analyze|index(?:es|ing)?\b|pagination|stored proc(?:edure)?|migration|deadlock|isolation level|shard|replica|orm\b|jdbc|connection pool|slow query|join|cte|trigger|materialized view)\b/i;

function textLooksDatabaseRelated(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > 12_000) return false;
  if (DATABASE_FOLLOWUP_HINT_RE.test(t)) return true;
  if (DATABASE_UTTERANCE_PATTERNS.some((re) => re.test(t))) return true;
  const mentions = detectDatabaseMentions(t);
  return mentions.explicit.length > 0 || mentions.syntax.length > 0;
}

/**
 * Whether THIS turn should receive database dialect context.
 */
export function shouldApplyDatabaseLanguageContext(
  question: string,
  conversationContext?: string,
): boolean {
  const q = question.trim();
  if (!q) return false;

  if (looksLikeSqlDatabaseQuestion(q) || textLooksDatabaseRelated(q)) return true;

  const ctx = conversationContext?.trim();
  if (!ctx || !textLooksDatabaseRelated(ctx)) return false;

  if (looksLikeContextDependentFollowUp(q)) return true;
  if (q.length <= 220 && DATABASE_FOLLOWUP_HINT_RE.test(q)) return true;

  return false;
}

/**
 * Resolve the effective database dialect for a turn using the shared detection layer.
 * Priority: Explicit in current question > active thread continuation > Settings > Generic SQL.
 */
export function resolveTurnDatabaseDialect(input: {
  questionText?: string;
  conversationContext?: string;
  databaseLanguage?: string;
}): DatabaseDialectResolution {
  const q = input.questionText?.trim() ?? "";
  const isDatabaseTurn = shouldApplyDatabaseLanguageContext(q, input.conversationContext);
  return resolveDatabaseDialectContext({
    questionText: q,
    conversationContext: input.conversationContext,
    settingsDatabaseLanguage: input.databaseLanguage,
    isDatabaseTurn,
  });
}

/**
 * Unambiguous database wording. The broad patterns above also fire on ordinary
 * DSA problems ("merge two sorted arrays into one", "partition the array",
 * "second largest element", "return the index"), so a coding/DSA turn needs this
 * stricter signal before the Database Language setting is applied to it.
 */
const EXPLICIT_DATABASE_ASK_RE =
  /\b(?:sql|nosql|dbms|rdbms|databases?|mysql|my\s+sequel|mariadb|postgres(?:ql)?|sqlite|mssql|sql\s*server|t-?sql|transact-?sql|pl\/?sql|pl\/?pgsql|mongodb|snowflake|bigquery|redshift|stored procedures?|group by|(?:inner|left|right|full|cross)\s+(?:outer\s+)?join|write (?:a|an|the) query)\b/i;

/** True when this question (or the problem that opened the thread) is explicitly a database / SQL ask. */
export function looksLikeExplicitDatabaseAsk(
  question: string,
  conversationContext?: string,
  databaseLanguage?: string,
): boolean {
  const firstQuestion = conversationContext?.match(/^Q:\s*(.+?)(?:\n|$)/m)?.[1] ?? "";
  const text = `${question}\n${firstQuestion}`;
  if (EXPLICIT_DATABASE_ASK_RE.test(text)) return true;
  if (detectDatabaseMentions(text).explicit.length > 0) return true;
  // The engine selected in Settings, named by the interviewer.
  const selected = databaseLanguage?.trim().toLowerCase();
  return Boolean(selected) && text.toLowerCase().includes(selected as string);
}

/** Markdown fence tag for database examples (from dialect ID or Settings label). */
export function databaseLanguageFenceTag(databaseLanguage?: string): string {
  return databaseDialectFenceTag(databaseLanguage);
}

/** Compact system-prompt reinforcement (full rules live in user-message block when active). */
export function buildDatabaseLanguageSystemNote(input: {
  databaseLanguage?: string;
  questionText?: string;
  conversationContext?: string;
  hasScreenImage?: boolean;
}): string {
  const q = input.questionText?.trim() ?? "";
  const rawSettings = input.databaseLanguage?.trim();

  // Screenshot-only turn (no text yet): vision must prioritize any DB explicitly shown on screen over Settings.
  if (!q && input.hasScreenImage && rawSettings) {
    const fence = databaseLanguageFenceTag(rawSettings);
    return `DATABASE DIALECT PRIORITY (only if the on-screen question is SQL/database work — ignore for non-database coding/DSA): Priority 1: If the screenshot explicitly names a database (e.g. MySQL, SQL Server, Oracle, PostgreSQL, SQLite, MariaDB, MongoDB, Snowflake, BigQuery, Redshift), you MUST use that database's dialect and IGNORE the ${rawSettings} preference from Settings. If it compares two databases or migrates from one to another, handle both accordingly. Priority 2: Only when the on-screen SQL/database task does not specify any database, default to ${rawSettings} in a \`${fence}\` fence.`;
  }

  const resolution = resolveTurnDatabaseDialect({
    questionText: q,
    conversationContext: input.conversationContext,
    databaseLanguage: rawSettings,
  });
  if (!resolution.applicable) return "";

  if (resolution.mode === "override_from_question" && resolution.effectiveDatabase) {
    const eff = resolution.effectiveDatabase;
    const fence = resolution.effectiveFenceTag;
    const ignoreSettings = resolution.settingsDatabase
      ? ` IGNORE the ${resolution.settingsDatabase} preference from Settings for this question.`
      : "";
    return `IMPORTANT DATABASE DIALECT OVERRIDE (this turn only): The current question explicitly specifies ${eff}. You MUST use ${eff}-compatible syntax, functions, features, and conventions in fenced blocks tagged \`${fence}\`.${ignoreSettings}`;
  }

  if (resolution.mode === "thread_continuation" && resolution.effectiveDatabase) {
    const eff = resolution.effectiveDatabase;
    const fence = resolution.effectiveFenceTag;
    const ignoreSettings = resolution.settingsDatabase
      ? ` Ignore the ${resolution.settingsDatabase} preference from Settings for this follow-up.`
      : "";
    return `DATABASE DIALECT CONTINUITY (this follow-up): Continue using ${eff} from the earlier turn in this thread in fenced blocks tagged \`${fence}\`.${ignoreSettings}`;
  }

  if (resolution.mode === "comparison" && resolution.comparisonDatabases.length >= 2) {
    const pair = resolution.comparisonDatabases.join(" and ");
    return `DATABASE COMPARISON (this turn): The question compares ${pair}. Cover both databases accurately and fairly — do NOT collapse the answer to a single Settings database preference.`;
  }

  if (resolution.mode === "migration" && resolution.migrationSource && resolution.migrationTarget) {
    return `DATABASE MIGRATION (this turn): Convert from ${resolution.migrationSource} (source dialect) to ${resolution.migrationTarget} (target dialect). Output the converted query in valid ${resolution.migrationTarget} syntax tagged \`${resolution.effectiveFenceTag}\` and ignore any other Settings database preference.`;
  }

  if (resolution.mode === "generic_sql") {
    const avoid =
      resolution.excludedDatabases.length > 0
        ? ` Do NOT use ${resolution.excludedDatabases.join(" or ")}-specific syntax.`
        : "";
    return `DATABASE ENGINE (this turn): Use database-agnostic standard SQL in \`sql\` fenced blocks.${avoid}`;
  }

  if (!resolution.effectiveDatabase) return "";
  const db = resolution.effectiveDatabase;
  const fence = resolution.effectiveFenceTag;
  const avoid =
    resolution.excludedDatabases.length > 0
      ? ` Do NOT use ${resolution.excludedDatabases.join(" or ")}-specific syntax.`
      : "";
  return `DATABASE ENGINE (SQL/query examples this turn): Use the ${db} dialect in fenced blocks tagged \`${fence}\` — not vendor-neutral "SQL" only and not a generic \`sql\` fence tag when Settings is ${db}.${avoid}`;
}

/**
 * Legacy single-string helper (preserved for direct callers and contract tests).
 * For live prompt assembly, prefer {@link buildResolvedDatabaseLanguageContextBlock}.
 */
export function buildDatabaseLanguageContextBlock(databaseLanguage: string): string {
  const db = databaseLanguage.trim();
  if (!db) return "";
  const canon = canonicalizeDatabaseName(db);
  const fence = databaseLanguageFenceTag(db);
  const compat = dialectCompatibilityNote(canon?.id);

  return `DATABASE LANGUAGE CONTEXT (Settings → Database Language — internal; never say "Settings" aloud):
Selected database: ${db}.

MANDATORY for this turn (this block is active — database-related ask):
- FORBIDDEN: a generic \`sql\` fence tag when Settings is ${db}.
- Say "${db}" or "in ${db}" exactly ONCE in the entire spoken answer — only in the first sentence. After that, do not mention "${db}" again anywhere in speech.
- Never open with a code fence. At most one \`\`\`${fence} block after speech, valid ${db} syntax. No \`-- ${db}\` header comment.
- Treat ${db} as the default engine and use its native query language or dialect. Do not mix dialects. If the interviewer names a different database for this question, follow that.${compat ? `\n- Dialect compatibility: ${compat}` : ""}
- Do not add ${db} jargon to HR, behavioral, or non-database answers.`;
}

/**
 * Dynamic, priority-aware user-message block for database dialect control.
 * Priority: Explicit question database > Active thread continuation > Settings > Generic SQL.
 */
export function buildResolvedDatabaseLanguageContextBlock(
  resolution: DatabaseDialectResolution,
): string {
  if (!resolution.applicable) return "";

  const excludedNote =
    resolution.excludedDatabases.length > 0
      ? `\n- EXCLUDED DIALECT(S): Do NOT use ${resolution.excludedDatabases.join(" or ")} syntax, functions, or conventions for this question.`
      : "";

  // Priority 1A: Explicit question override (differs from Settings, or Settings unset)
  if (resolution.mode === "override_from_question" && resolution.effectiveDatabase) {
    const eff = resolution.effectiveDatabase;
    const fence = resolution.effectiveFenceTag;
    const compat = dialectCompatibilityNote(resolution.effectiveDialectId);
    const settingsIgnoreBlock = resolution.settingsDatabase
      ? `\n\nIgnore the ${resolution.settingsDatabase} database preference configured in application Settings for this question.\n\nDo not provide ${resolution.settingsDatabase}-specific syntax unless explicitly requested for comparison.`
      : "";

    return `IMPORTANT DATABASE DIALECT INSTRUCTION:

The current interview question explicitly specifies ${eff}.

You MUST generate the answer using ${eff}-compatible syntax, functions, features, and conventions.${settingsIgnoreBlock}

MANDATORY for this turn (override applies to THIS question only — never mention "Settings" aloud):
- Active database: ${eff}.
- Never open with a code fence. When a query or code snippet is required, output at most one \`\`\`${fence} block after speech using valid ${eff} syntax. No \`-- ${eff}\` header comment.
- Say "${eff}" or "in ${eff}" naturally in the first spoken sentence when helpful; do not repeat it artificially.${compat ? `\n- Dialect compatibility: ${compat}` : ""}${excludedNote}`;
  }

  // Priority 1B: Follow-up continuing an earlier overridden discussion
  if (resolution.mode === "thread_continuation" && resolution.effectiveDatabase) {
    const eff = resolution.effectiveDatabase;
    const fence = resolution.effectiveFenceTag;
    const compat = dialectCompatibilityNote(resolution.effectiveDialectId);
    const ignoreSettings = resolution.settingsDatabase
      ? `\n\nIgnore the ${resolution.settingsDatabase} database preference configured in application Settings for this follow-up.`
      : "";

    return `IMPORTANT DATABASE DIALECT INSTRUCTION (active thread continuity):

This follow-up continues an earlier ${eff} discussion in this interview thread.

You MUST keep using ${eff}-compatible syntax, functions, features, and conventions for this follow-up.${ignoreSettings}

MANDATORY for this turn (never mention "Settings" aloud):
- Active database: ${eff}.
- When a query or code snippet is required, output at most one \`\`\`${fence} block after speech using valid ${eff} syntax. Do not mix dialects.${compat ? `\n- Dialect compatibility: ${compat}` : ""}${excludedNote}`;
  }

  // Priority 1C: Comparison covering 2+ databases
  if (resolution.mode === "comparison" && resolution.comparisonDatabases.length >= 2) {
    const list = resolution.comparisonDatabases.join(" and ");
    const ignoreSettings = resolution.settingsDatabase
      ? ` Do NOT collapse the answer to ${resolution.settingsDatabase} from Settings.`
      : "";
    return `IMPORTANT DATABASE DIALECT INSTRUCTION (multi-database comparison):

The current interview question compares ${list}.

Cover ALL mentioned databases (${list}) accurately and fairly — their architecture, syntax differences, features, and trade-offs.${ignoreSettings}
- If SQL/query examples are explicitly requested, clearly distinguish each database's syntax and never mix them in one unlabeled query.${excludedNote}`;
  }

  // Priority 1D: Migration / syntax conversion (source -> target)
  if (resolution.mode === "migration" && resolution.migrationSource && resolution.migrationTarget) {
    const src = resolution.migrationSource;
    const tgt = resolution.migrationTarget;
    const fence = resolution.effectiveFenceTag;
    const compat = dialectCompatibilityNote(resolution.effectiveDialectId);
    const ignoreSettings =
      resolution.settingsDatabase &&
      resolution.settingsDatabase.toLowerCase() !== tgt.toLowerCase()
        ? `\n\nIgnore the ${resolution.settingsDatabase} database preference configured in application Settings for the target output.`
        : "";

    return `IMPORTANT DATABASE DIALECT INSTRUCTION (dialect migration / conversion):

The current interview question asks to migrate or convert from ${src} (source dialect) to ${tgt} (target dialect).

Use ${src} as the source dialect and ${tgt} as the target dialect. You MUST generate the converted query/implementation in valid ${tgt}-compatible syntax, functions, data types, and conventions.${ignoreSettings}

MANDATORY for this turn (never mention "Settings" aloud):
- Target database: ${tgt} (migrating from ${src}).
- Explain the exact syntax/feature mappings changed from ${src} to ${tgt}.
- Output the converted ${tgt} query/code in a fenced \`\`\`${fence} block after speech. Do not leave ${src}-only syntax inside the ${tgt} output.${compat ? `\n- Target dialect compatibility: ${compat}` : ""}${excludedNote}`;
  }

  // Priority 3: Generic SQL (no Settings selected, or Settings explicitly excluded)
  if (resolution.mode === "generic_sql") {
    return `DATABASE LANGUAGE CONTEXT (generic SQL — no vendor database selected):
- Use database-agnostic standard ANSI SQL syntax and general relational concepts where possible.
- If a query fence is required, tag it \`\`\`sql.${excludedNote}`;
  }

  // Priority 2 (or explicit question matching Settings): use Settings default
  if (resolution.effectiveDatabase) {
    const base = buildDatabaseLanguageContextBlock(resolution.effectiveDatabase);
    return excludedNote ? `${base}${excludedNote}` : base;
  }

  return "";
}

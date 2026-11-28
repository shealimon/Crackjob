/**
 * Settings → Database Language: dynamic context for database-related interview turns.
 * The selected value is passed through from the client — never hardcode the options list here.
 */
import { looksLikeSqlDatabaseQuestion } from "@/lib/sql-database-round";
import { looksLikeContextDependentFollowUp } from "@/lib/solve-routing";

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
  /\bindex(?:es)?\b[^?.]{0,32}\b(?:table|column|query|performance|scan)\b/i,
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
  // Overlap with direct-answer SQL detection for consistency
  /\b(?:mysql|postgres(?:ql)?|sqlite|oracle|mssql|tsql|pl\/sql)\b/i,
  /\bselect\b[^?.]{0,24}\bfrom\b/i,
];

/** Short follow-up cues that often continue a database thread without repeating "SQL". */
const DATABASE_FOLLOWUP_HINT_RE =
  /\b(?:optimi[sz]e this query|window function|same salary|tie(?:s)?|execution plan|explain analyze|index(?:es)?\b|pagination|stored proc|migration|deadlock|isolation level|shard|replica|orm\b|jdbc|connection pool|slow query|join|cte|trigger|materialized view)\b/i;

function textLooksDatabaseRelated(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > 12_000) return false;
  if (DATABASE_FOLLOWUP_HINT_RE.test(t)) return true;
  return DATABASE_UTTERANCE_PATTERNS.some((re) => re.test(t));
}

/**
 * Whether THIS turn should receive DATABASE LANGUAGE CONTEXT for the selected setting.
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
 * Unambiguous database wording. The broad patterns above also fire on ordinary
 * DSA problems ("merge two sorted arrays into one", "partition the array",
 * "second largest element", "return the index"), so a coding/DSA turn needs this
 * stricter signal before the Database Language setting is applied to it.
 */
const EXPLICIT_DATABASE_ASK_RE =
  /\b(?:sql|nosql|dbms|rdbms|databases?|mysql|postgres(?:ql)?|sqlite|mssql|tsql|pl\/sql|stored procedures?|group by|(?:inner|left|right|full|cross)\s+(?:outer\s+)?join|write (?:a|an|the) query)\b/i;

/** True when this question (or the problem that opened the thread) is explicitly a database / SQL ask. */
export function looksLikeExplicitDatabaseAsk(
  question: string,
  conversationContext?: string,
  databaseLanguage?: string,
): boolean {
  const firstQuestion = conversationContext?.match(/^Q:\s*(.+?)(?:\n|$)/m)?.[1] ?? "";
  const text = `${question}\n${firstQuestion}`;
  if (EXPLICIT_DATABASE_ASK_RE.test(text)) return true;
  // The engine selected in Settings, named by the interviewer.
  const selected = databaseLanguage?.trim().toLowerCase();
  return Boolean(selected) && text.toLowerCase().includes(selected as string);
}

/** Markdown fence tag for database examples (from Settings label, not a fixed engine list). */
export function databaseLanguageFenceTag(databaseLanguage?: string): string {
  const db = databaseLanguage?.trim();
  if (!db) return "sql";
  const key = db.toLowerCase();
  if (key.includes("postgres")) return "postgresql";
  if (key.includes("mysql") || key.includes("mariadb")) return "mysql";
  if (key.includes("sql server") || key.includes("mssql") || key.includes("tsql")) return "tsql";
  if (key.includes("sqlite")) return "sql";
  if (key.includes("oracle")) return "sql";
  if (key.includes("bigquery")) return "sql";
  if (key.includes("snowflake")) return "sql";
  return "sql";
}

/**
 * Reusable user-message block — injected only when {@link shouldApplyDatabaseLanguageContext} is true.
 */
/** Compact system-prompt reinforcement (full rules live in user-message block when active). */
export function buildDatabaseLanguageSystemNote(input: {
  databaseLanguage?: string;
  questionText?: string;
  conversationContext?: string;
}): string {
  const db = input.databaseLanguage?.trim();
  if (!db) return "";
  const q = input.questionText?.trim() ?? "";
  if (!shouldApplyDatabaseLanguageContext(q, input.conversationContext)) return "";
  const fence = databaseLanguageFenceTag(db);
  return `DATABASE ENGINE (SQL/query examples this turn): Use the ${db} dialect in fenced blocks tagged \`${fence}\` — not vendor-neutral "SQL" only and not a generic \`sql\` fence tag when Settings is ${db}.`;
}

export function buildDatabaseLanguageContextBlock(databaseLanguage: string): string {
  const db = databaseLanguage.trim();
  if (!db) return "";
  const fence = databaseLanguageFenceTag(db);

  return `DATABASE LANGUAGE CONTEXT (Settings → Database Language — internal; never say "Settings" aloud):
Selected database: ${db}.

MANDATORY for this turn (this block is active — database-related ask):
- FORBIDDEN: a generic \`sql\` fence tag when Settings is ${db}.
- Say "${db}" or "in ${db}" exactly ONCE in the entire spoken answer — only in the first sentence. After that, do not mention "${db}" again anywhere in speech.
- Never open with a code fence. At most one \`\`\`${fence} block after speech, valid ${db} syntax. No \`-- ${db}\` header comment.
- Treat ${db} as the default engine and use its native query language or dialect. Do not mix dialects. If the interviewer names a different database for this question, follow that.
- Do not add ${db} jargon to HR, behavioral, or non-database answers.`;
}

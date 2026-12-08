/**
 * Illustrative code / SQL / OOP examples for direct-answer interview rounds.
 * Spoken answer stays inside THIS-TURN ANSWER LENGTH; fenced examples do not.
 */
import { classifyAnswerLength } from "@/lib/answer-length";
import {
  databaseLanguageFenceTag,
  resolveTurnDatabaseDialect,
} from "@/lib/database-language-context";
import { codeLanguageFenceTag } from "@/lib/prompts";
import { sqlTurnNeedsQueryFence } from "@/lib/sql-database-round";
import type { SolveInterviewRound } from "@/lib/solve-routing";
import { getInterviewAnswerDeliveryMode } from "@/lib/solve-routing";

export type DirectAnswerExampleKind = "sql" | "oop" | "code" | "none";

const PHASED_ROUNDS: ReadonlySet<SolveInterviewRound> = new Set([
  "coding_dsa",
  "lld",
  "system_design",
]);

const WRITE_CODE_RE =
  /\b(write|show|give|implement|create|demonstrate|code)\b[^?]{0,48}\b(function|method|class|program|script|snippet|query|sql|algorithm|api)\b/i;
const SQL_RE =
  /\b(sql|mysql|my\s+sequel|mariadb|postgres(?:ql)?|sqlite|oracle|mssql|sql\s*server|t-?sql|transact-?sql|pl\/?sql|pl\/?pgsql|mongodb|snowflake|bigquery|redshift|dbms|select\b|join\b|group by|having|window function|subquery|normalization|foreign key|primary key|index(?:es)?|transaction|isolation level|deadlock|query plan|explain analyze|second highest|nth highest)\b/i;
const OOP_RE =
  /\b(oop|object[- ]oriented|inheritance|polymorphism|encapsulation|abstraction|interface vs class|abstract class|virtual method|override|overload|composition vs inheritance|solid|single responsibility|dependency injection|factory pattern|observer pattern|strategy pattern|class diagram)\b/i;
const CODE_CONCEPT_RE =
  /\b(closure|decorator|generator|middleware|callback|promise|async|await|thread|mutex|semaphore|pointer|reference|garbage collect|stream|lambda expression|functional interface|annotation|template|generic|iterator|map reduce)\b/i;
const HR_LOGISTICS_RE =
  /\b(notice period|expected salary|salary expectation|\bctc\b|competing offers?|relocat|willing to relocate|date of joining|how soon can you join)\b/i;
const BEHAVIORAL_STAR_RE =
  /\b(tell me about a time|describe a time|give me an example of a time|situation where you|when did you|have you ever|conflict with|missed a deadline|failed to deliver|proudest moment)\b/i;

const TECH_SNIPPET_HINT_RE =
  /\b(api|json|http|https|tcp|udp|dns|tls|ssl|rest|graphql|header|cookie|token|jwt|sql|query|class|interface|object|variable|pointer|thread|mutex|process|sync|async|hash|index|stack|queue|tree|graph|python|java|javascript|typescript|c\+\+|c#|golang|kotlin|rust|docker|kubernetes|redis|kafka)\b/i;

const TECH_DIRECT_ROUNDS: ReadonlySet<SolveInterviewRound> = new Set([
  "technical_screening",
  "client",
  "hiring_manager",
  "general",
]);

function kindFromRegex(question: string): DirectAnswerExampleKind {
  const q = question.trim();
  const wantsWrite = WRITE_CODE_RE.test(q);
  if (SQL_RE.test(q) && (wantsWrite || /\b(explain|how|what|difference|example|query|write)\b/i.test(q))) {
    return "sql";
  }
  if (OOP_RE.test(q)) return "oop";
  if (
    wantsWrite ||
    CODE_CONCEPT_RE.test(q) ||
    (/\b(python|java|javascript|typescript|c\+\+|c#|golang|go|ruby|kotlin|rust)\b/i.test(q) &&
      /\b(syntax|example|how does|what is|explain)\b/i.test(q))
  ) {
    return "code";
  }
  return "none";
}

function kindFromTechnicalCategory(
  category: string,
  question: string,
): DirectAnswerExampleKind {
  if (SQL_RE.test(question)) return "sql";
  if (OOP_RE.test(question)) return "oop";

  if (category.startsWith("technical-comparison") && TECH_SNIPPET_HINT_RE.test(question)) {
    return "code";
  }

  if (category === "technical-definition") {
    if (TECH_SNIPPET_HINT_RE.test(question)) {
      if (SQL_RE.test(question)) return "sql";
      if (OOP_RE.test(question)) return "oop";
      return "code";
    }
    return "none";
  }

  if (category.startsWith("technical-") || category.startsWith("client-technical") || category.startsWith("hm-technical")) {
    if (TECH_SNIPPET_HINT_RE.test(question)) return "code";
  }

  return "none";
}

/** When an illustrative fence helps for this direct-answer turn. */
export function resolveDirectAnswerExampleKind(
  question: string,
  round: SolveInterviewRound = "general",
): DirectAnswerExampleKind {
  const q = question.trim();
  if (!q || q.length > 420 || HR_LOGISTICS_RE.test(q)) return "none";
  if (round === "sql_database") return sqlTurnNeedsQueryFence(q) ? "sql" : "none";
  if (BEHAVIORAL_STAR_RE.test(q) && !TECH_SNIPPET_HINT_RE.test(q)) return "none";

  const regexKind = kindFromRegex(q);
  if (regexKind !== "none") return regexKind;

  if (!TECH_DIRECT_ROUNDS.has(round)) return "none";

  const lengthRound = round === "general" ? "technical_screening" : round;
  const { category } = classifyAnswerLength({ round: lengthRound, question: q });
  return kindFromTechnicalCategory(category, q);
}

export function shouldAttachDirectAnswerExample(
  round: SolveInterviewRound,
  question: string,
): boolean {
  if (PHASED_ROUNDS.has(round)) return false;
  if (getInterviewAnswerDeliveryMode(round) !== "direct") return false;
  return resolveDirectAnswerExampleKind(question, round) !== "none";
}

const QUESTION_NAMED_LANGUAGE: Array<{ re: RegExp; label: string }> = [
  { re: /\bjavascript\b/i, label: "JavaScript" },
  { re: /\btypescript\b/i, label: "TypeScript" },
  { re: /\bpython\b/i, label: "Python" },
  { re: /\bjava\b/i, label: "Java" },
  { re: /\b(?:golang|goroutine|(?:in|using|with)\s+go)\b/i, label: "Golang" },
  { re: /\bkotlin\b/i, label: "Kotlin" },
  { re: /\brust\b/i, label: "Rust" },
  { re: /\bphp\b/i, label: "PHP" },
  { re: /\bswift\b/i, label: "Swift" },
  { re: /\bdart\b/i, label: "Dart" },
  { re: /\bruby\b/i, label: "Ruby" },
  { re: /\bc\+\+|\bcpp\b/i, label: "C++" },
  { re: /\bc#|\bcsharp\b/i, label: "C#" },
];

/** Question-named language if present; otherwise undefined so Settings can apply. */
export function namedCodeLanguageFromQuestion(question?: string): string | undefined {
  const q = question?.trim() ?? "";
  if (!q) return undefined;
  for (const { re, label } of QUESTION_NAMED_LANGUAGE) {
    if (re.test(q)) return label;
  }
  return undefined;
}

/** Question-named language wins; otherwise Settings → Code Language. */
export function resolveIllustrativeCodeLanguage(
  question?: string,
  settingsLanguage?: string,
): string {
  return namedCodeLanguageFromQuestion(question) || settingsLanguage?.trim() || "Python";
}

export function buildDirectAnswerExampleBlock(
  kind: DirectAnswerExampleKind,
  options?: {
    codeLanguage?: string;
    databaseLanguage?: string;
    question?: string;
    conversationContext?: string;
  },
): string {
  if (kind === "none") return "";

  const named = namedCodeLanguageFromQuestion(options?.question);
  const lang = named || options?.codeLanguage?.trim() || "Python";
  const fence = codeLanguageFenceTag(lang);
  const langRule = named
    ? `Use ${lang} because the question named it, in a fenced block tagged \`${fence}\`.`
    : `Use ${lang} from Settings → Code Language in a fenced block tagged \`${fence}\`. Do not switch to Java or another language.`;

  if (kind === "sql") {
    const resolution = resolveTurnDatabaseDialect({
      questionText: options?.question,
      conversationContext: options?.conversationContext,
      databaseLanguage: options?.databaseLanguage,
    });
    // Direct callers (e.g. unit tests) may call buildDirectAnswerExampleBlock("sql", { databaseLanguage }) without question text.
    const fallbackSettingsDb = options?.databaseLanguage?.trim();
    let fenceTag = "sql";
    let dbRule = "";

    if (resolution.applicable && resolution.mode === "override_from_question" && resolution.effectiveDatabase) {
      const eff = resolution.effectiveDatabase;
      fenceTag = resolution.effectiveFenceTag;
      const ignoreSettings = resolution.settingsDatabase
        ? ` Ignore ${resolution.settingsDatabase} from Settings for this question.`
        : "";
      dbRule = ` The question explicitly specifies ${eff}: query MUST be in \`\`\`${fenceTag} with valid ${eff} dialect.${ignoreSettings} Fence comments describe the example only, not the product name. Never lead with a fence.`;
    } else if (resolution.applicable && resolution.mode === "thread_continuation" && resolution.effectiveDatabase) {
      const eff = resolution.effectiveDatabase;
      fenceTag = resolution.effectiveFenceTag;
      const ignoreSettings = resolution.settingsDatabase
        ? ` Ignore ${resolution.settingsDatabase} from Settings for this follow-up.`
        : "";
      dbRule = ` Continue using ${eff} from the earlier turn: query MUST be in \`\`\`${fenceTag} with valid ${eff} dialect.${ignoreSettings} Never lead with a fence.`;
    } else if (resolution.applicable && resolution.mode === "migration" && resolution.migrationSource && resolution.migrationTarget) {
      const src = resolution.migrationSource;
      const tgt = resolution.migrationTarget;
      fenceTag = resolution.effectiveFenceTag;
      dbRule = ` Migration from ${src} to ${tgt}: output the converted ${tgt} query in \`\`\`${fenceTag} with valid ${tgt} syntax. Never lead with a fence.`;
    } else if (resolution.applicable && resolution.mode === "comparison" && resolution.comparisonDatabases.length >= 2) {
      fenceTag = "sql";
      dbRule = ` Comparison between ${resolution.comparisonDatabases.join(" and ")}: clearly label each dialect's syntax separately rather than collapsing to one Settings database. Never lead with a fence.`;
    } else if (resolution.applicable && resolution.mode === "generic_sql") {
      fenceTag = "sql";
      const avoid =
        resolution.excludedDatabases.length > 0
          ? ` Do NOT use ${resolution.excludedDatabases.join(" or ")}-specific syntax.`
          : "";
      dbRule = ` Use standard database-agnostic SQL in \`\`\`sql.${avoid} Never lead with a fence.`;
    } else {
      const db = resolution.effectiveDatabase ?? fallbackSettingsDb;
      const fenceDb = databaseLanguageFenceTag(db);
      fenceTag = db ? fenceDb : "sql";
      dbRule = db
        ? ` Say "${db}" or "in ${db}" only in the first spoken sentence (once total for the whole answer — never again after the fence or in version asides). Query in \`\`\`${fenceDb} with ${db} dialect; fence comments describe the example only, not the product name. Never lead with a fence. Unless the question names another database.`
        : "";
    }

    return `DIRECT-ANSWER ILLUSTRATIVE EXAMPLE (THIS-TURN — REQUIRED, outside spoken length):
- FIRST: complete spoken answer only, inside THIS-TURN ANSWER LENGTH (spoken words).
- THEN: you MUST output exactly ONE SQL fence. Skipping the fence fails this turn. Finish the query and close the fence.
- The fence and everything inside it do NOT count toward the spoken word target. Up to 2 short spoken sentences AFTER the fence may explain the query; those count as spoken.
- SQL only, tagged \`${fenceTag}\`. Ignore Settings → Code Language. Never Python, pandas, Java, or a second fence that translates the query. Runnable and minimal — not pseudocode. The fence contains the full query and is never empty.
- On a follow-up, use the tables and columns from the previous answer's example. If none were named, use a minimal schema that matches that example. Do not ask for table names.
- Format: a line with exactly \`\`\`${fenceTag} then the query, then closing \`\`\`. Small schema as SQL comments only if needed.${dbRule}`;
  }

  const shared = `DIRECT-ANSWER ILLUSTRATIVE EXAMPLE (THIS-TURN — REQUIRED, outside spoken length):
- FIRST: complete spoken answer only, inside THIS-TURN ANSWER LENGTH (spoken words).
- THEN: you MUST output exactly ONE fenced example block (see format below). Skipping the fence fails this turn. Finish the example and close the fence; do not stop mid-line or mid-function.
- The fence and everything inside it do NOT count toward the spoken word target. Up to 2 short spoken sentences AFTER the fence may explain the example; those count as spoken.
- ${langRule} Runnable and minimal — not pseudocode unless they allowed it. Never replace the spoken explanation with code alone.`;
  if (kind === "oop") {
    return `${shared}
- Format: a line with exactly \`\`\`${fence} then a tiny class/interface example (Order, Payment — not Animal/Dog unless they used that), then closing \`\`\`. Do not switch to another language unless the question named it.`;
  }
  return `${shared}
- Format: a line with exactly \`\`\`${fence} then the smallest runnable snippet, then closing \`\`\`. Do not switch to another language unless the question named it.`;
}

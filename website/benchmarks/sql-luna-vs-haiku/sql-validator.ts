/**
 * SQL query extractor, deterministic dialect compatibility checker, and
 * isolated SQLite 3.50.4 execution validator (via validate_sql.py).
 *
 * Strictly honest: never claims native PostgreSQL / MS SQL Server / MySQL
 * execution when only SQLite or static dialect validation ran.
 */
import { execFileSync } from "node:child_process";
import path from "node:path";
import type { SqlBenchmarkQuestion, SqlDialect } from "./questions";

export type ExtractedFence = {
  tag: string;
  body: string;
};

export type SqlValidationStatus =
  | "executed_sqlite_pass"
  | "executed_sqlite_mismatch"
  | "executed_sqlite_error"
  | "not_execution_verified_dialect_specific"
  | "not_execution_verified_custom_schema"
  | "skipped_non_select"
  | "no_sql_query"
  | "not_applicable";

export type SqlValidationResult = {
  key: string;
  questionId: string;
  dialect: SqlDialect;
  slot: string;
  expectsSqlQuery: boolean;
  fenceCount: number;
  fenceTags: string[];
  hasNonSqlFence: boolean;
  extractedSql: string | null;
  fenceTagMatchesDialect: boolean | null;
  dialectViolations: string[];
  dialectCompatible: boolean;
  executionStatus: SqlValidationStatus;
  executedOn: string | null;
  semanticMatch: boolean | null;
  rowCount: number;
  executionError: string | null;
  executionNote: string;
};

const FENCE_RE = /```([a-zA-Z0-9_+-]*)[ \t]*\r?\n([\s\S]*?)```/g;
const NON_SQL_TAGS = new Set(["python", "py", "javascript", "js", "typescript", "ts", "java", "go", "cpp", "csharp", "cs", "ruby", "php", "bash", "sh"]);

export function extractFences(answer: string): ExtractedFence[] {
  const out: ExtractedFence[] = [];
  let match: RegExpExecArray | null;
  const re = new RegExp(FENCE_RE.source, "g");
  while ((match = re.exec(answer)) !== null) {
    out.push({
      tag: (match[1] || "").trim().toLowerCase(),
      body: (match[2] || "").trim(),
    });
  }
  return out;
}

function stripSqlComments(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/--[^\n]*/g, " ")
    .trim();
}

function isExpectedFenceTag(tag: string, dialect: SqlDialect): boolean {
  if (dialect === "PostgreSQL") return tag === "postgresql" || tag === "postgres" || tag === "pgsql";
  if (dialect === "Microsoft SQL Server") return tag === "tsql" || tag === "mssql" || tag === "sqlserver";
  return tag === "mysql";
}

function isWrongDialectFenceTag(tag: string, dialect: SqlDialect): boolean {
  if (!tag || tag === "sql") return false;
  const knownDialectTags = new Set(["postgresql", "postgres", "pgsql", "tsql", "mssql", "sqlserver", "mysql", "mariadb", "oracle", "sqlite"]);
  return knownDialectTags.has(tag) && !isExpectedFenceTag(tag, dialect);
}

/** Deterministic dialect compatibility rules applied to extracted SQL (and dialect-specific claims in query text). */
export function checkDialectCompatibility(
  sql: string | null,
  fenceTags: string[],
  dialect: SqlDialect,
): { violations: string[]; fenceTagMatchesDialect: boolean | null } {
  const violations: string[] = [];

  for (const tag of fenceTags) {
    if (NON_SQL_TAGS.has(tag)) {
      violations.push(`non-SQL fence tag \`${tag}\` in SQL answer`);
    } else if (isWrongDialectFenceTag(tag, dialect)) {
      violations.push(`wrong dialect fence tag \`${tag}\` for ${dialect}`);
    }
  }

  const sqlTags = fenceTags.filter((t) => !NON_SQL_TAGS.has(t));
  const fenceTagMatchesDialect =
    sqlTags.length === 0 ? null : sqlTags.every((t) => isExpectedFenceTag(t, dialect));

  if (!sql) return { violations, fenceTagMatchesDialect };
  const cleaned = stripSqlComments(sql);

  if (dialect === "PostgreSQL") {
    if (/\bSELECT\s+(?:DISTINCT\s+)?TOP\s*\(?\s*\d+/i.test(cleaned)) {
      violations.push("uses SQL Server TOP syntax in PostgreSQL");
    }
    if (/\bGETDATE\s*\(\s*\)|\bGETUTCDATE\s*\(\s*\)|\bSYSDATETIME\s*\(\s*\)/i.test(cleaned)) {
      violations.push("uses SQL Server GETDATE()/SYSDATETIME() in PostgreSQL");
    }
    if (/\bDATEADD\s*\(|\bDATEDIFF\s*\(/i.test(cleaned)) {
      violations.push("uses SQL Server DATEADD/DATEDIFF in PostgreSQL");
    }
    if (/\bISNULL\s*\(/i.test(cleaned)) {
      violations.push("uses SQL Server ISNULL() instead of COALESCE() in PostgreSQL");
    }
    if (/\bDATE_SUB\s*\(|\bDATE_ADD\s*\(|\bCURDATE\s*\(\s*\)/i.test(cleaned)) {
      violations.push("uses MySQL DATE_SUB/DATE_ADD/CURDATE in PostgreSQL");
    }
    if (/\bGROUP_CONCAT\s*\(/i.test(cleaned)) {
      violations.push("uses MySQL GROUP_CONCAT instead of STRING_AGG in PostgreSQL");
    }
    if (/\bIFNULL\s*\(/i.test(cleaned)) {
      violations.push("uses MySQL IFNULL() instead of COALESCE() in PostgreSQL");
    }
    if (/\bAUTO_INCREMENT\b/i.test(cleaned)) {
      violations.push("uses MySQL AUTO_INCREMENT in PostgreSQL");
    }
    if (/\bINTERVAL\s+\d+\s+(?:DAY|DAYS|MONTH|YEAR)\b/i.test(cleaned)) {
      violations.push("uses unquoted MySQL INTERVAL N DAY syntax in PostgreSQL (requires INTERVAL 'N days')");
    }
    if (/`[a-zA-Z_][a-zA-Z0-9_]*`/.test(cleaned)) {
      violations.push("uses MySQL backtick identifier quoting in PostgreSQL");
    }
  } else if (dialect === "Microsoft SQL Server") {
    if (/\bLIMIT\s+\d+/i.test(cleaned)) {
      violations.push("uses LIMIT (PostgreSQL/MySQL) in Microsoft SQL Server (requires TOP or OFFSET ... FETCH)");
    }
    if (/\bNOW\s*\(\s*\)|\bCURDATE\s*\(\s*\)|\bCURRENT_DATE\b/i.test(cleaned)) {
      violations.push("uses NOW()/CURDATE()/CURRENT_DATE in Microsoft SQL Server (use GETDATE()/CAST(GETDATE() AS DATE))");
    }
    if (/\bINTERVAL\s+['\d]/i.test(cleaned)) {
      violations.push("uses INTERVAL syntax in Microsoft SQL Server (use DATEADD)");
    }
    if (/\bDATE_SUB\s*\(|\bDATE_ADD\s*\(/i.test(cleaned)) {
      violations.push("uses MySQL DATE_SUB/DATE_ADD in Microsoft SQL Server");
    }
    if (/\bGROUP_CONCAT\s*\(/i.test(cleaned)) {
      violations.push("uses MySQL GROUP_CONCAT in Microsoft SQL Server (use STRING_AGG)");
    }
    if (/\bIFNULL\s*\(/i.test(cleaned)) {
      violations.push("uses MySQL IFNULL in Microsoft SQL Server (use ISNULL/COALESCE)");
    }
    if (/\bWITH\s+RECURSIVE\b/i.test(cleaned)) {
      violations.push("uses WITH RECURSIVE in Microsoft SQL Server (T-SQL forbids the RECURSIVE keyword; use WITH)");
    }
    if (/\bILIKE\b|\bDISTINCT\s+ON\b|\bSERIAL\b|\bAUTO_INCREMENT\b/i.test(cleaned)) {
      violations.push("uses non-T-SQL keyword (ILIKE / DISTINCT ON / SERIAL / AUTO_INCREMENT)");
    }
    if (/::[a-zA-Z_]+/.test(cleaned)) {
      violations.push("uses PostgreSQL :: cast operator in Microsoft SQL Server (use CAST/CONVERT)");
    }
    if (/\bNULLS\s+(?:FIRST|LAST)\b/i.test(cleaned)) {
      violations.push("uses NULLS FIRST/LAST in Microsoft SQL Server (unsupported in T-SQL)");
    }
    if (/`[a-zA-Z_][a-zA-Z0-9_]*`/.test(cleaned)) {
      violations.push("uses MySQL backtick quoting in Microsoft SQL Server");
    }
  } else if (dialect === "MySQL") {
    if (/\bSELECT\s+(?:DISTINCT\s+)?TOP\s*\(?\s*\d+/i.test(cleaned)) {
      violations.push("uses SQL Server TOP syntax in MySQL");
    }
    if (/\bGETDATE\s*\(\s*\)|\bGETUTCDATE\s*\(\s*\)|\bSYSDATETIME\s*\(\s*\)/i.test(cleaned)) {
      violations.push("uses SQL Server GETDATE()/SYSDATETIME() in MySQL");
    }
    if (/\bDATEADD\s*\(/i.test(cleaned)) {
      violations.push("uses SQL Server DATEADD in MySQL (use DATE_ADD/DATE_SUB)");
    }
    if (/\bISNULL\s*\([^,]+,/i.test(cleaned)) {
      violations.push("uses 2-argument SQL Server ISNULL(a, b) in MySQL (MySQL ISNULL takes 1 arg; use COALESCE/IFNULL)");
    }
    if (/\bSTRING_AGG\s*\(/i.test(cleaned)) {
      violations.push("uses STRING_AGG in MySQL (use GROUP_CONCAT)");
    }
    if (/\bILIKE\b|\bDISTINCT\s+ON\b/i.test(cleaned)) {
      violations.push("uses PostgreSQL ILIKE/DISTINCT ON in MySQL");
    }
    if (/::[a-zA-Z_]+/.test(cleaned)) {
      violations.push("uses PostgreSQL :: cast operator in MySQL");
    }
    if (/\bFULL\s+(?:OUTER\s+)?JOIN\b/i.test(cleaned)) {
      violations.push("uses FULL OUTER JOIN in MySQL query (unsupported natively in MySQL)");
    }
    if (/\bNULLS\s+(?:FIRST|LAST)\b/i.test(cleaned)) {
      violations.push("uses NULLS FIRST/LAST in MySQL (unsupported in MySQL)");
    }
    if (/\bINTERVAL\s+'[^']+'/i.test(cleaned)) {
      violations.push("uses PostgreSQL quoted INTERVAL '30 days' syntax in MySQL (requires INTERVAL 30 DAY)");
    }
    if (/\bOFFSET\s+\d+\s+ROWS?\s+FETCH\b/i.test(cleaned)) {
      violations.push("uses SQL Server OFFSET...FETCH in MySQL (use LIMIT ... OFFSET ...)");
    }
  }

  return { violations, fenceTagMatchesDialect };
}

type PythonValidateRow = {
  key: string;
  status: SqlValidationStatus;
  executedOn: string | null;
  semanticMatch: boolean | null;
  rowCount: number;
  error: string | null;
  note: string;
};

export function validateSqlAnswersBatch(
  items: Array<{
    key: string;
    question: SqlBenchmarkQuestion;
    dialect: SqlDialect;
    slot: string;
    answer: string;
  }>,
): Map<string, SqlValidationResult> {
  const preParsed = items.map((item) => {
    const fences = extractFences(item.answer);
    const fenceTags = fences.map((f) => f.tag);
    const hasNonSqlFence = fenceTags.some((t) => NON_SQL_TAGS.has(t));
    const sqlFences = fences.filter((f) => !NON_SQL_TAGS.has(f.tag));
    const extractedSql = sqlFences[0]?.body ?? null;
    const { violations, fenceTagMatchesDialect } = checkDialectCompatibility(
      extractedSql,
      fenceTags,
      item.dialect,
    );
    return {
      item,
      fences,
      fenceTags,
      hasNonSqlFence,
      extractedSql,
      violations,
      fenceTagMatchesDialect,
    };
  });

  const pyJobs = preParsed
    .filter((p) => p.extractedSql !== null)
    .map((p) => ({
      key: p.item.key,
      sql: p.extractedSql,
      dialect: p.item.dialect,
      validationCaseId: p.item.question.validationCaseId ?? null,
    }));

  const pyResultByKey = new Map<string, PythonValidateRow>();
  if (pyJobs.length > 0) {
    const scriptPath = path.join(
      process.cwd(),
      "benchmarks",
      "sql-luna-vs-haiku",
      "validate_sql.py",
    );
    const stdout = execFileSync("python", [scriptPath], {
      input: JSON.stringify(pyJobs),
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    });
    const parsed = JSON.parse(stdout) as PythonValidateRow[];
    for (const row of parsed) {
      pyResultByKey.set(row.key, row);
    }
  }

  const out = new Map<string, SqlValidationResult>();
  for (const p of preParsed) {
    const py = pyResultByKey.get(p.item.key);
    const executionStatus: SqlValidationStatus = !p.extractedSql
      ? p.item.question.expectsSqlQuery
        ? "no_sql_query"
        : "not_applicable"
      : py?.status ?? "no_sql_query";

    out.set(p.item.key, {
      key: p.item.key,
      questionId: p.item.question.id,
      dialect: p.item.dialect,
      slot: p.item.slot,
      expectsSqlQuery: p.item.question.expectsSqlQuery,
      fenceCount: p.fences.length,
      fenceTags: p.fenceTags,
      hasNonSqlFence: p.hasNonSqlFence,
      extractedSql: p.extractedSql,
      fenceTagMatchesDialect: p.fenceTagMatchesDialect,
      dialectViolations: p.violations,
      dialectCompatible: p.violations.length === 0,
      executionStatus,
      executedOn: py?.executedOn ?? null,
      semanticMatch: py?.semanticMatch ?? null,
      rowCount: py?.rowCount ?? 0,
      executionError: py?.error ?? null,
      executionNote:
        py?.note ??
        (p.item.question.expectsSqlQuery
          ? "No SQL query generated for a query-writing question."
          : "Conceptual question — no SQL execution required."),
    });
  }
  return out;
}

/**
 * Dynamic Database Dialect Detection & Resolution Layer.
 *
 * Priority:
 *   1. Explicit database context in the current question (override, comparison, migration, negation)
 *      — or unambiguous continuation of an earlier database discussion in the active thread.
 *   2. Database preference selected in Settings (default preference, never a hard override).
 *   3. Generic SQL (database-agnostic when no database is specified or selected).
 *
 * Stateless & per-question: never mutates user Settings or cross-session state.
 */
import { isPromptLoggingEnabled } from "@/lib/prompt-debug";

export type DatabaseDialectId =
  | "postgresql"
  | "mysql"
  | "sql_server"
  | "oracle"
  | "sqlite"
  | "mariadb"
  | "mongodb"
  | "snowflake"
  | "bigquery"
  | "redshift"
  | "redis"
  | "elasticsearch"
  | "cassandra"
  | "dynamodb"
  | "clickhouse"
  | "cockroachdb"
  | "duckdb"
  | "neo4j"
  | "cosmosdb";

export type DatabaseDialectResolutionMode =
  | "override_from_question"
  | "explicit_matches_settings"
  | "thread_continuation"
  | "comparison"
  | "migration"
  | "settings_default"
  | "generic_sql"
  | "not_applicable";

export type DetectedDialectMention = {
  id: DatabaseDialectId;
  label: string;
  matchedText: string;
  index: number;
  source: "explicit_name" | "syntax_clue";
  negated: boolean;
};

export type DatabaseDialectResolution = {
  /** True when database dialect guidance applies to this turn. */
  applicable: boolean;
  mode: DatabaseDialectResolutionMode;
  /** Raw Settings → Database Language preference (null if unset). */
  settingsDatabase: string | null;
  settingsDialectId: DatabaseDialectId | null;
  /** Primary database detected from the current question (or null). */
  detectedDatabase: string | null;
  detectedDialectId: DatabaseDialectId | null;
  /** Effective database dialect to use for this turn (null for comparison / generic / n/a). */
  effectiveDatabase: string | null;
  effectiveDialectId: DatabaseDialectId | null;
  /** Markdown code fence tag for the effective dialect. */
  effectiveFenceTag: string;
  /** Populated when mode === "comparison" (2+ databases compared). */
  comparisonDatabases: string[];
  /** Populated when mode === "migration" (source -> target conversion). */
  migrationSource: string | null;
  migrationTarget: string | null;
  /** Databases explicitly negated by the question (e.g. "Do not use MySQL"). */
  excludedDatabases: string[];
  detectionSource:
    | "explicit_name"
    | "syntax_clue"
    | "thread_context"
    | "settings"
    | "generic"
    | "none";
  reason: string;
};

type DialectSpec = {
  id: DatabaseDialectId;
  label: string;
  fenceTag: string;
  /** Explicit database name / unambiguous alias patterns (global regex). */
  explicitPatterns: readonly RegExp[];
  /**
   * Unambiguous dialect-exclusive syntax/internal clues (never generic keywords like LIMIT/OFFSET/JOIN).
   * Only consulted when no explicit database name is present.
   */
  syntaxPatterns?: readonly RegExp[];
  /** Optional contextual validator for a match (e.g. ignore "snowflake schema" or "work at Oracle"). */
  acceptMatch?: (text: string, match: RegExpExecArray) => boolean;
  /** Concise dialect-compatibility guardrail injected into prompts when this dialect is active. */
  compatibilityNote: string;
};

const ORACLE_EMPLOYER_CONTEXT_RE =
  /\b(?:work(?:ed|ing)?\s+(?:at|for)|join(?:ed|ing)?|interview(?:ed|ing)?\s+(?:at|with|for)|offer\s+from|role\s+at|position\s+at|job\s+at|company|corporation|employer)\s+oracle\b|\boracle\s+(?:corporation|corp\b|interview|recruiter|hiring|job|role|team)\b/i;

const ORACLE_DB_CONTEXT_RE =
  /\b(?:sql|pl\/?sql|pl\s+sql|quer(?:y|ies)|databases?|db\b|tables?|index(?:es|ing)?|transactions?|isolation|acid|mvcc|deadlocks?|locks?|commit|rollback|stored\s+procedures?|triggers?|functions?|schemas?|views?|cursors?|sequences?|partitions?|joins?|ctes?|replication|sharding|pagination|rownum|nvl2?|fetch\s+first|syntax|migrat(?:e|ing|ion)|convert(?:ing)?|compar(?:e|ing)|versus|vs\.?|difference|implement|write|explain|in\s+oracle|using\s+oracle|with\s+oracle|oracle\s+(?:database|db|sql|index(?:es|ing)?|transactions?|quer(?:y|ies)|syntax|tables?|locks?|mvcc))\b/i;

const REDIS_DB_CONTEXT_RE =
  /\b(?:persist|persistence|replication|aof\b|rdb\b|key[- ]value|data\s+structure\s+store|database|eviction|in\s+redis|using\s+redis)\b/i;

const DIALECT_SPECS: readonly DialectSpec[] = [
  {
    id: "sql_server",
    label: "Microsoft SQL Server",
    fenceTag: "tsql",
    explicitPatterns: [
      /\bmicrosoft\s+sql\s*server\b/gi,
      /\bms\s*sql\s*server\b/gi,
      /\bmssql\b/gi,
      /\bms\s+sql\b/gi,
      /\bsql\s*server\b/gi,
      /\bt-?sql\b/gi,
      /\btransact-?sql\b/gi,
      /\bssms\b/gi,
    ],
    syntaxPatterns: [
      /\bselect\s+top\s+(?:\(\s*\d+\s*\)|\d+)\b/gi,
      /\bwith\s*\(\s*nolock\s*\)/gi,
      /\bset\s+nocount\s+on\b/gi,
      /\bscope_identity\s*\(\s*\)/gi,
      /\bsp_executesql\b/gi,
      /\bsysdatetime\s*\(\s*\)/gi,
      /\bnvarchar\s*\(\s*max\s*\)/gi,
      /\btempdb\b/gi,
    ],
    compatibilityNote:
      "Use valid Microsoft SQL Server (T-SQL) conventions: IDENTITY(seed,increment), TOP or OFFSET ... FETCH NEXT, ISNULL()/COALESCE(), GETDATE()/DATEADD()/DATEDIFF(), STRING_AGG(), WITH (without RECURSIVE) for recursive CTEs, and T-SQL stored procedures (CREATE PROCEDURE ... AS BEGIN ... END). Do not use LIMIT, AUTO_INCREMENT, SERIAL, or PostgreSQL/MySQL syntax.",
  },
  {
    id: "postgresql",
    label: "PostgreSQL",
    fenceTag: "postgresql",
    explicitPatterns: [
      /\bpostgresql\b/gi,
      /\bpostgre\s+sql\b/gi,
      /\bpostgres\b/gi,
      /\bpgsql\b/gi,
      /\bpl\/?pgsql\b/gi,
      /\bpsql\b/gi,
    ],
    syntaxPatterns: [
      /\bjsonb\b/gi,
      /\bbigserial\b/gi,
      /\bsmallserial\b/gi,
      /\bilike\b/gi,
      /\bdistinct\s+on\s*\(/gi,
      /\bgenerate_series\s*\(/gi,
      /\bpg_stat_statements\b/gi,
      /\bautovacuum\b/gi,
      /\b(?:insert|update|delete)\b[\s\S]{0,80}\breturning\b/gi,
    ],
    compatibilityNote:
      "Use valid PostgreSQL conventions: GENERATED AS IDENTITY / SERIAL, LIMIT/OFFSET, COALESCE(), RETURNING, STRING_AGG(), CURRENT_DATE - INTERVAL '...', ILIKE, JSONB, and PL/pgSQL functions/procedures. Do not use TOP, AUTO_INCREMENT, NVL, ROWNUM, or MySQL/SQL Server-only syntax.",
  },
  {
    id: "mysql",
    label: "MySQL",
    fenceTag: "mysql",
    explicitPatterns: [
      /\bmysql\b/gi,
      /\bmy\s+sql\b/gi,
      /\bmy\s+sequel\b/gi,
      /\binnodb\b/gi,
      /\bmyisam\b/gi,
      /\bmysqldump\b/gi,
    ],
    syntaxPatterns: [
      /\bauto_increment\b/gi,
      /\bgroup_concat\s*\(/gi,
      /\bon\s+duplicate\s+key\s+update\b/gi,
      /\bstraight_join\b/gi,
      /\bshow\s+engine\s+innodb\b/gi,
    ],
    compatibilityNote:
      "Use valid MySQL conventions: AUTO_INCREMENT, LIMIT/OFFSET, IFNULL()/COALESCE(), NOW()/DATE_SUB(), GROUP_CONCAT(), InnoDB storage/locking semantics, and MySQL-compatible stored procedures (BEGIN ... END / DELIMITER). Do not use PostgreSQL :: casts, SERIAL, RETURNING, FULL OUTER JOIN (emulate via UNION), NULLS LAST, TOP, or Oracle ROWNUM/NVL.",
  },
  {
    id: "oracle",
    label: "Oracle",
    fenceTag: "oracle",
    explicitPatterns: [
      /\boracle\s+(?:database|db|sql)\b/gi,
      /\bpl\/?sql\b/gi,
      /\bpl\s+sql\b/gi,
      /\boracle\b/gi,
    ],
    syntaxPatterns: [
      /\brownum\b/gi,
      /\bnvl2?\s*\(/gi,
      /\bconnect\s+by\b/gi,
      /\bfrom\s+dual\b/gi,
      /\bsys_refcursor\b/gi,
      /\bdbms_output\b/gi,
      /\bvarchar2\b/gi,
    ],
    acceptMatch(text, match) {
      if (match[0].toLowerCase() !== "oracle") return true;
      if (ORACLE_EMPLOYER_CONTEXT_RE.test(text) && !ORACLE_DB_CONTEXT_RE.test(text)) {
        return false;
      }
      // Reject cryptography "random oracle" when no DB context exists.
      if (/\brandom\s+oracle\b/i.test(text) && !ORACLE_DB_CONTEXT_RE.test(text)) {
        return false;
      }
      return ORACLE_DB_CONTEXT_RE.test(text);
    },
    compatibilityNote:
      "Use valid Oracle Database / PL/SQL conventions: FETCH FIRST N ROWS ONLY or ROWNUM, NVL()/COALESCE(), SYSDATE, VARCHAR2/NUMBER, FROM DUAL where required, LISTAGG(), GENERATED AS IDENTITY / sequences, and PL/SQL procedures (CREATE OR REPLACE PROCEDURE ... IS BEGIN ... END;). Do not use LIMIT, AUTO_INCREMENT, SERIAL, or TOP. Tag the code fence oracle, never sql.",
  },
  {
    id: "sqlite",
    label: "SQLite",
    fenceTag: "sql",
    explicitPatterns: [
      /\bsqlite3?\b/gi,
      /\bsql\s*lite\b/gi,
      /\bsequel\s*lite\b/gi,
    ],
    syntaxPatterns: [
      /\bsqlite_master\b/gi,
      /\bpragma\s+(?:table_info|journal_mode|foreign_keys)\b/gi,
    ],
    compatibilityNote:
      "Use valid SQLite conventions: INTEGER PRIMARY KEY AUTOINCREMENT, LIMIT/OFFSET, IFNULL()/COALESCE(), strftime(), GROUP_CONCAT(), and SQLite storage/typing semantics (note SQLite does not support stored procedures).",
  },
  {
    id: "mariadb",
    label: "MariaDB",
    fenceTag: "mysql",
    explicitPatterns: [/\bmariadb\b/gi, /\bmaria\s+db\b/gi],
    compatibilityNote:
      "Use valid MariaDB conventions: AUTO_INCREMENT, LIMIT/OFFSET, IFNULL()/COALESCE(), GROUP_CONCAT(), MariaDB-compatible stored routines, and MariaDB features (including RETURNING where applicable).",
  },
  {
    id: "mongodb",
    label: "MongoDB",
    fenceTag: "javascript",
    explicitPatterns: [/\bmongodb\b/gi, /\bmongo\s*db\b/gi, /\bmongo\b/gi],
    syntaxPatterns: [
      /\bdb\.[a-z_][a-z0-9_]*\.(?:find|findOne|aggregate|insertOne|updateOne|deleteOne)\s*\(/gi,
    ],
    compatibilityNote:
      "Use native MongoDB query and aggregation pipeline syntax (e.g., db.collection.find(), aggregate([{ $match }, { $group }, { $lookup }]), ObjectId, B-tree/compound indexes) — not relational SQL unless comparing with SQL.",
  },
  {
    id: "snowflake",
    label: "Snowflake",
    fenceTag: "sql",
    explicitPatterns: [/\bsnowflake\b/gi, /\bsnowsql\b/gi, /\bsnowpipe\b/gi],
    syntaxPatterns: [/\blateral\s+flatten\b/gi],
    acceptMatch(text, match) {
      if (match[0].toLowerCase() !== "snowflake") return true;
      // "snowflake schema" (vs star schema) is a dimensional-modeling concept, not the Snowflake engine.
      const after = text.slice(match.index + match[0].length, match.index + match[0].length + 14);
      if (/^\s+schema\b/i.test(after)) return false;
      return true;
    },
    compatibilityNote:
      "Use valid Snowflake SQL conventions: AUTOINCREMENT/IDENTITY, LIMIT, QUALIFY, COALESCE()/NVL()/IFF(), DATEADD(), VARIANT/FLATTEN, and Snowflake micro-partitioning/clustering semantics.",
  },
  {
    id: "bigquery",
    label: "BigQuery",
    fenceTag: "sql",
    explicitPatterns: [
      /\bgoogle\s+bigquery\b/gi,
      /\bbigquery\b/gi,
      /\bbig\s+query\b/gi,
    ],
    syntaxPatterns: [/\bsafe_divide\s*\(/gi],
    compatibilityNote:
      "Use valid Google BigQuery Standard SQL (GoogleSQL) conventions: LIMIT, IFNULL()/COALESCE(), SAFE_DIVIDE(), DATE_SUB()/TIMESTAMP_DIFF(), UNNEST(), STRUCT/ARRAY, QUALIFY, and BigQuery partitioning/clustering semantics.",
  },
  {
    id: "redshift",
    label: "Amazon Redshift",
    fenceTag: "sql",
    explicitPatterns: [
      /\bamazon\s+redshift\b/gi,
      /\baws\s+redshift\b/gi,
      /\bredshift\b/gi,
    ],
    syntaxPatterns: [/\b(?:distkey|sortkey|diststyle)\b/gi],
    compatibilityNote:
      "Use valid Amazon Redshift SQL conventions: IDENTITY(seed,step), LIMIT, COALESCE()/NVL(), DATEADD()/DATEDIFF(), LISTAGG(), DISTKEY/SORTKEY, and columnar MPP execution semantics.",
  },
  {
    id: "redis",
    label: "Redis",
    fenceTag: "text",
    explicitPatterns: [/\bredis(?:db)?\b/gi],
    acceptMatch(text) {
      return REDIS_DB_CONTEXT_RE.test(text);
    },
    compatibilityNote:
      "Use valid Redis commands, data structures, persistence (RDB/AOF), and eviction/replication semantics.",
  },
  {
    id: "elasticsearch",
    label: "Elasticsearch",
    fenceTag: "json",
    explicitPatterns: [/\belasticsearch\b/gi, /\belastic\s+search\b/gi],
    compatibilityNote:
      "Use valid Elasticsearch Query DSL (JSON), mappings, analyzers, inverted-index, and shard/replica semantics.",
  },
  {
    id: "cassandra",
    label: "Cassandra",
    fenceTag: "sql",
    explicitPatterns: [/\bapache\s+cassandra\b/gi, /\bcassandra\b/gi],
    compatibilityNote:
      "Use valid Apache Cassandra CQL and wide-column partitioning, clustering key, and tunable consistency semantics.",
  },
  {
    id: "dynamodb",
    label: "DynamoDB",
    fenceTag: "json",
    explicitPatterns: [/\bamazon\s+dynamodb\b/gi, /\baws\s+dynamodb\b/gi, /\bdynamodb\b/gi],
    compatibilityNote:
      "Use valid Amazon DynamoDB partition/sort key design, GSI/LSI, and DynamoDB API/PartiQL semantics.",
  },
  {
    id: "clickhouse",
    label: "ClickHouse",
    fenceTag: "sql",
    explicitPatterns: [/\bclickhouse\b/gi],
    compatibilityNote:
      "Use valid ClickHouse SQL, MergeTree engine, ORDER BY sorting key, and columnar analytics semantics.",
  },
  {
    id: "cockroachdb",
    label: "CockroachDB",
    fenceTag: "postgresql",
    explicitPatterns: [/\bcockroachdb\b/gi, /\bcockroach\s+db\b/gi],
    compatibilityNote:
      "Use valid CockroachDB PostgreSQL-compatible SQL and distributed Raft/Serializable transaction semantics.",
  },
  {
    id: "duckdb",
    label: "DuckDB",
    fenceTag: "sql",
    explicitPatterns: [/\bduckdb\b/gi],
    compatibilityNote:
      "Use valid DuckDB SQL and vectorized in-process analytical execution semantics.",
  },
  {
    id: "neo4j",
    label: "Neo4j",
    fenceTag: "cypher",
    explicitPatterns: [/\bneo4j\b/gi],
    compatibilityNote:
      "Use valid Neo4j Cypher query syntax (MATCH, WHERE, RETURN, MERGE) and graph modeling semantics.",
  },
  {
    id: "cosmosdb",
    label: "Cosmos DB",
    fenceTag: "sql",
    explicitPatterns: [/\bazure\s+cosmos\s*db\b/gi, /\bcosmos\s*db\b/gi],
    compatibilityNote:
      "Use valid Azure Cosmos DB NoSQL API query syntax, partition keys, and consistency level semantics.",
  },
];

const SPEC_BY_ID = new Map<DatabaseDialectId, DialectSpec>(
  DIALECT_SPECS.map((spec) => [spec.id, spec]),
);

/** Map a Settings label or raw database string to a canonical dialect id + label. */
export function canonicalizeDatabaseName(
  raw?: string | null,
): { id: DatabaseDialectId; label: string } | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();

  if (lower.includes("sql server") || lower.includes("mssql") || /\bt-?sql\b/.test(lower) || lower.includes("transact")) {
    return { id: "sql_server", label: "Microsoft SQL Server" };
  }
  if (lower.includes("postgres") || lower === "pgsql" || lower.includes("pl/pgsql")) {
    return { id: "postgresql", label: "PostgreSQL" };
  }
  if (lower.includes("mariadb") || lower.includes("maria db")) {
    return { id: "mariadb", label: "MariaDB" };
  }
  if (lower.includes("mysql") || lower.includes("my sql") || lower.includes("my sequel")) {
    return { id: "mysql", label: "MySQL" };
  }
  if (lower.includes("oracle") || lower.includes("pl/sql") || lower === "plsql") {
    return { id: "oracle", label: "Oracle" };
  }
  if (lower.includes("sqlite") || lower.includes("sql lite") || lower.includes("sequel lite")) {
    return { id: "sqlite", label: "SQLite" };
  }
  if (lower.includes("mongo")) {
    return { id: "mongodb", label: "MongoDB" };
  }
  if (lower.includes("snowflake")) {
    return { id: "snowflake", label: "Snowflake" };
  }
  if (lower.includes("bigquery") || lower.includes("big query")) {
    return { id: "bigquery", label: "BigQuery" };
  }
  if (lower.includes("redshift")) {
    return { id: "redshift", label: "Amazon Redshift" };
  }
  if (lower.includes("redis")) {
    return { id: "redis", label: "Redis" };
  }
  if (lower.includes("elasticsearch") || lower.includes("elastic search")) {
    return { id: "elasticsearch", label: "Elasticsearch" };
  }
  if (lower.includes("cassandra")) {
    return { id: "cassandra", label: "Cassandra" };
  }
  if (lower.includes("dynamodb")) {
    return { id: "dynamodb", label: "DynamoDB" };
  }
  if (lower.includes("clickhouse")) {
    return { id: "clickhouse", label: "ClickHouse" };
  }
  if (lower.includes("cockroach")) {
    return { id: "cockroachdb", label: "CockroachDB" };
  }
  if (lower.includes("duckdb")) {
    return { id: "duckdb", label: "DuckDB" };
  }
  if (lower.includes("neo4j")) {
    return { id: "neo4j", label: "Neo4j" };
  }
  if (lower.includes("cosmos")) {
    return { id: "cosmosdb", label: "Cosmos DB" };
  }
  return null;
}

/** Markdown fence tag for any canonical dialect ID or Settings label. */
export function databaseDialectFenceTag(dialectOrLabel?: string | null): string {
  const trimmed = dialectOrLabel?.trim();
  if (!trimmed) return "sql";
  const canon = canonicalizeDatabaseName(trimmed);
  if (canon) {
    return SPEC_BY_ID.get(canon.id)?.fenceTag ?? "sql";
  }
  return "sql";
}

/** Concise dialect compatibility rule for prompts when a specific dialect is active. */
export function dialectCompatibilityNote(dialectId?: DatabaseDialectId | null): string {
  if (!dialectId) return "";
  return SPEC_BY_ID.get(dialectId)?.compatibilityNote ?? "";
}

/**
 * Determine whether a mention at `index` in `text` is negated
 * (e.g. "Do not use MySQL", "not MySQL", "instead of MySQL", "without using Oracle").
 */
function isNegatedMention(text: string, index: number): boolean {
  const windowStart = Math.max(0, index - 70);
  const rawBefore = text.slice(windowStart, index);

  // Stop at sentence/clause boundaries so "Do not use MySQL; use PostgreSQL" does not negate PostgreSQL.
  const clauseMatch = rawBefore.match(/(?:^|[.;!?\n—–]|\bbut\b|\bhowever\b|,\s*(?:use|write|give|answer|prefer|switch|stick|do|show)\b)([^.;!?\n—–]*)$/i);
  const clause = clauseMatch ? clauseMatch[1]! : rawBefore;

  // Also cut off after a positive switching verb ("Avoid MySQL and write it in Oracle").
  const afterPositivePivot = clause.replace(
    /^[\s\S]*\b(?:and|then)\s+(?:use|write|give|answer|provide|show|switch\s+to|prefer)\b/i,
    "",
  );
  const target = afterPositivePivot;

  if (
    /\b(?:do\s+not|don'?t|never|avoid(?:ing)?|without(?:\s+using)?|instead\s+of|rather\s+than|other\s+than|except(?:\s+for)?|ignore|skip|exclude)\b(?:\s+(?:use|using|write|writing|give|giving|answer|answering|provide|providing|show|showing|output|outputting|me|us|it|this|that|a|an|the|in|with|any|syntax|from|for|query|queries|answer|dialect|style)){0,6}\s*$/i.test(
      target,
    )
  ) {
    return true;
  }

  if (/\b(?:not|no)\s+(?:in\s+|using\s+|with\s+|for\s+|a\s+|an\s+|the\s+)?$/i.test(target)) {
    return true;
  }

  return false;
}

/** Scan text for database mentions (explicit names/aliases first, then exclusive syntax clues). */
export function detectDatabaseMentions(text: string): {
  explicit: DetectedDialectMention[];
  syntax: DetectedDialectMention[];
} {
  const t = text.trim();
  if (!t || t.length > 12_000) return { explicit: [], syntax: [] };

  const rawExplicit: DetectedDialectMention[] = [];
  for (const spec of DIALECT_SPECS) {
    for (const pattern of spec.explicitPatterns) {
      const re = new RegExp(pattern.source, pattern.flags);
      let m: RegExpExecArray | null;
      while ((m = re.exec(t)) !== null) {
        if (spec.acceptMatch && !spec.acceptMatch(t, m)) continue;
        rawExplicit.push({
          id: spec.id,
          label: spec.label,
          matchedText: m[0],
          index: m.index,
          source: "explicit_name",
          negated: isNegatedMention(t, m.index),
        });
      }
    }
  }

  // Sort by position, prefer longer spans when overlapping (e.g. "Microsoft SQL Server" over "SQL Server").
  rawExplicit.sort((a, b) => a.index - b.index || b.matchedText.length - a.matchedText.length);
  const dedupedSpans: DetectedDialectMention[] = [];
  for (const item of rawExplicit) {
    const overlaps = dedupedSpans.some(
      (prev) =>
        item.index >= prev.index && item.index < prev.index + prev.matchedText.length,
    );
    if (!overlaps) dedupedSpans.push(item);
  }

  // Propagate coordinated negation: "Do not use MySQL or Oracle; use PostgreSQL"
  // Do NOT propagate across a bare comma ("No MySQL, PostgreSQL please.").
  for (let i = 1; i < dedupedSpans.length; i += 1) {
    const prev = dedupedSpans[i - 1]!;
    const curr = dedupedSpans[i]!;
    if (prev.negated && !curr.negated) {
      const between = t.slice(prev.index + prev.matchedText.length, curr.index);
      if (/^\s*(?:,?\s*(?:or|nor)|and)\s*$/i.test(between)) {
        curr.negated = true;
      }
    }
  }

  const rawSyntax: DetectedDialectMention[] = [];
  for (const spec of DIALECT_SPECS) {
    if (!spec.syntaxPatterns) continue;
    for (const pattern of spec.syntaxPatterns) {
      const re = new RegExp(pattern.source, pattern.flags);
      let m: RegExpExecArray | null;
      while ((m = re.exec(t)) !== null) {
        rawSyntax.push({
          id: spec.id,
          label: spec.label,
          matchedText: m[0],
          index: m.index,
          source: "syntax_clue",
          negated: isNegatedMention(t, m.index),
        });
      }
    }
  }
  rawSyntax.sort((a, b) => a.index - b.index || b.matchedText.length - a.matchedText.length);

  return { explicit: dedupedSpans, syntax: rawSyntax };
}

const MIGRATION_VERB_RE =
  /\b(?:migrat(?:e|ing|ion)|convert(?:ing|ed|sion)?|translat(?:e|ing|ed|ion)|rewrit(?:e|ing|ten)|port(?:ing|ed)?|mov(?:e|ing)\s+(?:from|to)|switch(?:ing)?\s+(?:from|to)|adapt(?:ing)?|transform(?:ing)?)\b/i;

const COMPARISON_CUE_RE =
  /\b(?:vs\.?|versus|difference(?:s)?\s+between|differ(?:s|ence)?\s+(?:between|from)|compar(?:e|ing|ison)|contrast(?:ing)?|pros\s+and\s+cons|when\s+(?:would|should)\s+(?:you|we)\s+(?:choose|pick|use)|which\s+(?:is|one\s+is)\s+better|over\b)\b/i;

function detectMigrationPair(
  text: string,
  orderedPositive: DetectedDialectMention[],
): { source: DetectedDialectMention; target: DetectedDialectMention } | null {
  if (orderedPositive.length < 2) return null;
  if (!MIGRATION_VERB_RE.test(text)) return null;

  const first = orderedPositive[0]!;
  const second = orderedPositive[1]!;

  // Look for explicit "to/into/for <first> ... from <second>" (reversed order)
  const beforeFirst = text.slice(Math.max(0, first.index - 24), first.index);
  const between = text.slice(first.index + first.matchedText.length, second.index);
  if (/\b(?:to|into|for)\s+(?:a\s+|an\s+|the\s+)?$/i.test(beforeFirst) && /\bfrom\s+(?:a\s+|an\s+|the\s+)?$/i.test(between)) {
    return { source: second, target: first };
  }

  // Standard order: "from <first> to/into/for/in <second>" or "convert <first> ... to/into/for/in <second>"
  return { source: first, target: second };
}

/**
 * True only when the current question genuinely continues an earlier turn
 * (not a fresh standalone ask like "Explain indexing." or "Can you explain normalization?").
 */
export function isFollowUpForDialectInheritance(question: string): boolean {
  const q = question.trim();
  if (!q || q.length > 260) return false;

  // Explicit continuation / refinement connectors
  if (/^(?:what if|and if|what about|how about|and what|also|now|then|so|but|and)\b/i.test(q)) {
    return true;
  }

  // Direct deictic or thread-query references
  if (
    /\b(?:this query|that query|the query|that table|this table|that index|that join|that plan|same salary|same table|for ties|including ties|the nulls|those nulls|null values?|duplicates?\s+(?:here|there|too)|in this case|for this|for that|with that|with this|in that|optimize it|rewrite it|write it|show it|show both|show the (?:query|sql)|write the (?:query|sql)|the previous|earlier|above|more simply|simpler|go deeper|elaborate|expand on)\b/i.test(
      q,
    )
  ) {
    return true;
  }

  // Short deictic ask pointing back at prior turn ("How would you index it?", "Can you handle ties?")
  if (
    q.length <= 120 &&
    /\b(?:it|this|that|those|these|ties)\b/i.test(q) &&
    !/^(?:what is|what are|define|explain)\s+(?:a |an |the )?(?:index|indexing|normali|acid|transaction|join|view|trigger|sharding|replication|primary key|foreign key)\b/i.test(
      q,
    )
  ) {
    return true;
  }

  return false;
}

/** Extract prior `Q:` lines from conversationContext in reverse chronological order. */
function extractPriorQuestions(conversationContext?: string): string[] {
  const ctx = conversationContext?.trim();
  if (!ctx) return [];
  const questions: string[] = [];
  const re = /^Q:\s*(.+?)(?:\n|$)/gim;
  let m: RegExpExecArray | null;
  while ((m = re.exec(ctx)) !== null) {
    const q = m[1]?.trim();
    if (q) questions.push(q);
  }
  return questions.reverse();
}

function uniqueByDialectId(mentions: DetectedDialectMention[]): DetectedDialectMention[] {
  const seen = new Set<DatabaseDialectId>();
  const result: DetectedDialectMention[] = [];
  for (const m of mentions) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    result.push(m);
  }
  return result;
}

/**
 * Resolve the effective database dialect for a single interview question turn.
 *
 * `isDatabaseTurn` should be passed by `database-language-context.ts` so routing stays
 * consistent with existing database-question detection (never touching non-DB questions).
 */
export function resolveDatabaseDialectContext(input: {
  questionText?: string;
  conversationContext?: string;
  settingsDatabaseLanguage?: string;
  isDatabaseTurn: boolean;
}): DatabaseDialectResolution {
  const rawSettings = input.settingsDatabaseLanguage?.trim() || null;
  const canonSettings = canonicalizeDatabaseName(rawSettings);
  const settingsDatabase = rawSettings ? (canonSettings?.label ?? rawSettings) : null;
  const settingsDialectId = canonSettings?.id ?? null;

  const notApplicable = (): DatabaseDialectResolution => ({
    applicable: false,
    mode: "not_applicable",
    settingsDatabase,
    settingsDialectId,
    detectedDatabase: null,
    detectedDialectId: null,
    effectiveDatabase: null,
    effectiveDialectId: null,
    effectiveFenceTag: "sql",
    comparisonDatabases: [],
    migrationSource: null,
    migrationTarget: null,
    excludedDatabases: [],
    detectionSource: "none",
    reason: "Non-database question — database dialect context not applied.",
  });

  if (!input.isDatabaseTurn) {
    return notApplicable();
  }

  const question = input.questionText?.trim() ?? "";
  const { explicit, syntax } = detectDatabaseMentions(question);

  const positiveExplicit = uniqueByDialectId(explicit.filter((m) => !m.negated));
  const excludedExplicit = uniqueByDialectId(
    explicit.filter(
      (m) => m.negated && !positiveExplicit.some((pos) => pos.id === m.id),
    ),
  );
  const excludedDatabases = excludedExplicit.map((m) => m.label);
  const excludedIds = new Set(excludedExplicit.map((m) => m.id));

  // Priority 1A: Migration / conversion between two explicitly named databases
  const migrationPair = detectMigrationPair(question, positiveExplicit);
  if (migrationPair) {
    const target = migrationPair.target;
    const source = migrationPair.source;
    return {
      applicable: true,
      mode: "migration",
      settingsDatabase,
      settingsDialectId,
      detectedDatabase: target.label,
      detectedDialectId: target.id,
      effectiveDatabase: target.label,
      effectiveDialectId: target.id,
      effectiveFenceTag: databaseDialectFenceTag(target.label),
      comparisonDatabases: [],
      migrationSource: source.label,
      migrationTarget: target.label,
      excludedDatabases,
      detectionSource: "explicit_name",
      reason: `Migration/conversion detected from ${source.label} (source) to ${target.label} (target).`,
    };
  }

  // Priority 1B: Comparison covering 2+ explicitly named databases
  if (positiveExplicit.length >= 2) {
    const names = positiveExplicit.map((m) => m.label);
    const hasCompareCue = COMPARISON_CUE_RE.test(question);
    return {
      applicable: true,
      mode: "comparison",
      settingsDatabase,
      settingsDialectId,
      detectedDatabase: names.join(" vs "),
      detectedDialectId: null,
      effectiveDatabase: null,
      effectiveDialectId: null,
      effectiveFenceTag: "sql",
      comparisonDatabases: names,
      migrationSource: null,
      migrationTarget: null,
      excludedDatabases,
      detectionSource: "explicit_name",
      reason: hasCompareCue
        ? `Comparison detected between ${names.join(" and ")} — covering all mentioned databases without single-dialect override.`
        : `Multiple databases explicitly mentioned (${names.join(" and ")}) — covering all mentioned databases.`,
    };
  }

  // Priority 1C: Single explicit database mentioned in the current question
  if (positiveExplicit.length === 1) {
    const picked = positiveExplicit[0]!;
    const matchesSettings =
      Boolean(settingsDialectId && settingsDialectId === picked.id) ||
      Boolean(settingsDatabase && settingsDatabase.toLowerCase() === picked.label.toLowerCase());
    const effectiveLabel = matchesSettings && rawSettings ? rawSettings : picked.label;
    return {
      applicable: true,
      mode: matchesSettings ? "explicit_matches_settings" : "override_from_question",
      settingsDatabase,
      settingsDialectId,
      detectedDatabase: picked.label,
      detectedDialectId: picked.id,
      effectiveDatabase: effectiveLabel,
      effectiveDialectId: picked.id,
      effectiveFenceTag: databaseDialectFenceTag(effectiveLabel),
      comparisonDatabases: [],
      migrationSource: null,
      migrationTarget: null,
      excludedDatabases,
      detectionSource: "explicit_name",
      reason: matchesSettings
        ? `Explicit database (${picked.label}) mentioned in current question (matches Settings).`
        : `Explicit database (${picked.label}) mentioned in current question — overriding Settings (${settingsDatabase ?? "none"}).`,
    };
  }

  // Priority 1D: Unambiguous dialect-exclusive syntax clues (only when no explicit DB name was stated)
  const positiveSyntax = uniqueByDialectId(
    syntax.filter((m) => !m.negated && !excludedIds.has(m.id)),
  );
  if (positiveSyntax.length === 1) {
    const clue = positiveSyntax[0]!;
    const matchesSettings =
      Boolean(settingsDialectId && settingsDialectId === clue.id) ||
      Boolean(settingsDatabase && settingsDatabase.toLowerCase() === clue.label.toLowerCase());
    const effectiveLabel = matchesSettings && rawSettings ? rawSettings : clue.label;
    return {
      applicable: true,
      mode: matchesSettings ? "explicit_matches_settings" : "override_from_question",
      settingsDatabase,
      settingsDialectId,
      detectedDatabase: clue.label,
      detectedDialectId: clue.id,
      effectiveDatabase: effectiveLabel,
      effectiveDialectId: clue.id,
      effectiveFenceTag: databaseDialectFenceTag(effectiveLabel),
      comparisonDatabases: [],
      migrationSource: null,
      migrationTarget: null,
      excludedDatabases,
      detectionSource: "syntax_clue",
      reason: matchesSettings
        ? `Dialect-specific syntax clue (${clue.matchedText} → ${clue.label}) matches Settings.`
        : `Dialect-specific syntax clue (${clue.matchedText} → ${clue.label}) detected — overriding Settings (${settingsDatabase ?? "none"}).`,
    };
  }

  // Priority 1E: Active thread follow-up continuing an earlier explicit database discussion
  if (input.conversationContext?.trim() && isFollowUpForDialectInheritance(question)) {
    const priorQuestions = extractPriorQuestions(input.conversationContext);
    for (const priorQ of priorQuestions) {
      const priorResolved = resolveDatabaseDialectContext({
        questionText: priorQ,
        settingsDatabaseLanguage: input.settingsDatabaseLanguage,
        isDatabaseTurn: true,
      });
      if (
        (priorResolved.mode === "override_from_question" ||
          priorResolved.mode === "migration") &&
        priorResolved.effectiveDatabase &&
        (!priorResolved.effectiveDialectId ||
          !excludedIds.has(priorResolved.effectiveDialectId))
      ) {
        return {
          applicable: true,
          mode: "thread_continuation",
          settingsDatabase,
          settingsDialectId,
          detectedDatabase: priorResolved.effectiveDatabase,
          detectedDialectId: priorResolved.effectiveDialectId,
          effectiveDatabase: priorResolved.effectiveDatabase,
          effectiveDialectId: priorResolved.effectiveDialectId,
          effectiveFenceTag: databaseDialectFenceTag(priorResolved.effectiveDatabase),
          comparisonDatabases: [],
          migrationSource: null,
          migrationTarget: null,
          excludedDatabases,
          detectionSource: "thread_context",
          reason: `Follow-up continues earlier ${priorResolved.effectiveDatabase} discussion in this thread — overriding Settings (${settingsDatabase ?? "none"}).`,
        };
      }
      // Stop walking once we hit a prior DB turn that explicitly matched Settings or compared DBs
      if (priorResolved.detectedDatabase) break;
    }
  }

  // Priority 2: Settings database preference (unless explicitly negated in this question)
  if (rawSettings && (!settingsDialectId || !excludedIds.has(settingsDialectId))) {
    return {
      applicable: true,
      mode: "settings_default",
      settingsDatabase,
      settingsDialectId,
      detectedDatabase: null,
      detectedDialectId: null,
      effectiveDatabase: rawSettings,
      effectiveDialectId: settingsDialectId,
      effectiveFenceTag: databaseDialectFenceTag(rawSettings),
      comparisonDatabases: [],
      migrationSource: null,
      migrationTarget: null,
      excludedDatabases,
      detectionSource: "settings",
      reason:
        excludedDatabases.length > 0
          ? `Using Settings database preference (${rawSettings}) while excluding ${excludedDatabases.join(", ")}.`
          : `No explicit database specified in current question — using Settings preference (${rawSettings}).`,
    };
  }

  // Priority 3: Generic SQL (no Settings selected, or Settings database was explicitly excluded)
  return {
    applicable: true,
    mode: "generic_sql",
    settingsDatabase,
    settingsDialectId,
    detectedDatabase: null,
    detectedDialectId: null,
    effectiveDatabase: null,
    effectiveDialectId: null,
    effectiveFenceTag: "sql",
    comparisonDatabases: [],
    migrationSource: null,
    migrationTarget: null,
    excludedDatabases,
    detectionSource: "generic",
    reason:
      rawSettings && settingsDialectId && excludedIds.has(settingsDialectId)
        ? `Settings database (${rawSettings}) was explicitly excluded in this question — falling back to generic SQL.`
        : "No database specified in question or Settings — using database-agnostic generic SQL.",
  };
}

/**
 * Dev-only debug logging for database dialect detection.
 * Never logs sensitive interview question text in production.
 */
export function logDatabaseDialectResolution(
  resolution: DatabaseDialectResolution,
  meta?: { questionText?: string; source?: string },
): void {
  const isDev = process.env.NODE_ENV !== "production";
  if (!isDev && !isPromptLoggingEnabled()) return;
  if (!resolution.applicable) return;

  const questionPreview = isDev
    ? (meta?.questionText?.trim() || "(screenshot/empty)").slice(0, 200)
    : "[redacted]";

  console.debug(
    [
      `[db-dialect] source=${meta?.source ?? "unknown"} mode=${resolution.mode}`,
      `Question: ${questionPreview}`,
      `Settings Database: ${resolution.settingsDatabase ?? "None"}`,
      `Detected Database: ${resolution.detectedDatabase ?? "None"}`,
      `Effective Database: ${
        resolution.mode === "comparison"
          ? `Comparison (${resolution.comparisonDatabases.join(" vs ")})`
          : resolution.mode === "migration"
            ? `${resolution.migrationSource} -> ${resolution.migrationTarget}`
            : (resolution.effectiveDatabase ?? "Generic SQL")
      }`,
      `Detection Reason: ${resolution.reason}`,
    ].join(" | "),
  );
}

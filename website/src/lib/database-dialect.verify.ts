/**
 * Dynamic Database Dialect Detection & Context-Aware SQL Answer Generation tests.
 * Covers all 10 scenarios, priority rules, aliases, negation, comparison, migration,
 * follow-up continuity, per-question independence, and non-database preservation.
 *
 * Run: npx tsx src/lib/database-dialect.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import {
  canonicalizeDatabaseName,
  databaseLanguageFenceTag,
  resolveTurnDatabaseDialect,
} from "./database-language-context";
import { selectSolveSystemPrompt } from "./prompts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

// ============================================================================
// Scenario 1: Settings PostgreSQL + Audio question explicitly mentioning MySQL
// ============================================================================
{
  const q = "Can you write a query to find the second-highest salary using MySQL?";
  const res = resolveTurnDatabaseDialect({
    questionText: q,
    databaseLanguage: "PostgreSQL",
  });
  assert(res.applicable, "S1: applicable");
  assert(res.mode === "override_from_question", `S1: expected override_from_question, got ${res.mode}`);
  assert(res.settingsDatabase === "PostgreSQL", "S1: settings = PostgreSQL");
  assert(res.detectedDatabase === "MySQL", "S1: detected = MySQL");
  assert(res.effectiveDatabase === "MySQL", "S1: effective = MySQL");
  assert(res.effectiveFenceTag === "mysql", "S1: fence = mysql");

  const user = assembleSolveUserText({
    mode: "auto",
    source: "voice",
    questionText: q,
    databaseLanguage: "PostgreSQL",
  });
  assert(user.includes("IMPORTANT DATABASE DIALECT INSTRUCTION:"), "S1: mandatory override header");
  assert(user.includes("The current interview question explicitly specifies MySQL."), "S1: names MySQL");
  assert(
    user.includes("Ignore the PostgreSQL database preference configured in application Settings for this question."),
    "S1: explicitly ignores Settings PostgreSQL",
  );
  assert(user.includes("```mysql"), "S1: mysql fence in user prompt");
  assert(!user.includes("Selected database: PostgreSQL"), "S1: no conflicting Selected database PostgreSQL");
  assert(!user.includes("- Database Language: PostgreSQL"), "S1: no conflicting candidate pref PostgreSQL");
  assert(!user.includes("```postgresql"), "S1: no conflicting postgresql fence");

  const sys = selectSolveSystemPrompt({
    questionText: q,
    databaseLanguage: "PostgreSQL",
  });
  assert(/MySQL/i.test(sys) && /`mysql`/.test(sys), "S1: system prompt uses MySQL + mysql fence");
  assert(/IGNORE the PostgreSQL preference/i.test(sys), "S1: system prompt ignores PostgreSQL Settings");

  // Interactive Hands-On path (used by unified desktop interview session)
  const interactiveSys = selectSolveSystemPrompt({
    interactiveHandsOn: true,
    questionText: q,
    databaseLanguage: "PostgreSQL",
    imageBase64: "abc",
  });
  assert(/MySQL/i.test(interactiveSys) && /IGNORE the PostgreSQL/i.test(interactiveSys), "S1: interactive system prompt overrides to MySQL");

  const interactiveUser = assembleSolveUserText({
    mode: "auto",
    source: "voice",
    interactiveHandsOn: true,
    questionText: q,
    databaseLanguage: "PostgreSQL",
    imageBase64: "abc",
  });
  assert(interactiveUser.includes("IMPORTANT DATABASE DIALECT INSTRUCTION:"), "S1: interactive user prompt overrides to MySQL");
  assert(!interactiveUser.includes("- Database Language: PostgreSQL"), "S1: interactive user has no conflicting PostgreSQL pref");

  // Audio STT homophone variant: "my sequel"
  const sttRes = resolveTurnDatabaseDialect({
    questionText: "Give me the answer in my sequel for finding duplicates.",
    databaseLanguage: "PostgreSQL",
  });
  assert(sttRes.effectiveDatabase === "MySQL" && sttRes.mode === "override_from_question", "S1: audio STT 'my sequel' → MySQL");
}

// ============================================================================
// Scenario 2: Settings MySQL + Audio question explicitly mentioning PostgreSQL
// ============================================================================
{
  const q = "Write a PostgreSQL query to find duplicate records.";
  const res = resolveTurnDatabaseDialect({
    questionText: q,
    databaseLanguage: "MySQL",
  });
  assert(res.mode === "override_from_question", "S2: override_from_question");
  assert(res.effectiveDatabase === "PostgreSQL", "S2: effective = PostgreSQL");
  assert(res.effectiveFenceTag === "postgresql", "S2: fence = postgresql");

  const user = assembleSolveUserText({
    mode: "auto",
    source: "voice",
    questionText: q,
    databaseLanguage: "MySQL",
  });
  assert(user.includes("The current interview question explicitly specifies PostgreSQL."), "S2: names PostgreSQL");
  assert(
    user.includes("Ignore the MySQL database preference configured in application Settings for this question."),
    "S2: ignores Settings MySQL",
  );
  assert(user.includes("```postgresql"), "S2: postgresql fence");
  assert(!user.includes("Selected database: MySQL"), "S2: no Selected database MySQL");
  assert(!user.includes("- Database Language: MySQL"), "S2: no candidate pref MySQL");
  assert(!user.includes("```mysql"), "S2: no conflicting mysql fence");
}

// ============================================================================
// Scenario 3: Settings PostgreSQL + Screenshot question mentioning SQL Server
// ============================================================================
{
  // 3a: Screenshot + text/voice specifying SQL Server
  const q = "Write a query using SQL Server to get the top 5 salaries.";
  const user = assembleSolveUserText({
    mode: "auto",
    source: "screenshot",
    imageBase64: "abc",
    questionText: q,
    databaseLanguage: "PostgreSQL",
  });
  assert(user.includes("The current interview question explicitly specifies Microsoft SQL Server."), "S3a: specifies SQL Server");
  assert(user.includes("```tsql"), "S3a: tsql fence");
  assert(user.includes("Ignore the PostgreSQL database preference"), "S3a: ignores PostgreSQL");
  assert(!user.includes("- Database Language: PostgreSQL"), "S3a: no conflicting PG candidate pref");

  // 3b: Single screenshot-only (no text yet) — vision system prompt gets Priority 1 > Priority 2 rule
  const shotSys = selectSolveSystemPrompt({
    imageBase64: "abc",
    databaseLanguage: "PostgreSQL",
  });
  assert(/DATABASE DIALECT PRIORITY/.test(shotSys), "S3b: screenshot-only system prompt has dialect priority");
  assert(/IGNORE the PostgreSQL preference from Settings/.test(shotSys), "S3b: screenshot-only tells vision to override Settings when screen names a DB");

  // 3c: Multi-screenshot (no text) — multi instruction tells vision screen DB overrides Settings
  const multiUser = assembleSolveUserText({
    mode: "auto",
    source: "screenshot",
    imageBase64: "a",
    imageBase64s: ["a", "b"],
    databaseLanguage: "PostgreSQL",
  });
  assert(/takes strict priority — ignore the PostgreSQL preference from Settings/.test(multiUser), "S3c: multi-screenshot prioritizes screen-named DB");
}

// ============================================================================
// Scenario 4: Settings MySQL + Typed question mentioning Oracle
// ============================================================================
{
  const q = "How would you implement pagination in Oracle?";
  const res = resolveTurnDatabaseDialect({
    questionText: q,
    databaseLanguage: "MySQL",
  });
  assert(res.mode === "override_from_question", "S4: override_from_question");
  assert(res.effectiveDatabase === "Oracle", "S4: effective = Oracle");

  const user = assembleSolveUserText({
    mode: "auto",
    source: "text",
    questionText: q,
    databaseLanguage: "MySQL",
  });
  assert(user.includes("The current interview question explicitly specifies Oracle."), "S4: names Oracle");
  assert(user.includes("Ignore the MySQL database preference"), "S4: ignores MySQL");
  assert(/ROWNUM|FETCH FIRST/.test(user), "S4: Oracle dialect guidance present");
  assert(!user.includes("- Database Language: MySQL"), "S4: no conflicting MySQL pref");

  const txRes = resolveTurnDatabaseDialect({
    questionText: "How does Oracle handle transactions?",
    databaseLanguage: "MySQL",
  });
  assert(txRes.effectiveDatabase === "Oracle" && txRes.mode === "override_from_question", "S4: Oracle transactions override");
}

// ============================================================================
// Scenario 5: Settings PostgreSQL + Generic SQL question (and Priority 3)
// ============================================================================
{
  const res = resolveTurnDatabaseDialect({
    questionText: "Explain database normalization.",
    databaseLanguage: "PostgreSQL",
  });
  assert(res.mode === "settings_default" && res.effectiveDatabase === "PostgreSQL", "S5: generic SQL uses Settings PG");

  const ordersTableQ =
    "You have an orders table. Find customers who placed more than 5 orders in the last month.";
  const ordersRes = resolveTurnDatabaseDialect({
    questionText: ordersTableQ,
    databaseLanguage: "PostgreSQL",
  });
  assert(ordersRes.applicable, "S5: orders table ask applicable");
  assert(
    ordersRes.mode === "settings_default" && ordersRes.effectiveDatabase === "PostgreSQL",
    "S5: orders table + Find customers uses Settings PostgreSQL",
  );
  assert(ordersRes.effectiveFenceTag === "postgresql", "S5: orders table fence postgresql");

  const limitRes = resolveTurnDatabaseDialect({
    questionText: "Write a query using LIMIT to get the top 5 rows.",
    databaseLanguage: "Microsoft SQL Server",
  });
  assert(
    limitRes.mode === "settings_default" && limitRes.effectiveDatabase === "Microsoft SQL Server",
    "S5: generic LIMIT keyword alone does NOT override Settings",
  );

  // Priority 3: Generic SQL when no Settings database is selected
  const genericRes = resolveTurnDatabaseDialect({
    questionText: "Write a SQL query to find duplicate records.",
    databaseLanguage: undefined,
  });
  assert(genericRes.applicable && genericRes.mode === "generic_sql", "S5: Priority 3 generic_sql");
  assert(genericRes.effectiveDatabase === null && genericRes.effectiveFenceTag === "sql", "S5: generic SQL fence");
}

// ============================================================================
// Scenario 6: Settings MySQL + Question comparing PostgreSQL and MySQL
// ============================================================================
{
  const q = "Explain the difference between PostgreSQL and MySQL.";
  const res = resolveTurnDatabaseDialect({
    questionText: q,
    databaseLanguage: "MySQL",
  });
  assert(res.applicable && res.mode === "comparison", `S6: expected comparison, got ${res.mode}`);
  assert(
    res.comparisonDatabases.includes("PostgreSQL") && res.comparisonDatabases.includes("MySQL"),
    "S6: comparison includes both PostgreSQL and MySQL",
  );
  assert(res.effectiveDatabase === null, "S6: no single effective DB override on comparison");

  const user = assembleSolveUserText({
    mode: "auto",
    source: "voice",
    questionText: q,
    databaseLanguage: "MySQL",
  });
  assert(/multi-database comparison/i.test(user), "S6: comparison block injected");
  assert(/PostgreSQL and MySQL/.test(user), "S6: both databases named");
  assert(!user.includes("Selected database: MySQL"), "S6: no single Selected database MySQL");
  assert(!user.includes("- Database Language: MySQL"), "S6: no single MySQL candidate pref");
}

// ============================================================================
// Scenario 7: Settings PostgreSQL + Non-database Python question
// ============================================================================
{
  const q = "How do decorators work in Python?";
  const res = resolveTurnDatabaseDialect({
    questionText: q,
    databaseLanguage: "PostgreSQL",
  });
  assert(!res.applicable && res.mode === "not_applicable", "S7: Python question is not database");

  const user = assembleSolveUserText({
    mode: "auto",
    source: "voice",
    questionText: q,
    databaseLanguage: "PostgreSQL",
    codeLanguage: "Python",
  });
  assert(!/DATABASE LANGUAGE CONTEXT|IMPORTANT DATABASE DIALECT/.test(user), "S7: no DB block on Python ask");
  assert(!user.includes("- Database Language: PostgreSQL"), "S7: no DB candidate pref on Python ask");

  const sys = selectSolveSystemPrompt({
    questionText: q,
    databaseLanguage: "PostgreSQL",
    codeLanguage: "Python",
  });
  assert(!/PostgreSQL/i.test(sys), "S7: no PostgreSQL in system prompt for Python ask");
}

// ============================================================================
// Scenario 8: Settings PostgreSQL + Follow-up continuing an earlier MySQL thread
// ============================================================================
{
  const mysqlThread =
    "Q: Write a query to find the second-highest salary using MySQL.\nA: In MySQL, we can use DENSE_RANK() over salary descending.";

  const followRes = resolveTurnDatabaseDialect({
    questionText: "What if multiple employees have the same salary?",
    conversationContext: mysqlThread,
    databaseLanguage: "PostgreSQL",
  });
  assert(followRes.mode === "thread_continuation", `S8: expected thread_continuation, got ${followRes.mode}`);
  assert(followRes.effectiveDatabase === "MySQL", "S8: inherits MySQL for tie follow-up");
  assert(followRes.effectiveFenceTag === "mysql", "S8: fence tag mysql for follow-up");

  const followUser = assembleSolveUserText({
    mode: "auto",
    source: "voice",
    questionText: "Can you optimize this query?",
    conversationContext: mysqlThread,
    databaseLanguage: "PostgreSQL",
  });
  assert(/continues an earlier MySQL discussion/.test(followUser), "S8: optimize follow-up keeps MySQL");
  assert(/Ignore the PostgreSQL database preference/.test(followUser), "S8: ignores PG Settings on MySQL follow-up");
  assert(!followUser.includes("- Database Language: PostgreSQL"), "S8: no conflicting PG pref");

  // Brand-new standalone question MUST NOT stay stuck on MySQL (Requirement 5)
  const freshStandalone = resolveTurnDatabaseDialect({
    questionText: "Explain indexing.",
    conversationContext: mysqlThread,
    databaseLanguage: "PostgreSQL",
  });
  assert(
    freshStandalone.mode === "settings_default" && freshStandalone.effectiveDatabase === "PostgreSQL",
    "S8/R5: standalone 'Explain indexing.' resets to Settings PostgreSQL",
  );

  const politeStandalone = resolveTurnDatabaseDialect({
    questionText: "Can you explain indexing?",
    conversationContext: mysqlThread,
    databaseLanguage: "PostgreSQL",
  });
  assert(
    politeStandalone.mode === "settings_default" && politeStandalone.effectiveDatabase === "PostgreSQL",
    "S8/R5: polite standalone 'Can you explain indexing?' resets to Settings PostgreSQL",
  );
}

// ============================================================================
// Scenario 9: Settings PostgreSQL + Convert PostgreSQL syntax into MySQL
// ============================================================================
{
  const q = "How would you migrate this query from PostgreSQL to MySQL?";
  const res = resolveTurnDatabaseDialect({
    questionText: q,
    databaseLanguage: "PostgreSQL",
  });
  assert(res.mode === "migration", `S9: expected migration, got ${res.mode}`);
  assert(res.migrationSource === "PostgreSQL", "S9: source = PostgreSQL");
  assert(res.migrationTarget === "MySQL", "S9: target = MySQL");
  assert(res.effectiveDatabase === "MySQL", "S9: effective = MySQL");
  assert(res.effectiveFenceTag === "mysql", "S9: target fence = mysql");

  const user = assembleSolveUserText({
    mode: "auto",
    source: "voice",
    questionText: q,
    databaseLanguage: "PostgreSQL",
  });
  assert(/Use PostgreSQL as the source dialect and MySQL as the target dialect/.test(user), "S9: source/target instruction");
  assert(user.includes("```mysql"), "S9: converted query uses mysql fence");
  assert(!user.includes("- Database Language: PostgreSQL"), "S9: no conflicting PG candidate pref");

  // Reversed phrasing: "Migrate to MySQL from PostgreSQL"
  const rev = resolveTurnDatabaseDialect({
    questionText: "How do I convert this query into MySQL from PostgreSQL?",
    databaseLanguage: "PostgreSQL",
  });
  assert(rev.mode === "migration" && rev.migrationSource === "PostgreSQL" && rev.migrationTarget === "MySQL", "S9: reversed phrasing source=PG target=MySQL");
}

// ============================================================================
// Scenario 10: Settings PostgreSQL + Negated database mention
// ============================================================================
{
  const q1 = "Do not use MySQL; use PostgreSQL.";
  const r1 = resolveTurnDatabaseDialect({
    questionText: q1,
    databaseLanguage: "PostgreSQL",
  });
  assert(r1.effectiveDatabase === "PostgreSQL", `S10a: expected PostgreSQL, got ${r1.effectiveDatabase}`);
  assert(r1.excludedDatabases.includes("MySQL"), "S10a: MySQL marked excluded");
  assert(r1.mode === "explicit_matches_settings", `S10a: mode=${r1.mode}`);

  const q2 = "Use SQL Server, not MySQL.";
  const r2 = resolveTurnDatabaseDialect({
    questionText: q2,
    databaseLanguage: "PostgreSQL",
  });
  assert(r2.effectiveDatabase === "Microsoft SQL Server", "S10b: SQL Server wins over negated MySQL");
  assert(r2.excludedDatabases.includes("MySQL"), "S10b: MySQL excluded");

  const q3 = "Do not use MySQL for this query.";
  const r3 = resolveTurnDatabaseDialect({
    questionText: q3,
    databaseLanguage: "PostgreSQL",
  });
  assert(r3.effectiveDatabase === "PostgreSQL" && r3.mode === "settings_default", "S10c: negated MySQL falls back to Settings PG");
  assert(r3.excludedDatabases.includes("MySQL"), "S10c: MySQL excluded");

  const q4 = "Do not use PostgreSQL for this query.";
  const r4 = resolveTurnDatabaseDialect({
    questionText: q4,
    databaseLanguage: "PostgreSQL",
  });
  assert(r4.mode === "generic_sql" && r4.effectiveDatabase === null, "S10d: negating Settings PG falls back to generic SQL");
  assert(r4.excludedDatabases.includes("PostgreSQL"), "S10d: PostgreSQL excluded");

  const q5 = "No MySQL, PostgreSQL please.";
  const r5 = resolveTurnDatabaseDialect({
    questionText: q5,
    databaseLanguage: "PostgreSQL",
  });
  assert(r5.effectiveDatabase === "PostgreSQL" && r5.excludedDatabases.includes("MySQL"), "S10e: comma after negated MySQL does not negate PostgreSQL");

  const q6 = "Do not use MySQL or Oracle; use SQL Server.";
  const r6 = resolveTurnDatabaseDialect({
    questionText: q6,
    databaseLanguage: "PostgreSQL",
  });
  assert(
    r6.effectiveDatabase === "Microsoft SQL Server" &&
      r6.excludedDatabases.includes("MySQL") &&
      r6.excludedDatabases.includes("Oracle"),
    "S10f: coordinated negation excludes both MySQL and Oracle",
  );
}

// ============================================================================
// All 10 Required Database Technologies + False-Positive Guards
// ============================================================================
{
  const engines: Array<[string, string, string]> = [
    ["Write a query in PostgreSQL", "PostgreSQL", "postgresql"],
    ["Write a query in MySQL", "MySQL", "mysql"],
    ["Write a query in SQL Server", "Microsoft SQL Server", "tsql"],
    ["Write a T-SQL stored procedure", "Microsoft SQL Server", "tsql"],
    ["Write a query in Oracle Database", "Oracle", "oracle"],
    ["Write a PL/SQL procedure", "Oracle", "oracle"],
    ["Write a query in SQLite", "SQLite", "sql"],
    ["Write a query in MariaDB", "MariaDB", "mysql"],
    ["Write an aggregation query in MongoDB", "MongoDB", "javascript"],
    ["How does clustering work in Snowflake?", "Snowflake", "sql"],
    ["Write a partitioned query in BigQuery", "BigQuery", "sql"],
    ["Explain distribution keys in Amazon Redshift", "Amazon Redshift", "sql"],
  ];
  for (const [question, expectedDb, expectedFence] of engines) {
    const r = resolveTurnDatabaseDialect({
      questionText: question,
      databaseLanguage: expectedDb === "PostgreSQL" ? "MySQL" : "PostgreSQL",
    });
    assert(
      r.effectiveDatabase === expectedDb && r.effectiveFenceTag === expectedFence,
      `Engine ${expectedDb}: got ${r.effectiveDatabase} (${r.effectiveFenceTag}) for "${question}"`,
    );
  }

  // False-positive guards
  const snowflakeSchema = resolveTurnDatabaseDialect({
    questionText: "What is the difference between a star schema and a snowflake schema?",
    databaseLanguage: "PostgreSQL",
  });
  assert(
    snowflakeSchema.effectiveDatabase === "PostgreSQL" && snowflakeSchema.mode === "settings_default",
    "Guard: 'snowflake schema' does NOT override Settings to Snowflake DB",
  );

  const oracleJob = resolveTurnDatabaseDialect({
    questionText: "Why do you want to work at Oracle?",
    databaseLanguage: "PostgreSQL",
  });
  assert(!oracleJob.applicable, "Guard: 'work at Oracle' is HR, not Oracle DB");

  const redisCache = resolveTurnDatabaseDialect({
    questionText: "Explain how Redis caching works.",
    databaseLanguage: "PostgreSQL",
  });
  assert(!redisCache.applicable, "Guard: 'Redis caching' stays non-SQL technical screening");

  assert(canonicalizeDatabaseName("Oracle Database")?.id === "oracle", "Canonicalize Oracle Database");
  assert(canonicalizeDatabaseName("MSSQL")?.id === "sql_server", "Canonicalize MSSQL");
  assert(databaseLanguageFenceTag("Microsoft SQL Server") === "tsql", "Fence tag SQL Server");
}

// ============================================================================
// Per-Question Override Only (Requirement 5)
// ============================================================================
{
  const settings = "PostgreSQL";
  const q1 = resolveTurnDatabaseDialect({
    questionText: "Write a MySQL query to find duplicate records.",
    databaseLanguage: settings,
  });
  const q2 = resolveTurnDatabaseDialect({
    questionText: "Explain indexing.",
    databaseLanguage: settings,
  });
  const q3 = resolveTurnDatabaseDialect({
    questionText: "Write a SQL Server stored procedure.",
    databaseLanguage: settings,
  });
  assert(q1.effectiveDatabase === "MySQL", "R5 Q1: MySQL");
  assert(q2.effectiveDatabase === "PostgreSQL", "R5 Q2: PostgreSQL");
  assert(q3.effectiveDatabase === "Microsoft SQL Server", "R5 Q3: Microsoft SQL Server");
}

console.log("database-dialect.verify: all checks passed");

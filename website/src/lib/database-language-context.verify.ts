/**
 * Database Language setting → prompt context (no live AI calls).
 * Run: npx tsx src/lib/database-language-context.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import { selectSolveSystemPrompt } from "./prompts";
import {
  buildDatabaseLanguageContextBlock,
  databaseLanguageFenceTag,
  shouldApplyDatabaseLanguageContext,
} from "./database-language-context";
import { buildDirectAnswerExampleBlock } from "./direct-answer-example";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const PG = "PostgreSQL";
const MONGO = "MongoDB";
const MSSQL = "Microsoft SQL Server";

// Dynamic name in block — not a hardcoded options list in prompt logic
{
  const block = buildDatabaseLanguageContextBlock(MONGO);
  assert(block.includes(`Selected database: ${MONGO}`), "uses client setting value");
  assert(/native query language/i.test(block), "nosql/sql guidance present");
  const pgBlock = buildDatabaseLanguageContextBlock(PG);
  assert(/exactly ONCE in the entire spoken answer/i.test(pgBlock), "name db once total");
  assert(/do not mention "PostgreSQL" again anywhere in speech/i.test(pgBlock), "forbid repeat in speech");
  assert(/No `-- PostgreSQL` header comment/.test(pgBlock), "no product comment in fence");
  assert(buildDatabaseLanguageContextBlock(PG).includes("```postgresql"), "postgres fence tag");
  assert(databaseLanguageFenceTag("PostgreSQL") === "postgresql", "fence tag postgres");
}

// Detection: SQL asks
assert(
  shouldApplyDatabaseLanguageContext("Write a SQL query to find the second highest salary."),
  "sql salary question",
);
assert(
  shouldApplyDatabaseLanguageContext("How would you optimize a slow query with a window function?"),
  "optimization + window",
);
assert(!shouldApplyDatabaseLanguageContext("Explain binary search."), "pure DSA skip");

// Thread follow-up without repeating SQL
const thread = "Q: Write a query for second highest salary\nA: I'd use a window function…";
assert(
  shouldApplyDatabaseLanguageContext("What if multiple employees have the same salary?", thread),
  "context-dependent db follow-up",
);
assert(
  shouldApplyDatabaseLanguageContext("Can you optimize this query?", thread),
  "optimize follow-up",
);

// User assembly: inject when relevant + setting present
{
  const sqlUser = assembleSolveUserText({
    mode: "auto",
    source: "text",
    questionText: "Explain clustered vs non-clustered indexes.",
    databaseLanguage: PG,
  });
  assert(/DATABASE LANGUAGE CONTEXT/.test(sqlUser), "block in technical ask");
  assert(sqlUser.includes(`Selected database: ${PG}`), "postgres in prompt");
  assert(/Database Language: PostgreSQL/.test(sqlUser), "candidate prefs name postgres");
  assert(/`postgresql` fence/.test(sqlUser), "candidate prefs postgresql fence");
}

{
  const sys = selectSolveSystemPrompt({
    questionText: "Write a SQL query to find the second highest salary.",
    databaseLanguage: PG,
  });
  assert(/PostgreSQL dialect/.test(sys) && /`postgresql`/.test(sys), "system note for postgres sql ask");
}

{
  const neutral = assembleSolveUserText({
    mode: "auto",
    source: "text",
    questionText: "Tell me about a time you handled conflict.",
    databaseLanguage: MSSQL,
  });
  assert(!/DATABASE LANGUAGE CONTEXT/.test(neutral), "no block on behavioral");
}

{
  const noSetting = assembleSolveUserText({
    mode: "auto",
    source: "text",
    questionText: "Write a SQL query for duplicates.",
  });
  assert(!/Selected database:/.test(noSetting), "missing setting unchanged");
}

// SQL illustrative fence carries dialect
{
  const fence = buildDirectAnswerExampleBlock("sql", {
    databaseLanguage: MSSQL,
    question: "Write SQL for pagination",
  });
  assert(fence.includes(MSSQL), "direct-answer sql uses setting");
  assert(/only in the first spoken sentence/.test(fence), "spoken name db once");
  assert(/```tsql/.test(fence), "mssql fence");
}

// Multimodal / screenshot path
{
  const fused = assembleSolveUserText({
    mode: "auto",
    source: "screenshot",
    questionText: "How do isolation levels affect deadlocks?",
    databaseLanguage: PG,
    imageBase64: "abc",
  });
  assert(/DATABASE LANGUAGE CONTEXT/.test(fused), "screenshot+text path");
}

// Company type without database should not require database block
{
  const companyOnly = assembleSolveUserText({
    mode: "auto",
    source: "text",
    questionText: "Why do you want this job?",
    companyType: "product",
    databaseLanguage: "Snowflake",
  });
  assert(/CANDIDATE PREFERENCES/.test(companyOnly), "company framing");
  assert(!/DATABASE LANGUAGE CONTEXT/.test(companyOnly), "snowflake not injected for HR");
}

console.log("database-language-context.verify: all checks passed");

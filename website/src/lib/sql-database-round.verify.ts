/**
 * SQL & database round — routing, shape, dialect, and context.
 * Questions here exercise the engine. They are not a production question bank.
 * Run: npx tsx src/lib/sql-database-round.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import { classifyAnswerLength } from "./answer-length";
import { shouldAttachDirectAnswerExample } from "./direct-answer-example";
import { buildInterviewRoundStrategySection, resolveSqlDatabaseTurn } from "./interview-round-strategy";
import { modelsForInterviewRound, pickRoutedStreamModel } from "./model-router";
import { ROUTE_MODELS } from "./model-router.verify-fixtures";
import {
  detectSolveInterviewRound,
  getInterviewAnswerDeliveryMode,
  resolveEffectiveSolveInterviewRound,
} from "./solve-routing";
import {
  looksLikeSqlDatabaseQuestion,
  looksLikeSqlFollowUpQueryAsk,
  sqlAnswerNeedsQueryFence,
  sqlTurnNeedsQueryFence,
} from "./sql-database-round";

function assert(c: unknown, msg: string): asserts c {
  if (!c) throw new Error(msg);
}

const CASES: Array<[string, string]> = [
  ["What is a primary key?", "sql_database"],
  ["What is the difference between WHERE and HAVING?", "sql_database"],
  ["What is the difference between DELETE, TRUNCATE and DROP?", "sql_database"],
  ["Write a SQL query to find the second highest salary.", "sql_database"],
  ["Find the second-highest salary from an Employee table.", "sql_database"],
  ["Find employees who earn more than their department's average salary.", "sql_database"],
  ["Find the highest-paid employee in each department.", "sql_database"],
  ["Find employees who do not have a matching department record.", "sql_database"],
  ["Find the top three highest salaries in each department.", "sql_database"],
  ["Retrieve employees who joined in the last 30 days.", "sql_database"],
  ["Find customers who have placed more than five orders.", "sql_database"],
  [
    "You have an orders table. Find customers who placed more than 5 orders in the last month.",
    "sql_database",
  ],
  ["Find consecutive records or dates based on a given condition.", "sql_database"],
  ["Calculate running totals and cumulative sums.", "sql_database"],
  ["Explain ROW_NUMBER(), RANK() and DENSE_RANK().", "sql_database"],
  ["What are window functions? Explain with examples.", "sql_database"],
  ["Given the employees table, write a query to find duplicate rows.", "sql_database"],
  ["This query returns duplicate rows. What is wrong with the join?", "sql_database"],
  ["What does this query return if two employees share a salary?", "sql_database"],
  ["Design the schema for an orders database with customers and payments.", "sql_database"],
  ["How would you optimize a slow SQL query?", "sql_database"],
  ["What is the difference between optimistic and pessimistic locking?", "sql_database"],
  ["How does FoundationDB handle causal consistency?", "sql_database"],
  ["Explain replication lag on a read replica.", "sql_database"],
  ["What is sharding?", "sql_database"],
  ["How have you used indexing in a production database?", "sql_database"],
  ["When would you pick CockroachDB over a single-node Postgres?", "sql_database"],
  ["How would you shard the database?", "sql_database"],
  ["whats an index in sql", "sql_database"],
  ["What is the difference between TCP and UDP?", "technical_screening"],
  ["Explain how Redis caching works.", "technical_screening"],
  ["Explain the CAP theorem and when it matters in production.", "technical_screening"],
  [
    "Given an array of integers and a target, return indices of two numbers that add up to the target.",
    "coding_dsa",
  ],
  [
    "Suppose you're processing transactions for a payment system. You receive a list of transaction IDs, and sometimes the same transaction ID can appear more than once. How would you approach this?",
    "coding_dsa",
  ],
  ["Design a URL shortener at global scale.", "system_design"],
  ["Design a parking lot with multiple floors and different spot types.", "lld"],
  ["Walk me through the architecture of the system you built in your last role.", "project_deep_dive"],
  ["Why did you choose your current database?", "project_deep_dive"],
  ["Tell me about yourself.", "hr_screening"],
  ["So what is joins?", "sql_database"],
  ["Why we use function in data?", "sql_database"],
  ["What kind of function we can create in database?", "sql_database"],
  ["How many type of function you have used?", "sql_database"],
  ["What types of functions can you create in a database, and have you created any?", "sql_database"],
  ["Reduce repeated database load from shared API queries", "sql_database"],
  ["Minimize payment database deadlocks under concurrent transactions", "sql_database"],
];

for (const [q, round] of CASES) {
  assert(detectSolveInterviewRound(q) === round, `${round}: ${q} → ${detectSolveInterviewRound(q)}`);
}

assert(getInterviewAnswerDeliveryMode("sql_database") === "direct", "sql round is direct");
assert(
  looksLikeSqlDatabaseQuestion("How does a column-family store handle tombstones during compaction?"),
  "unfamiliar storage-engine wording still matches",
);
assert(!looksLikeSqlDatabaseQuestion("Given an array, return the index of the target."), "array index is not SQL");

const salary = "Write a SQL query to find the second highest salary.";
const user = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: salary,
  databaseLanguage: "PostgreSQL",
});
assert(/SQL & DATABASE — COMPLETE ANSWER/.test(user), "sql mandatory block");
assert(/DATABASE LANGUAGE CONTEXT/.test(user), "dialect block");
assert(/postgresql/.test(user), "postgres fence");
assert(!/TECHNICAL SCREENING — COMPLETE/.test(user), "not the technical-screening block");
assert(!/CANDIDATE-LED OPENING/.test(user), "not a DSA opening");
assert(/do not pretend you shipped it|Never invent the candidate/i.test(user), "no fabricated experience");
assert(shouldAttachDirectAnswerExample("sql_database", salary), "query ask gets a fence");
assert(/never Python, pandas/.test(user), "a requested query stays SQL, not the code language");
assert(
  !shouldAttachDirectAnswerExample("sql_database", "What are ACID properties?"),
  "a definition does not force a query fence",
);

const joinDiff = "What is the difference between INNER JOIN and LEFT JOIN";
const joinUser = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: joinDiff,
  codeLanguage: "Python",
});
assert(
  !shouldAttachDirectAnswerExample("sql_database", joinDiff),
  "join comparison does not require a code example",
);
assert(/No code fence on this turn/.test(joinUser), "join comparison is speech only");
assert(/Do not add Python, pandas/.test(joinUser), "join comparison forbids a pandas example");
assert(!/Use Python from Settings/.test(joinUser), "join comparison does not mandate Settings Python");
assert(sqlAnswerNeedsQueryFence(salary), "salary query needs SQL");
assert(sqlAnswerNeedsQueryFence("Find the second-highest salary from an Employee table."), "hyphenated second-highest needs SQL");
assert(sqlAnswerNeedsQueryFence("Retrieve employees who joined in the last 30 days."), "natural retrieve query needs SQL");
assert(sqlAnswerNeedsQueryFence("What are window functions? Explain with examples."), "explicit window-function examples ask gets SQL fence");
assert(!sqlAnswerNeedsQueryFence("What is MVCC?"), "MVCC definition needs no fence");

// Dynamic dialect propagation across all three supported SQL dialects
for (const [dialect, fenceTag] of [
  ["PostgreSQL", "postgresql"],
  ["Microsoft SQL Server", "tsql"],
  ["MySQL", "mysql"],
] as const) {
  const assembled = assembleSolveUserText({
    mode: "auto",
    source: "text",
    questionText: "Retrieve employees who joined in the last 30 days.",
    databaseLanguage: dialect,
  });
  assert(assembled.includes(`Selected database: ${dialect}`), `${dialect} injected dynamically`);
  assert(assembled.includes(`\`\`\`${fenceTag}`), `${dialect} fence tag ${fenceTag}`);
}

const ordersTable =
  "You have an orders table. Find customers who placed more than 5 orders in the last month.";
assert(looksLikeSqlDatabaseQuestion(ordersTable), "table preamble + find customers is SQL");
assert(sqlTurnNeedsQueryFence(ordersTable), "orders table ask needs query fence");
const ordersPg = assembleSolveUserText({
  mode: "auto",
  source: "voice",
  questionText: ordersTable,
  databaseLanguage: "PostgreSQL",
});
assert(/Selected database: PostgreSQL/.test(ordersPg), "orders table uses Settings PostgreSQL");
assert(ordersPg.includes("```postgresql"), "orders table mandates postgresql fence");
assert(!/DATE_SUB|INTERVAL 1 MONTH/i.test(ordersPg), "orders prompt does not prescribe MySQL DATE_SUB");

const strategy = buildInterviewRoundStrategySection(salary);
assert(/SQL & DATABASE/.test(strategy), "focused sql strategy");
assert(/Query writing:/.test(strategy), "salary question uses the query shape");
assert(/Follow-up:/.test(strategy), "follow-up rule stays on the sql block");
assert(!/What is a primary key\?/.test(strategy), "strategy is not a question bank");

assert(
  classifyAnswerLength({ round: "sql_database", question: "What is a primary key?" }).category === "sql-definition",
  "definition length",
);
assert(
  classifyAnswerLength({ round: "sql_database", question: "What is the difference between SQL and NoSQL?" }).category ===
    "sql-comparison-pair",
  "comparison length",
);
assert(
  classifyAnswerLength({ round: "sql_database", question: salary }).category === "sql-query",
  "query length",
);
assert(
  classifyAnswerLength({
    round: "sql_database",
    question: "How would you optimize a slow SQL query in PostgreSQL?",
  }).category === "sql-performance",
  "performance length",
);

const thread = "Q: Write a SQL query to find the second highest salary.\nA: I would rank salaries with a window function.";
assert(
  resolveEffectiveSolveInterviewRound("What if multiple employees have the same salary?", thread) === "sql_database",
  "tie follow-up stays on the sql thread",
);
assert(resolveSqlDatabaseTurn("What if multiple employees have the same salary?", thread) === "follow_up", "follow-up turn");
const follow = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: "Can you say that more simply?",
  conversationContext: thread,
  databaseLanguage: "PostgreSQL",
});
assert(/SQL & DATABASE FOLLOW-UP/.test(follow), "follow-up block");
assert(!/SQL & DATABASE — COMPLETE ANSWER/.test(follow), "follow-up is not a full restart");
assert(/answered now/i.test(follow), "follow-up continuity answers instead of stalling");

const joinThread =
  "Q: What is the difference between an inner join and a left join\nA: An inner join returns matched rows. A left join keeps every left-side row. For example, orders and payments: a left join also shows orders that have not been paid yet.";
const writeQuery = "Can you write the query for this";
assert(sqlAnswerNeedsQueryFence(writeQuery), "write-the-query follow-up needs SQL");
assert(sqlTurnNeedsQueryFence(writeQuery), "write-the-query turn needs a fence");
assert(looksLikeSqlFollowUpQueryAsk("Can you write it?"), "write-it on a SQL thread asks for the query");
assert(!sqlAnswerNeedsQueryFence("Can you write it?"), "write-it alone does not leave a design thread");
assert(
  resolveSqlDatabaseTurn(writeQuery, joinThread) === "follow_up",
  "write-the-query stays a follow-up",
);
assert(
  resolveEffectiveSolveInterviewRound(writeQuery, joinThread) === "sql_database",
  "write-the-query stays on the sql thread",
);
const writeUser = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: writeQuery,
  conversationContext: joinThread,
  databaseLanguage: "PostgreSQL",
});
assert(/SQL & DATABASE FOLLOW-UP/.test(writeUser), "write-query uses the follow-up block");
assert(/Do not ask for table names/i.test(writeUser), "follow-up must not stall for schema");
assert(/empty fence fails/i.test(writeUser), "empty fence is forbidden");
assert(/previous answer's example|previous example/i.test(writeUser), "reuse the example already spoken");
assert(shouldAttachDirectAnswerExample("sql_database", writeQuery), "write-query follow-up gets a fence block");
assert(/THIS-TURN OUTPUT CAP \(SQL follow-up/.test(writeUser), "query follow-up cap");
assert(sqlTurnNeedsQueryFence("Can you show both?"), "show-both on the SQL round still writes the query");
assert(
  /THIS-TURN OUTPUT CAP \(SQL follow-up/.test(
    assembleSolveUserText({
      mode: "auto",
      source: "text",
      questionText: "Can you write it?",
      conversationContext: joinThread,
      databaseLanguage: "PostgreSQL",
    }),
  ),
  "write-it follow-up on the SQL thread still requires the query",
);

const projectThread = "Q: Walk me through the architecture of the system you built.\nA: The billing service uses a relational store.";
assert(
  resolveEffectiveSolveInterviewRound("Can you go deeper on that database choice?", projectThread) ===
    "project_deep_dive",
  "project database aside stays on the project",
);
const hldThread = "Q: Design a URL shortener at global scale.\nA: I would first pin down read and write rate.";
assert(
  resolveEffectiveSolveInterviewRound("How would you shard the database?", hldThread) === "system_design",
  "shard follow-up stays on the HLD thread",
);

assert(
  classifyAnswerLength({
    round: "sql_database",
    question: "What is database normalization? Explain 1NF, 2NF and 3NF.",
  }).category === "sql-design",
  "normalization uses sql-design length",
);
assert(
  classifyAnswerLength({
    round: "sql_database",
    question: "What are database transactions and isolation levels?",
  }).category === "sql-multipart",
  "isolation levels uses sql-multipart length",
);

const route = pickRoutedStreamModel(
  { source: "text", questionText: "What are ACID properties?" },
  ROUTE_MODELS,
);
assert(route.interviewRound === "sql_database", "router round");
assert(route.model === ROUTE_MODELS.lunaModel, "sql answers use Luna 6 primary");
assert(route.backupModel === ROUTE_MODELS.haikuModel, "sql answers use Haiku backup");
assert(route.model === modelsForInterviewRound("sql_database", ROUTE_MODELS).primary, "sql primary matches the round table");
const productRoute = pickRoutedStreamModel(
  { source: "text", questionText: "Find the second-highest salary from an Employee table.", companyType: "product" },
  ROUTE_MODELS,
);
assert(
  productRoute.interviewRound === "sql_database" &&
    productRoute.model === ROUTE_MODELS.lunaModel &&
    productRoute.backupModel === ROUTE_MODELS.haikuModel,
  "product sql_database uses Luna 6 primary + Haiku backup",
);

const experience = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: "How have you used indexing in a production database?",
});
assert(/PRACTICAL WORK EXAMPLE/.test(experience), "experience ask uses the practical-example block");
assert(/do not claim you used it|Do not invent/i.test(experience), "experience block forbids invented work");

console.log("sql-database-round.verify: all checks passed");

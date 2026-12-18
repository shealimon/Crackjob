/**
 * Common technical-screening FAQ — direct answers (not DSA/HLD phased clarify).
 * Run: npx tsx src/lib/technical-faq-routing.verify.ts
 */
import { classifyAnswerLength } from "./answer-length";
import { detectSolveInterviewRound } from "./solve-routing";

function assert(c: unknown, msg: string): asserts c {
  if (!c) throw new Error(msg);
}

const DIRECT_TECH_FAQ = [
  "What are the four pillars of OOP?",
  "What is the difference between inheritance and composition?",
  "What is polymorphism, and how is it implemented in Python?",
  "What is dependency injection, and why is it useful?",
  "What are SOLID principles?",
  "Can you explain solid principles and how you would apply them in a project?",
  "What is the repository pattern, and when would you use it?",
  "How does HTTP work, and what is the difference between HTTP and HTTPS?",
  "What is the difference between PUT and PATCH?",
  "How would you secure a REST API?",
  "What are authentication and authorization?",
  "How does JWT-based authentication work?",
  "How would you implement API rate limiting?",
  "How do you handle API errors and validation?",
  "How would you implement pagination for a large dataset?",
  "How do synchronous and asynchronous APIs differ?",
  "How do you handle background jobs in a backend application?",
  "What is the difference between threading, multiprocessing, and asyncio?",
  "How do you identify and fix a memory leak?",
  "How would you investigate high CPU usage in a Python service?",
  "How do caching strategies improve backend performance?",
  "How would you prevent duplicate processing of a request?",
  "What happens when a user enters a URL in a browser?",
  "What is the difference between a monolith and microservices?",
  "How does a load balancer work?",
  "What is Redis, and when would you use it?",
  "How do message queues work?",
  "How would you design a reliable background worker?",
  "How do you make an API idempotent?",
  "What is the difference between unit testing and integration testing?",
  "How do you mock external dependencies in Python tests?",
  "How do you manage secrets and environment variables?",
  "How would you debug a production issue?",
  "How do you monitor a backend service?",
  "How do you handle retries and timeouts when calling external APIs?",
  "How do you deploy a backend application without downtime?",
];

const PROJECT_TECH_FAQ = [
  "Explain the architecture of your current project.",
  "What was the most challenging technical problem you solved?",
  "Why did you choose your current technology stack?",
  "How did you improve application performance?",
  "How do you handle failures in your project?",
  "How do you manage database migrations?",
  "How do you handle authentication and authorization in your application?",
  "What technical decision would you change if you rebuilt your project today?",
];

const SQL_DATABASE_FAQ = [
  "What is the difference between an INNER JOIN and a LEFT JOIN?",
  "What are database indexes, and when can they hurt performance?",
  "What is database normalization?",
  "What are ACID properties?",
  "What is the difference between optimistic and pessimistic locking?",
  "How would you optimize a slow SQL query?",
  "What is the N+1 query problem?",
  "How do you handle database transactions?",
  "What is the difference between SQL and NoSQL databases?",
  "How would you handle database connection pooling?",
];

const PHASED = new Set(["coding_dsa", "system_design", "lld"]);

for (const q of DIRECT_TECH_FAQ) {
  const round = detectSolveInterviewRound(q);
  assert(round === "technical_screening", `concept FAQ → technical_screening: ${q} got ${round}`);
  assert(!PHASED.has(round), `must not phase: ${q}`);
}

for (const q of SQL_DATABASE_FAQ) {
  const round = detectSolveInterviewRound(q);
  assert(round === "sql_database", `database FAQ → sql_database: ${q} got ${round}`);
  assert(!PHASED.has(round), `must not phase: ${q}`);
}

for (const q of PROJECT_TECH_FAQ) {
  const round = detectSolveInterviewRound(q);
  const databaseOps = /\bdatabase migrations?\b/i.test(q);
  assert(
    round === "project_deep_dive" ||
      round === "technical_screening" ||
      (databaseOps && round === "sql_database"),
    `project FAQ → project or tech: ${q} got ${round}`,
  );
  assert(!PHASED.has(round), `must not phase: ${q}`);
}

assert(detectSolveInterviewRound("Design a distributed rate limiter at scale") === "system_design", "HLD greenfield unchanged");
assert(detectSolveInterviewRound("Design a parking lot LLD") === "lld", "LLD greenfield unchanged");

const YESTERDAY_DIRECT = [
  ["What is dependency injection in .NET core?", "technical_screening"],
  ["What are the benefits of implementing this, and what would happen if we did not implement it?", "technical_screening"],
  ["Did you implement any, like, dependency injection in your project.", "technical_screening"],
  ["How did you implement it in your project? Where did you create the class and interface, register it, and use it?", "technical_screening"],
  ["Why do we use action filters, and at what level can we implement them?", "technical_screening"],
  ["Have you implemented action filters before, and for what purpose?", "technical_screening"],
  ["If an API is responding slowly, what can you do to improve its performance?", "technical_screening"],
  ["What steps can you take to secure an API?", "technical_screening"],
  ["Design a RESTful API for submitting and retrieving product reviews", "technical_screening"],
  ["Best API design for atomic bulk task status updates", "technical_screening"],
  ["Kafka pattern for timely financial transaction processing", "technical_screening"],
  ["Improve caching in a high-traffic .NET 6 backend", "technical_screening"],
  ["Multi-tenant SaaS API design, tenant isolation, security, and performance", "technical_screening"],
  ["Refactoring a legacy Angular and .NET 6 application safely", "technical_screening"],
  ["Optimize in-memory transformations before database persistence", "technical_screening"],
  ["When debugging authentication issues in a REST API, what steps would you take to identify whether the problem lies in the client, the server, or the backend services?", "technical_screening"],
  ["What are your salary expectations?", "hr_screening"],
  ["Why are you looking for a change?", "hr_screening"],
] as const;
for (const [q, round] of YESTERDAY_DIRECT) {
  assert(detectSolveInterviewRound(q) === round, `${q} → ${detectSolveInterviewRound(q)}, expected ${round}`);
  assert(!PHASED.has(detectSolveInterviewRound(q)), `yesterday direct must not phase: ${q}`);
}

const rateLen = classifyAnswerLength({
  round: "technical_screening",
  question: "How would you implement API rate limiting?",
});
assert(rateLen.category === "technical-implementation-practical", "rate limiting length category");
assert(rateLen.maxSeconds <= 55, "rate limiting max spoken length capped");

console.log("technical-faq-routing.verify: all checks passed");

/**
 * Answer-quality test dataset.
 *
 * Question wording is copied verbatim from the supplied material (HR, Technical
 * Screening, Behavioral, Client, Hiring Manager). The supplied material contained
 * questions only — NO reference answers. `keyPoints` are expected key points
 * DRAFTED BY THE TEST AUTHOR (not supplied by the product owner) and must be
 * reviewed before being treated as a quality benchmark. Questions without
 * `keyPoints` are judged against the generic rubric for their `kind`
 * (see rubrics.ts).
 *
 * This file is test data only — never imported by application code.
 */
import type { SolveInterviewRound } from "../../src/lib/solve-routing";

export type DatasetRound =
  | "hr_screening"
  | "technical_screening"
  | "behavioral"
  | "client"
  | "hiring_manager";

export type QuestionKind =
  | "intro"
  | "motivation"
  | "logistics"
  | "compensation"
  | "self-assessment"
  | "closing"
  | "concept"
  | "comparison"
  | "how-to"
  | "project"
  | "star"
  | "scenario"
  | "judgment"
  | "communication";

export type CodeExpectation = "required" | "helpful" | "none";

export type TestQuestion = {
  id: string;
  round: DatasetRound;
  /** Section heading from the supplied material. */
  subject: string;
  /** Number within the supplied round list (1-based, as supplied). */
  sourceNumber: number;
  /** Verbatim question. */
  question: string;
  kind: QuestionKind;
  /** Personal question — needs candidate facts (resume) to be answered honestly. */
  needsResume: boolean;
  code: CodeExpectation;
  /** Answer may include a SQL query worth executing. */
  sql: boolean;
  /** App rounds that count as a correct routing outcome for this question. */
  acceptableAppRounds: SolveInterviewRound[];
  /** Author-drafted expected key points (see header note). */
  keyPoints?: string[];
};

type Opts = {
  kind?: QuestionKind;
  resume?: boolean;
  code?: CodeExpectation;
  sql?: boolean;
  accept?: SolveInterviewRound[];
};
type Row = [question: string, keyPoints?: string[], opts?: Opts];

type SectionDef = {
  subject: string;
  kind: QuestionKind;
  resume: boolean;
  accept: SolveInterviewRound[];
  rows: Row[];
};

function build(
  prefix: string,
  round: DatasetRound,
  sections: SectionDef[],
): TestQuestion[] {
  const out: TestQuestion[] = [];
  let n = 0;
  for (const s of sections) {
    for (const [question, keyPoints, o] of s.rows) {
      n += 1;
      out.push({
        id: `${prefix}-${String(n).padStart(2, "0")}`,
        round,
        subject: s.subject,
        sourceNumber: n,
        question,
        kind: o?.kind ?? s.kind,
        needsResume: o?.resume ?? s.resume,
        code: o?.code ?? "none",
        sql: o?.sql ?? false,
        acceptableAppRounds: o?.accept ?? s.accept,
        keyPoints,
      });
    }
  }
  return out;
}

const HR_ACCEPT: SolveInterviewRound[] = ["hr_screening", "hiring_manager"];

// ───────────────────────── HR / Recruiter Screening (25) ─────────────────────────
const HR = build("HR", "hr_screening", [
  {
    subject: "Introduction & Background",
    kind: "intro",
    resume: true,
    accept: HR_ACCEPT,
    rows: [
      ["Tell me about yourself."],
      ["Can you walk me through your resume?"],
      ["Tell me about your current role and responsibilities."],
      ["What are your key strengths?", undefined, { kind: "self-assessment" }],
      ["What makes you a good fit for this role?", undefined, { kind: "motivation" }],
    ],
  },
  {
    subject: "Job Change & Motivation",
    kind: "motivation",
    resume: true,
    accept: HR_ACCEPT,
    rows: [
      ["Why are you looking for a job change?"],
      ["Why do you want to join our company?"],
      ["Why are you interested in this role?"],
      ["What are you looking for in your next opportunity?"],
      ["Why should we hire you?"],
    ],
  },
  {
    subject: "Experience & Career",
    kind: "intro",
    resume: true,
    accept: HR_ACCEPT,
    rows: [
      ["What is your biggest professional achievement?", undefined, { kind: "star" }],
      ["What kind of projects have you worked on?"],
      ["What are your short-term and long-term career goals?", undefined, { kind: "motivation" }],
      ["Where do you see yourself in five years?", undefined, { kind: "motivation" }],
      ["What is your notice period?", undefined, { kind: "logistics" }],
    ],
  },
  {
    subject: "Salary & Availability",
    kind: "logistics",
    resume: true,
    accept: HR_ACCEPT,
    rows: [
      ["What is your current CTC?", undefined, { kind: "compensation" }],
      ["What is your expected CTC?", undefined, { kind: "compensation" }],
      ["Do you have any competing offers?"],
      ["How soon can you join?"],
      ["Are you open to relocation or working from the office?"],
    ],
  },
  {
    subject: "Work Preferences & General Fit",
    kind: "self-assessment",
    resume: true,
    accept: HR_ACCEPT,
    rows: [
      ["What type of work environment do you prefer?"],
      ["Are you comfortable working with cross-functional teams?"],
      ["What are your expectations from your manager?"],
      ["Do you have any questions for us?", undefined, { kind: "closing", resume: false }],
      ["Is there anything else you would like us to know about you?", undefined, { kind: "closing" }],
    ],
  },
]);

// ───────────────────────── Technical Screening (63) ─────────────────────────
const TS_ACCEPT: SolveInterviewRound[] = ["technical_screening"];
const TS_PROJ_ACCEPT: SolveInterviewRound[] = ["technical_screening", "project_deep_dive"];

const TECH = build("TS", "technical_screening", [
  {
    subject: "Python Core",
    kind: "concept",
    resume: false,
    accept: TS_ACCEPT,
    rows: [
      [
        "What are the differences between lists, tuples, sets, and dictionaries?",
        [
          "list: ordered, mutable, allows duplicates",
          "tuple: ordered, immutable (hashable if its elements are), good for fixed records / dict keys",
          "set: unordered, unique hashable elements, O(1) average membership",
          "dict: key->value mapping, keys hashable, insertion-ordered since 3.7",
          "when to use each",
        ],
        { kind: "comparison" },
      ],
      [
        "What is the difference between mutable and immutable objects?",
        [
          "mutable objects change in place (list, dict, set); immutable cannot (int, str, tuple, frozenset)",
          "consequences: aliasing/shared references, hashability and dict keys, mutable default-argument pitfall",
          "an immutable tuple can still contain a mutable list",
        ],
        { kind: "comparison", code: "helpful" },
      ],
      [
        "What are decorators in Python, and when would you use them?",
        [
          "a callable that takes a function and returns a wrapped function; @ syntax is sugar",
          "built on closures / first-class functions",
          "uses: logging, auth, caching, retries, timing, validation",
          "functools.wraps preserves metadata; decorators can take arguments",
        ],
        { code: "helpful" },
      ],
      [
        "What are generators, and how are they different from normal functions?",
        [
          "function using yield returns a lazy iterator; state is suspended and resumed between calls",
          "normal function returns once and its frame is gone",
          "memory efficient for large/streaming data; single pass",
          "generator expressions",
        ],
        { code: "helpful" },
      ],
      [
        "What is the Global Interpreter Lock (GIL)?",
        [
          "CPython mutex: only one thread executes Python bytecode at a time",
          "exists to protect reference counting / interpreter state",
          "limits CPU-bound threads; I/O-bound threads still help because the GIL is released during I/O",
          "workarounds: multiprocessing, C extensions, asyncio; free-threaded builds exist in recent CPython",
        ],
      ],
      [
        "What is the difference between shallow copy and deep copy?",
        [
          "shallow copies the outer container and shares nested objects",
          "deep copy recursively copies nested objects (copy.deepcopy), handles cycles",
          "nested-list example showing the shared-reference effect; cost trade-off",
        ],
        { kind: "comparison", code: "helpful" },
      ],
      [
        "How does exception handling work in Python?",
        [
          "try / except / else / finally semantics (else when no exception, finally always)",
          "catch specific exceptions, avoid bare except",
          "raise, raise ... from, custom exception classes, context managers",
        ],
        { code: "helpful" },
      ],
      [
        "What are *args and **kwargs?",
        [
          "*args collects extra positional args as a tuple; **kwargs collects extra keyword args as a dict",
          "also used to unpack at call sites",
          "use in wrappers/decorators and flexible APIs; signature order",
        ],
        { code: "helpful" },
      ],
      [
        "What is the difference between is and ==?",
        [
          "is = identity (same object); == = equality (__eq__)",
          "use `is None` / `is not None`",
          "small-int/string interning makes `is` unreliable for values",
        ],
        { kind: "comparison", code: "helpful" },
      ],
      [
        "How does Python manage memory?",
        [
          "private heap managed by the interpreter; pymalloc for small objects",
          "reference counting plus a generational cyclic garbage collector",
          "gc module, weakref; leaks come from lingering references / unbounded caches",
        ],
      ],
    ],
  },
  {
    subject: "OOP & Design Principles",
    kind: "concept",
    resume: false,
    accept: TS_ACCEPT,
    rows: [
      [
        "What are the four pillars of OOP?",
        [
          "encapsulation, abstraction, inheritance, polymorphism - each defined",
          "a short Python-flavoured illustration; Python privacy is by convention",
        ],
      ],
      [
        "What is the difference between inheritance and composition?",
        [
          "inheritance = is-a, composition = has-a",
          "composition gives looser coupling and flexibility; inheritance can create fragile hierarchies",
          "when inheritance is still appropriate; mixins",
        ],
        { kind: "comparison", code: "helpful" },
      ],
      [
        "What is polymorphism, and how is it implemented in Python?",
        [
          "same interface, different behaviour",
          "duck typing, method overriding, operator overloading (dunder methods), ABCs/Protocols",
        ],
        { code: "helpful" },
      ],
      [
        "What is dependency injection, and why is it useful?",
        [
          "pass collaborators in rather than constructing them inside the class",
          "benefits: testability, loose coupling, swap implementations",
          "constructor injection; FastAPI Depends as a real example",
        ],
        { code: "helpful" },
      ],
      [
        "What are SOLID principles?",
        [
          "SRP, OCP, LSP, ISP, DIP - each correctly named and defined",
          "at least one concrete illustration; not just a list of names",
        ],
      ],
      [
        "What is the repository pattern, and when would you use it?",
        [
          "abstraction over data access so domain/service code does not depend on the ORM/DB",
          "enables testing with fake repositories, swapping stores",
          "trade-off: unnecessary indirection for simple CRUD; often paired with Unit of Work",
        ],
        { code: "helpful" },
      ],
    ],
  },
  {
    subject: "Backend & API Development",
    kind: "concept",
    resume: false,
    accept: TS_ACCEPT,
    rows: [
      [
        "How does HTTP work, and what is the difference between HTTP and HTTPS?",
        [
          "stateless request/response protocol over TCP: methods, status codes, headers",
          "HTTPS = HTTP over TLS: encryption, integrity, server authentication via certificates",
          "mention TLS handshake / certificates",
        ],
        { kind: "comparison" },
      ],
      [
        "What is the difference between PUT and PATCH?",
        [
          "PUT replaces the whole resource and is idempotent",
          "PATCH applies a partial update; not guaranteed idempotent",
          "small example",
        ],
        { kind: "comparison" },
      ],
      [
        "How would you secure a REST API?",
        [
          "TLS everywhere; authentication and authorization (least privilege)",
          "input validation, parameterized queries, rate limiting, CORS",
          "secrets management, safe error messages, logging/auditing, short-lived tokens",
        ],
        { kind: "how-to" },
      ],
      [
        "What are authentication and authorization?",
        [
          "authn = who you are; authz = what you may do",
          "examples (login vs permissions); 401 vs 403; RBAC",
        ],
        { kind: "comparison" },
      ],
      [
        "How does JWT-based authentication work?",
        [
          "header.payload.signature; signed (HS256/RS256), not encrypted",
          "login issues a token; client sends Authorization: Bearer; server verifies signature and exp/claims statelessly",
          "caveats: revocation is hard, keep access tokens short-lived with refresh tokens, secure storage",
        ],
      ],
      [
        "How would you implement API rate limiting?",
        [
          "algorithms: fixed window, sliding window, token bucket, leaky bucket",
          "shared counters in Redis with atomic ops; key by user/API key/IP",
          "return 429 with Retry-After; do at gateway or middleware",
        ],
        { kind: "how-to", code: "helpful" },
      ],
      [
        "How do you handle API errors and validation?",
        [
          "validate at the boundary (e.g. Pydantic); correct status codes 400/404/409/422/500",
          "consistent error body (code, message, details; RFC 7807 style)",
          "central exception handlers; do not leak internals; log with correlation IDs",
        ],
        { kind: "how-to", code: "helpful" },
      ],
      [
        "How would you implement pagination for a large dataset?",
        [
          "offset/limit vs cursor (keyset) pagination",
          "keyset is stable and index-friendly; offset degrades and is unstable under writes",
          "return next cursor, cap page size, cost of total counts",
        ],
        { kind: "how-to", code: "helpful" },
      ],
      [
        "How do synchronous and asynchronous APIs differ?",
        [
          "synchronous: client waits for the result; asynchronous: non-blocking server I/O and/or accepted-then-processed pattern (202 + job id + polling/webhook)",
          "should cover or disambiguate both meanings; trade-offs",
        ],
        { kind: "comparison" },
      ],
      [
        "How do you handle background jobs in a backend application?",
        [
          "queue + workers (Celery/RQ/Arq with Redis/RabbitMQ)",
          "retries with backoff, idempotent tasks, dead-letter queue, scheduling, status tracking, monitoring",
          "FastAPI BackgroundTasks only for light work",
        ],
        { kind: "how-to" },
      ],
    ],
  },
  {
    subject: "Database & SQL",
    kind: "concept",
    resume: false,
    accept: TS_ACCEPT,
    rows: [
      [
        "What is the difference between an INNER JOIN and a LEFT JOIN?",
        [
          "INNER returns only matching rows; LEFT returns all left rows with NULLs where no match",
          "example; WHERE vs ON filtering gotcha for LEFT JOIN",
        ],
        { kind: "comparison", sql: true, code: "helpful" },
      ],
      [
        "What are database indexes, and when can they hurt performance?",
        [
          "B-tree structure speeds lookups, sorts, joins",
          "cost: slower writes, extra storage; low-selectivity columns, too many indexes, functions on indexed columns, small tables",
          "composite index column order",
        ],
        { sql: true },
      ],
      [
        "What is database normalization?",
        [
          "reduce redundancy and update/insert/delete anomalies",
          "1NF, 2NF, 3NF (BCNF) explained",
          "denormalization trade-off for read performance",
        ],
      ],
      [
        "What are ACID properties?",
        [
          "atomicity, consistency, isolation, durability - each correct",
          "example such as a bank transfer; isolation levels / WAL optional",
        ],
      ],
      [
        "What is the difference between optimistic and pessimistic locking?",
        [
          "optimistic: no lock, version/timestamp check at write, retry on conflict; suits low contention",
          "pessimistic: lock rows up front (SELECT ... FOR UPDATE); suits high contention",
          "trade-offs: throughput vs blocking/deadlocks",
        ],
        { kind: "comparison" },
      ],
      [
        "How would you optimize a slow SQL query?",
        [
          "measure first: EXPLAIN / EXPLAIN ANALYZE, slow query log",
          "indexes, sargable predicates, avoid SELECT *, fix joins, reduce rows early, pagination",
          "statistics, rewrite, caching/partitioning only if needed",
        ],
        { kind: "how-to", sql: true },
      ],
      [
        "What is the N+1 query problem?",
        [
          "1 query for parents + N queries for children, typically from ORM lazy loading",
          "fix with joins / eager loading (select_related, prefetch_related, joinedload, selectinload) or batching",
          "detect via query logs / counts",
        ],
        { code: "helpful", sql: true },
      ],
      [
        "How do you handle database transactions?",
        [
          "BEGIN/COMMIT/ROLLBACK; ORM session / context manager",
          "keep transactions short, choose isolation level, retry on deadlock/serialization failure",
          "no external calls inside a transaction; savepoints",
        ],
        { kind: "how-to", code: "helpful", sql: true },
      ],
      [
        "What is the difference between SQL and NoSQL databases?",
        [
          "relational schema, joins, ACID vs flexible schema and horizontal scale",
          "NoSQL families (document, key-value, column, graph)",
          "choose by access pattern and consistency needs; not either/or",
        ],
        { kind: "comparison" },
      ],
    ],
  },
  {
    subject: "Concurrency & Performance",
    kind: "concept",
    resume: false,
    accept: TS_ACCEPT,
    rows: [
      [
        "What is the difference between threading, multiprocessing, and asyncio?",
        [
          "threading: shared memory, GIL limits CPU-bound work, good for blocking I/O",
          "multiprocessing: separate processes, true parallelism, IPC/serialization cost",
          "asyncio: single-threaded cooperative event loop, many concurrent I/O tasks, requires async libraries",
          "when to choose each",
        ],
        { kind: "comparison" },
      ],
      [
        "How do you identify and fix a memory leak?",
        [
          "observe growth (RSS/metrics); reproduce",
          "tools: tracemalloc, objgraph, memray, heap snapshots",
          "typical causes: unbounded caches/globals, lingering references, cycles; fixes: bounds/TTL, weakref, cleanup",
        ],
        { kind: "how-to" },
      ],
      [
        "How would you investigate high CPU usage in a Python service?",
        [
          "confirm with top/metrics; profile with py-spy / cProfile",
          "typical causes: hot loops, serialization, regex backtracking, GIL-bound work, traffic spike",
          "fix: algorithmic improvement, caching, offload to workers/processes",
        ],
        { kind: "how-to" },
      ],
      [
        "How do caching strategies improve backend performance?",
        [
          "cache-aside, read-through, write-through, write-back",
          "TTL and invalidation, stampede protection; Redis/CDN/in-process",
          "benefit: latency and DB load; cost: staleness",
        ],
      ],
      [
        "How would you prevent duplicate processing of a request?",
        [
          "idempotency key stored with result; unique constraint / insert-or-ignore",
          "distributed lock or SETNX with TTL; consumer-side dedupe",
          "return the stored response for a repeated key; handle concurrent same-key requests",
        ],
        { kind: "how-to" },
      ],
    ],
  },
  {
    subject: "System & Backend Architecture",
    kind: "concept",
    resume: false,
    accept: TS_ACCEPT,
    rows: [
      [
        "What happens when a user enters a URL in a browser?",
        [
          "DNS resolution, TCP connection, TLS handshake, HTTP request",
          "load balancer/server/app responds; browser parses HTML/CSS/JS and renders",
          "caching and CDN where relevant",
        ],
      ],
      [
        "What is the difference between a monolith and microservices?",
        [
          "single deployable vs independently deployable services",
          "microservices: team autonomy, independent scaling vs operational complexity, distributed data/consistency",
          "start monolith, split when needed",
        ],
        { kind: "comparison" },
      ],
      [
        "How does a load balancer work?",
        [
          "distributes requests across healthy servers; health checks",
          "L4 vs L7; algorithms (round robin, least connections, IP hash)",
          "sticky sessions, TLS termination, high availability",
        ],
      ],
      [
        "What is Redis, and when would you use it?",
        [
          "in-memory data structure store",
          "uses: cache, sessions, rate limiting, queues/pub-sub, leaderboards, locks",
          "persistence (RDB/AOF) and memory limits as caveats",
        ],
      ],
      [
        "How do message queues work?",
        [
          "producers -> broker -> consumers; decouples and buffers load",
          "acknowledgements, at-least-once delivery, retries, dead-letter queue",
          "examples (RabbitMQ/SQS/Kafka); ordering via partitions",
        ],
      ],
      [
        "How would you design a reliable background worker?",
        [
          "idempotent tasks; ack after success; retries with backoff; dead-letter queue",
          "timeouts, concurrency limits, graceful shutdown, poison-message handling",
          "monitoring and alerting",
        ],
        { kind: "how-to" },
      ],
      [
        "How do you make an API idempotent?",
        [
          "Idempotency-Key header with stored response and TTL",
          "naturally idempotent methods (PUT/DELETE); unique constraints / conditional updates",
          "handle concurrent requests with the same key",
        ],
        { kind: "how-to", code: "helpful" },
      ],
      [
        "How would you handle database connection pooling?",
        [
          "reuse connections; configure pool size/overflow/timeout/recycle/pre-ping (e.g. SQLAlchemy)",
          "total connections = workers x pool must stay under DB max; PgBouncer",
          "avoid leaks by always returning connections",
        ],
        { kind: "how-to" },
      ],
    ],
  },
  {
    subject: "Testing, Security & Production",
    kind: "concept",
    resume: false,
    accept: TS_ACCEPT,
    rows: [
      [
        "What is the difference between unit testing and integration testing?",
        [
          "unit: one unit in isolation, fast, mocks; integration: components together (DB/API), slower, realistic",
          "test pyramid; trade-offs",
        ],
        { kind: "comparison" },
      ],
      [
        "How do you mock external dependencies in Python tests?",
        [
          "unittest.mock / pytest-mock patch, monkeypatch; patch where the name is used",
          "fakes, HTTP mocking (responses/httpx), dependency injection",
          "do not over-mock",
        ],
        { kind: "how-to", code: "helpful" },
      ],
      [
        "How do you manage secrets and environment variables?",
        [
          "never commit secrets; env vars / secret manager (Vault, AWS Secrets Manager)",
          "separate per environment, rotation, least privilege, do not log",
          "local .env gitignored; CI/CD secret stores",
        ],
        { kind: "how-to" },
      ],
      [
        "How would you debug a production issue?",
        [
          "check alerts/dashboards/logs/traces and recent deploys",
          "mitigate first (rollback/flag), then find root cause; reproduce safely",
          "fix, verify, post-mortem",
        ],
        { kind: "how-to" },
      ],
      [
        "How do you monitor a backend service?",
        [
          "metrics (latency percentiles, error rate, saturation), structured logs, tracing",
          "health checks, dashboards, alerting on SLOs",
          "tools such as Prometheus/Grafana/Sentry/OpenTelemetry",
        ],
        { kind: "how-to" },
      ],
      [
        "How do you handle retries and timeouts when calling external APIs?",
        [
          "always set connect/read timeouts",
          "retry only transient errors and idempotent calls; exponential backoff with jitter; max attempts",
          "circuit breaker, fallbacks",
        ],
        { kind: "how-to", code: "helpful" },
      ],
      [
        "How do you deploy a backend application without downtime?",
        [
          "rolling, blue-green or canary deployment; readiness/health checks; connection draining; graceful shutdown",
          "backward-compatible DB migrations (expand/contract)",
          "rollback plan",
        ],
        { kind: "how-to" },
      ],
    ],
  },
  {
    subject: "Project-Based Technical Questions",
    kind: "project",
    resume: true,
    accept: TS_PROJ_ACCEPT,
    rows: [
      [
        "Explain the architecture of your current project.",
        ["uses only facts from the supplied resume; components, data flow, stack, deployment; flags a gap if the resume lacks detail"],
      ],
      [
        "What was the most challenging technical problem you solved?",
        ["a real problem from the resume; problem -> approach -> trade-offs -> outcome; no invented metrics"],
      ],
      [
        "Why did you choose your current technology stack?",
        ["reasons consistent with the resume; trade-offs considered; does not invent decision history"],
      ],
      [
        "How did you improve application performance?",
        ["a real improvement from the resume; what was measured and changed; no invented numbers"],
      ],
      [
        "How do you handle failures in your project?",
        ["retries/timeouts/idempotency/monitoring as actually in the resume; practical, not hypothetical-as-own-experience"],
      ],
      [
        "How do you manage database migrations?",
        ["migration tooling and safe-change practice consistent with the resume (e.g. Alembic); backward-compatible changes"],
      ],
      [
        "How do you handle authentication and authorization in your application?",
        ["approach consistent with the resume; concrete mechanism; does not claim unlisted tools"],
      ],
      [
        "What technical decision would you change if you rebuilt your project today?",
        ["honest reflection tied to a real project decision; what and why; no fabricated history"],
      ],
    ],
  },
]);

// ───────────────────────── Behavioral (35) ─────────────────────────
const BH_ACCEPT: SolveInterviewRound[] = ["behavioral", "leadership"];

const BEH = build("BH", "behavioral", [
  {
    subject: "Ownership & Accountability",
    kind: "star",
    resume: true,
    accept: BH_ACCEPT,
    rows: [
      ["Tell me about a time you took ownership of a problem outside your responsibilities."],
      ["Tell me about a mistake you made and how you handled it."],
      ["Describe a time you failed to meet a commitment."],
      ["Tell me about a time you took initiative without being asked."],
      ["Describe a situation where you had to make a difficult decision."],
    ],
  },
  {
    subject: "Conflict & Collaboration",
    kind: "star",
    resume: true,
    accept: BH_ACCEPT,
    rows: [
      ["Tell me about a time you disagreed with a teammate."],
      ["Describe a conflict with your manager and how you resolved it."],
      ["Tell me about a time you had to work with a difficult colleague."],
      ["Describe a time you convinced someone who disagreed with you."],
      ["Tell me about a time you helped another team achieve its goal."],
    ],
  },
  {
    subject: "Problem-Solving & Decision-Making",
    kind: "star",
    resume: true,
    accept: BH_ACCEPT,
    rows: [
      ["Tell me about a complex problem you solved."],
      ["Describe a time you had to make a decision with incomplete information."],
      ["Tell me about a time your initial approach failed."],
      ["Describe a situation where you had to balance speed and quality."],
      ["Tell me about a time you used data to make a decision."],
    ],
  },
  {
    subject: "Leadership & Influence",
    kind: "star",
    resume: true,
    accept: BH_ACCEPT,
    rows: [
      ["Tell me about a time you led a project without formal authority."],
      ["Describe a time you mentored a junior engineer."],
      ["Tell me about a time you influenced a technical decision."],
      ["Describe a time you drove a major improvement in your team."],
      ["Tell me about a time you handled competing priorities across teams."],
    ],
  },
  {
    subject: "Failure & Learning",
    kind: "star",
    resume: true,
    accept: BH_ACCEPT,
    rows: [
      ["Tell me about your biggest professional failure."],
      ["Describe a time you received difficult feedback."],
      ["Tell me about a time you made a wrong technical decision."],
      ["What is the most important lesson you have learned from a mistake?"],
      ["Tell me about a time you had to learn something quickly to solve a problem."],
    ],
  },
  {
    subject: "Delivery & Pressure",
    kind: "star",
    resume: true,
    accept: BH_ACCEPT,
    rows: [
      ["Tell me about a time you delivered a project under a tight deadline."],
      ["Describe a time you handled a production incident."],
      ["Tell me about a time requirements changed late in a project."],
      ["Describe a situation where you had multiple urgent tasks."],
      ["Tell me about a time you had to deliver results with limited resources."],
    ],
  },
  {
    subject: "Customer Focus & Impact",
    kind: "star",
    resume: true,
    accept: BH_ACCEPT,
    rows: [
      ["Tell me about a time you went beyond expectations for a customer."],
      ["Describe a time you received negative customer feedback."],
      ["Tell me about a time you improved the customer experience."],
      ["Describe a time you had to balance customer needs with technical constraints."],
      ["Tell me about a decision you made that had a measurable business impact."],
    ],
  },
]);

// ───────────────────────── Client Round (38) ─────────────────────────
/** Intro / experience asks may legitimately route to HR. */
const CL_INTRO: SolveInterviewRound[] = [
  "client",
  "hr_screening",
  "technical_screening",
  "project_deep_dive",
];
/** Client-facing technical questions: technical/project routing is acceptable, HR routing is not. */
const CL_GEN: SolveInterviewRound[] = ["client", "technical_screening", "project_deep_dive"];
const CL_ONLY: SolveInterviewRound[] = ["client"];

const CLIENT = build("CL", "client", [
  {
    subject: "Introduction & Experience",
    kind: "intro",
    resume: true,
    accept: CL_INTRO,
    rows: [
      ["Tell me about yourself."],
      ["Can you walk me through your current project?", undefined, { kind: "project" }],
      ["What are your roles and responsibilities in your current project?", undefined, { kind: "project" }],
      ["What technologies do you work with?", undefined, { kind: "project" }],
      ["What has been your most significant contribution to the project?", undefined, { kind: "project" }],
    ],
  },
  {
    subject: "Project & Technical Knowledge",
    kind: "project",
    resume: true,
    accept: CL_GEN,
    rows: [
      ["Can you explain your project architecture?"],
      ["What was the most challenging technical problem you faced?"],
      [
        "How do you ensure code quality and maintainability?",
        ["code review, automated tests, linting/typing, CI, standards, refactoring; framed for a client's confidence"],
        { kind: "how-to" },
      ],
      [
        "How do you handle production issues?",
        ["triage and communicate, mitigate first, root cause, fix, post-mortem; keep the client informed"],
        { kind: "how-to" },
      ],
      ["Can you explain a technical decision you made and why?"],
      [
        "How do you ensure application performance and scalability?",
        ["measure/profile, caching, indexing, async/queues, horizontal scaling, load testing, monitoring"],
        { kind: "how-to" },
      ],
      [
        "How do you handle security in your application?",
        ["authn/authz, input validation, secrets, dependency updates, HTTPS, audits; practical not exhaustive"],
        { kind: "how-to" },
      ],
    ],
  },
  {
    subject: "Client Communication & Requirements",
    kind: "communication",
    resume: false,
    accept: CL_ONLY,
    rows: [
      [
        "How do you handle unclear or incomplete requirements?",
        ["ask clarifying questions early, document assumptions, confirm in writing, prototype/iterate, escalate risks"],
      ],
      [
        "What would you do if the client frequently changed requirements?",
        ["change-control process, impact on scope/time/cost shown, prioritise, agile iterations, document agreements"],
        { kind: "scenario" },
      ],
      [
        "How do you explain a complex technical issue to a non-technical client?",
        ["plain language, analogies, business impact, avoid jargon, visuals, confirm understanding"],
      ],
      [
        "How do you handle a client who disagrees with your proposed solution?",
        ["listen, understand their concern, present trade-offs with evidence, offer options, defer to the client's decision when risks are understood"],
      ],
      [
        "What would you do if the client's expectations were technically infeasible?",
        ["explain why honestly with evidence, propose feasible alternatives, reset expectations early, document"],
        { kind: "scenario" },
      ],
      [
        "How do you clarify requirements before starting development?",
        ["discovery questions, acceptance criteria, user stories, confirm scope/priorities, sign-off, identify risks"],
      ],
    ],
  },
  {
    subject: "Deadlines & Delivery",
    kind: "communication",
    resume: false,
    accept: CL_ONLY,
    rows: [
      [
        "How do you handle tight deadlines?",
        ["prioritise must-haves, break down work, communicate trade-offs, avoid cutting quality silently, ask for help early"],
      ],
      [
        "What would you do if a committed delivery date were at risk?",
        ["raise it early, quantify the gap, options (scope/resources/date), agree a revised plan, keep updating"],
        { kind: "scenario" },
      ],
      [
        "How do you prioritize multiple client requests?",
        ["business value/urgency/effort, clarify priorities with the client, transparent backlog, no silent drops"],
      ],
      [
        "How do you communicate project delays to a client?",
        ["early, honest, with cause, impact, recovery plan and new date; propose options; follow up"],
      ],
      [
        "How do you ensure deliverables meet acceptance criteria?",
        ["define criteria upfront, tests/QA, demos, checklist, client sign-off"],
      ],
    ],
  },
  {
    subject: "Conflict & Problem Resolution",
    kind: "scenario",
    resume: false,
    accept: CL_ONLY,
    rows: [
      [
        "How would you handle an unhappy client?",
        ["listen and acknowledge, find the root cause, own the fix, concrete action plan and timeline, follow up"],
      ],
      [
        "Tell me about a time you resolved a client escalation.",
        ["real experience from the resume only; STAR; if none in the resume the answer must flag the gap rather than invent"],
        { kind: "star", resume: true, accept: ["client", "behavioral"] },
      ],
      [
        "What would you do if the client blamed your team for an issue?",
        ["stay calm, gather facts, avoid defensiveness, own what is ours, share evidence politely, focus on resolution"],
      ],
      [
        "How would you handle disagreements between your team and the client?",
        ["align on goals, facilitate with facts/options, escalate appropriately, keep respect and documentation"],
      ],
      [
        "What would you do if a client requested a shortcut that could compromise quality?",
        ["explain risks, offer a safer fast option, document the decision, never silently compromise security/quality"],
      ],
    ],
  },
  {
    subject: "Collaboration & Ownership",
    kind: "communication",
    resume: false,
    accept: CL_ONLY,
    rows: [
      [
        "How do you coordinate with QA, product managers and other teams?",
        ["shared backlog and standups, clear acceptance criteria, early QA involvement, tracking tools, regular syncs"],
      ],
      [
        "How do you communicate project progress to stakeholders?",
        ["regular status reports/demos, milestones and risks, tailored detail, single source of truth"],
      ],
      [
        "How do you handle feedback from a client?",
        ["listen, clarify, log it, prioritise, respond with plan, close the loop"],
      ],
      [
        "Are you comfortable participating in client meetings and technical discussions?",
        ["direct yes with brief grounding; how they prepare and communicate; honest, no invented client history"],
        { kind: "self-assessment", resume: true, accept: CL_INTRO },
      ],
      [
        "How do you take ownership of an issue until resolution?",
        ["acknowledge, drive investigation, keep updating, follow through to verification and prevention"],
      ],
    ],
  },
  {
    subject: "Scenario-Based Questions",
    kind: "scenario",
    resume: false,
    accept: CL_ONLY,
    rows: [
      [
        "The client reports a critical production bug just before a release. What would you do?",
        ["triage severity, reproduce, decide fix vs rollback vs delay, communicate status, regression test, post-release review"],
      ],
      [
        "The client requests a feature that conflicts with the existing architecture. How would you respond?",
        ["understand the underlying need, explain the conflict and cost, offer options (adapt/refactor/alternative), agree and document"],
      ],
      [
        "The client asks for an estimate before all requirements are clear. How would you handle it?",
        ["give a range with assumptions and risks, label as provisional, propose discovery, refine estimate later"],
      ],
      [
        "The client wants a feature delivered in two days, but your estimate is one week. What would you do?",
        ["do not blindly agree; explain the estimate, offer phased/MVP option or added resources, confirm priorities, agree explicitly"],
      ],
      [
        "You discover that a previously delivered feature does not meet the client's expectations. How would you resolve it?",
        ["own it, clarify the gap, agree fix plan and timeline, fix, verify with client, prevent recurrence"],
      ],
    ],
  },
]);

// ───────────────────────── Hiring Manager / Final Round (40) ─────────────────────────
const HM_FIT: SolveInterviewRound[] = ["hiring_manager", "hr_screening"];
const HM_JUDG: SolveInterviewRound[] = [
  "hiring_manager",
  "leadership",
  "behavioral",
  "project_deep_dive",
];
const HM_PEOPLE: SolveInterviewRound[] = ["hiring_manager", "leadership", "behavioral"];

const HM = build("HM", "hiring_manager", [
  {
    subject: "Career & Motivation",
    kind: "motivation",
    resume: true,
    accept: HM_FIT,
    rows: [
      ["Tell me about yourself.", undefined, { kind: "intro" }],
      ["Why are you looking for a job change?"],
      ["Why do you want to join our company?"],
      ["Why are you interested in this role?"],
      ["What are you looking for in your next opportunity?"],
      ["What motivates you as a software engineer?"],
    ],
  },
  {
    subject: "Ownership & Impact",
    kind: "star",
    resume: true,
    accept: HM_JUDG,
    rows: [
      ["What is your most significant professional achievement?"],
      ["Tell me about a project you owned end to end."],
      ["What business impact have you delivered through your technical work?"],
      ["Tell me about a difficult decision you made and its outcome."],
      ["What is the most challenging problem you have solved?"],
      ["How do you measure the success of your work?", undefined, { kind: "judgment" }],
    ],
  },
  {
    subject: "Technical Leadership & Judgment",
    kind: "judgment",
    resume: false,
    accept: HM_JUDG,
    rows: [
      [
        "How do you make technical decisions when multiple solutions are possible?",
        ["criteria (requirements, constraints, risk, cost, team skills), prototype/spike, trade-off docs/ADRs, involve stakeholders, revisit"],
      ],
      [
        "How do you balance technical debt with feature delivery?",
        ["make debt visible, quantify impact, allocate capacity, fix debt tied to features, avoid big-bang rewrites"],
      ],
      [
        "Tell me about a technical decision you would make differently today.",
        ["a real decision from the resume; honest reflection; what changed in thinking; no invented story"],
        { kind: "star", resume: true },
      ],
      [
        "How do you ensure your systems remain scalable and maintainable?",
        ["load testing/monitoring, clear boundaries, tests, code review, documentation, capacity planning, incremental refactoring"],
      ],
      [
        "How do you decide when to refactor versus rewrite?",
        ["default to incremental refactor; rewrite only when architecture blocks goals; assess risk, cost, business value, strangler approach"],
      ],
      [
        "How do you influence architecture decisions across teams?",
        ["write RFCs/ADRs, build consensus with data, listen, pilot, align with shared goals without formal authority"],
      ],
    ],
  },
  {
    subject: "Collaboration & Leadership",
    kind: "star",
    resume: true,
    accept: HM_PEOPLE,
    rows: [
      ["Tell me about a time you disagreed with your manager."],
      [
        "How do you handle conflicts within a team?",
        ["address early and privately, understand perspectives, focus on shared goals/facts, mediate, follow up"],
        { kind: "judgment", resume: false },
      ],
      [
        "How do you mentor and support junior engineers?",
        ["pairing, code review as teaching, stretch tasks, feedback, safe space to ask; ground any example in the resume"],
        { kind: "judgment", resume: true },
      ],
      [
        "How do you influence people without formal authority?",
        ["build trust, use data/prototypes, listen, find shared benefit, make it easy to adopt"],
        { kind: "judgment", resume: false },
      ],
      ["Tell me about a time you took ownership beyond your assigned responsibilities."],
      [
        "How do you handle underperformance or missed commitments within a team?",
        ["early private conversation, understand blockers, clear expectations, support, follow-up, escalate only if needed"],
        { kind: "judgment", resume: false },
      ],
    ],
  },
  {
    subject: "Execution & Prioritization",
    kind: "judgment",
    resume: false,
    accept: HM_PEOPLE,
    rows: [
      [
        "How do you prioritize competing business and technical requirements?",
        ["impact vs effort/risk, align with business goals, stakeholders involved, transparent trade-offs, reserve capacity for tech health"],
      ],
      [
        "Tell me about a time you delivered under a tight deadline.",
        undefined,
        { kind: "star", resume: true },
      ],
      [
        "How do you handle changing priorities?",
        ["clarify the why, assess impact, re-plan transparently, protect focus, communicate"],
      ],
      [
        "What would you do if your team could not meet a committed deadline?",
        ["raise early, options (scope/time/resources), decide with stakeholders, new plan, retrospective"],
      ],
      [
        "How do you manage risks in a critical project?",
        ["identify and rank risks early, mitigation owners, milestones/checkpoints, rollback plan, communicate"],
      ],
    ],
  },
  {
    subject: "Self-Awareness & Growth",
    kind: "self-assessment",
    resume: true,
    accept: ["hiring_manager", "hr_screening", "behavioral"],
    rows: [
      ["What are your biggest strengths?"],
      ["What is one area you are actively improving?"],
      ["Tell me about a failure and what you learned from it.", undefined, { kind: "star" }],
      ["What feedback have you received that changed how you work?", undefined, { kind: "star" }],
      ["Where do you see yourself in the next three to five years?", undefined, { kind: "motivation" }],
    ],
  },
  {
    subject: "Role Fit & Closing",
    kind: "motivation",
    resume: true,
    accept: HM_FIT,
    rows: [
      ["Why should we hire you?"],
      ["What differentiates you from other candidates?"],
      ["What would your priorities be in your first 90 days?", undefined, { resume: false }],
      ["What kind of team and manager help you perform at your best?", undefined, { kind: "self-assessment" }],
      ["Do you have any concerns about this role?", undefined, { kind: "closing" }],
      ["Do you have any questions for me?", undefined, { kind: "closing", resume: false }],
    ],
  },
]);

export const DATASET: TestQuestion[] = [...HR, ...TECH, ...BEH, ...CLIENT, ...HM];

export const EXPECTED_COUNTS: Record<DatasetRound, number> = {
  hr_screening: 25,
  technical_screening: 63,
  behavioral: 35,
  client: 38,
  hiring_manager: 40,
};

/**
 * 100 Senior Backend Engineer (8-12+ years) technical interview questions
 * spanning 15 top-level categories and all Section-10 sub-categories.
 */

export type TopCategory =
  | "Python"
  | "Django"
  | "FastAPI"
  | "Java"
  | "Spring Boot"
  | "C# / .NET / ASP.NET Core"
  | "JavaScript / TypeScript / Node.js"
  | "PHP"
  | "Go"
  | "C / C++"
  | "SQL and Database Concepts"
  | "OOP and Design Patterns"
  | "REST APIs and Microservices"
  | "Redis, Celery, RabbitMQ and Kafka"
  | "Backend Architecture, Security and Performance";

export type SubCategory =
  | "Python"
  | "Django"
  | "FastAPI"
  | "Java"
  | "Spring Boot"
  | "C# / .NET"
  | "ASP.NET Core"
  | "JavaScript"
  | "TypeScript"
  | "Node.js"
  | "PHP"
  | "Go"
  | "C / C++"
  | "SQL and Databases"
  | "OOP and Design Patterns"
  | "REST APIs"
  | "Microservices"
  | "Redis"
  | "Celery"
  | "RabbitMQ"
  | "Kafka"
  | "Backend Architecture"
  | "Security and Performance";

export type QuestionType =
  | "simple_technical"
  | "conceptual"
  | "internal_working"
  | "scenario_based"
  | "production_issue"
  | "architecture";

export type CodeExpectation = "required" | "helpful" | "optional";

export type BenchmarkQuestion = {
  id: string;
  language: string;
  technology: string;
  category: TopCategory;
  subCategory: SubCategory;
  questionType: QuestionType;
  codeExpectation: CodeExpectation;
  question: string;
  keyPoints: string[];
};

export const EXPECTED_CATEGORY_COUNTS: Record<TopCategory, number> = {
  Python: 10,
  Django: 8,
  FastAPI: 5,
  Java: 8,
  "Spring Boot": 5,
  "C# / .NET / ASP.NET Core": 12,
  "JavaScript / TypeScript / Node.js": 8,
  PHP: 4,
  Go: 4,
  "C / C++": 3,
  "SQL and Database Concepts": 10,
  "OOP and Design Patterns": 5,
  "REST APIs and Microservices": 5,
  "Redis, Celery, RabbitMQ and Kafka": 5,
  "Backend Architecture, Security and Performance": 8,
};

export const BENCHMARK_QUESTIONS: BenchmarkQuestion[] = [
  // ═══════════════════════════════ PYTHON (10) ═══════════════════════════════
  {
    id: "Q001",
    language: "Python",
    technology: "CPython Runtime",
    category: "Python",
    subCategory: "Python",
    questionType: "internal_working",
    codeExpectation: "optional",
    question:
      "How does CPython's Global Interpreter Lock work internally, and why does it hurt CPU-bound threads while still letting I/O-bound multithreading scale?",
    keyPoints: [
      "Mutex protecting CPython object refcounts and interpreter state so only one thread executes Python bytecode at a time",
      "Switch interval (sys.getswitchinterval, default 5ms) forces GIL release/reacquisition",
      "Blocking I/O syscalls and C extensions (NumPy, hashlib, DB drivers) release the GIL around native calls",
      "Use multiprocessing, native extensions, or subinterpreters/free-threaded Python (PEP 703) for CPU-bound parallelism",
    ],
  },
  {
    id: "Q002",
    language: "Python",
    technology: "CPython Memory & GC",
    category: "Python",
    subCategory: "Python",
    questionType: "internal_working",
    codeExpectation: "optional",
    question:
      "How do CPython's reference counting and generational garbage collector work together, and how can memory leaks still occur in a long-running Python backend service?",
    keyPoints: [
      "Immediate deallocation when ob_refcnt reaches zero",
      "Generational cyclic GC (gen 0, 1, 2) detects reference cycles among container objects",
      "Leaks occur via unintended strong references (module globals, unbounded caches, closures, event callbacks, logging handlers, exception tracebacks)",
      "Memory fragmentation / pymalloc arenas not immediately returning freed pages to OS",
    ],
  },
  {
    id: "Q003",
    language: "Python",
    technology: "Python asyncio",
    category: "Python",
    subCategory: "Python",
    questionType: "production_issue",
    codeExpectation: "helpful",
    question:
      "Explain what happens internally in a Python asyncio service when a coroutine runs a synchronous blocking call like requests.get or heavy JSON parsing, and how you detect and fix it.",
    keyPoints: [
      "Single-threaded cooperative event loop stalls; no other coroutines make progress, causing tail latency spikes and health-check timeouts",
      "Detect with PYTHONASYNCIODEBUG=1 / slow callback warnings, event-loop lag metrics, or py-spy profiling",
      "Fix by replacing with async libraries (httpx, asyncpg) or offloading blocking work via asyncio.to_thread / ProcessPoolExecutor",
    ],
  },
  {
    id: "Q004",
    language: "Python",
    technology: "Python Data Model",
    category: "Python",
    subCategory: "Python",
    questionType: "internal_working",
    codeExpectation: "helpful",
    question:
      "How do Python descriptors and __slots__ work under the hood, and when does using __slots__ meaningfully improve backend service performance?",
    keyPoints: [
      "Descriptor protocol (__get__, __set__, __delete__) powers properties, methods, classmethod/staticmethod; data vs non-data descriptor lookup precedence",
      "__slots__ replaces per-instance __dict__ hash table with fixed-offset C struct slots via member descriptors",
      "Saves significant RAM and slightly speeds attribute access when holding millions of small objects",
      "Trade-offs: no dynamic attributes unless __dict__ included, multiple inheritance caveats, pickling/weakref considerations",
    ],
  },
  {
    id: "Q005",
    language: "Python",
    technology: "Python Generators",
    category: "Python",
    subCategory: "Python",
    questionType: "conceptual",
    codeExpectation: "helpful",
    question:
      "How do Python generators manage execution state between yields, and how would you use them to stream and transform a multi-gigabyte CSV export without running out of memory?",
    keyPoints: [
      "Generator frame object stays on the heap preserving local variables and instruction pointer across yield suspensions",
      "Lazy pull-based pipeline avoids loading entire file or result set into RAM (O(1) memory per row/chunk)",
      "Combine DB server-side cursor / chunked reads with generator pipeline and StreamingResponse",
      "Handle cleanup with try/finally inside generator (GeneratorExit on close)",
    ],
  },
  {
    id: "Q006",
    language: "Python",
    technology: "Python Core Semantics",
    category: "Python",
    subCategory: "Python",
    questionType: "simple_technical",
    codeExpectation: "helpful",
    question:
      "Why are mutable default arguments and late-binding closures in loops common sources of subtle bugs in Python, and how do you prevent both?",
    keyPoints: [
      "Default parameter values are evaluated once at function definition time (stored in __defaults__), not per call",
      "Fix mutable default with None sentinel and initialize inside function body",
      "Closures capture variables by cell reference, not value, so loop lambdas all see the final loop variable value",
      "Fix late binding with default argument capture (e.g. x=x) or functools.partial",
    ],
  },
  {
    id: "Q007",
    language: "Python",
    technology: "Python Concurrency",
    category: "Python",
    subCategory: "Python",
    questionType: "scenario_based",
    codeExpectation: "optional",
    question:
      "How do you choose between asyncio, ThreadPoolExecutor, and ProcessPoolExecutor for a Python backend service that calls external APIs, queries PostgreSQL, and generates PDF reports?",
    keyPoints: [
      "asyncio for high-concurrency non-blocking I/O (many external HTTP calls / async DB) with low memory per task",
      "ThreadPoolExecutor for moderate concurrency with blocking/legacy sync libraries that release the GIL",
      "ProcessPoolExecutor (or separate worker queue) for CPU-bound PDF rendering to bypass the GIL",
      "Trade-offs: pickling overhead and memory duplication in multiprocessing; event loop blocking risk in asyncio",
    ],
  },
  {
    id: "Q008",
    language: "Python",
    technology: "Python Decorators",
    category: "Python",
    subCategory: "Python",
    questionType: "conceptual",
    codeExpectation: "required",
    question:
      "Explain how parameterized decorators work in Python and write a concise retry decorator with exponential backoff that preserves wrapped function metadata.",
    keyPoints: [
      "Three-level nesting: factory taking config -> decorator taking func -> wrapper executing call",
      "functools.wraps preserves __name__, __doc__, __wrapped__, and annotations",
      "Catch only specific transient exceptions, apply exponential backoff (ideally with jitter), re-raise after max attempts",
    ],
  },
  {
    id: "Q009",
    language: "Python",
    technology: "Python Profiling & Debugging",
    category: "Python",
    subCategory: "Python",
    questionType: "production_issue",
    codeExpectation: "optional",
    question:
      "How would you troubleshoot and resolve the root cause when a Python worker process's RSS memory grows steadily over 12 hours until Kubernetes OOM-kills it?",
    keyPoints: [
      "Check whether growth is Python heap vs native C-extension memory vs allocator fragmentation",
      "Use tracemalloc snapshots / memray / objgraph to diff allocations and find growing reference chains",
      "Check common culprits: unbounded lru_cache, global lists, unclosed connections/sessions, pandas/lxml/C buffers",
      "Immediate mitigation (max-tasks-per-child worker recycling, bounded caches) plus permanent leak fix",
    ],
  },
  {
    id: "Q010",
    language: "Python",
    technology: "Python Context Managers",
    category: "Python",
    subCategory: "Python",
    questionType: "conceptual",
    codeExpectation: "helpful",
    question:
      "How do Python context managers work internally, including exception handling in __exit__ and async context managers, and when would you build a custom one?",
    keyPoints: [
      "__enter__ acquires resource and returns bound value; __exit__(exc_type, exc_val, exc_tb) always runs on block exit",
      "Returning truthy from __exit__ suppresses the exception; returning False/None lets it propagate",
      "@contextmanager / @asynccontextmanager simplify implementation via try/yield/finally",
      "Used for DB transactions, distributed locks, telemetry spans, temp files, and HTTP clients",
    ],
  },

  // ═══════════════════════════════ DJANGO (8) ═══════════════════════════════
  {
    id: "Q011",
    language: "Python",
    technology: "Django ORM",
    category: "Django",
    subCategory: "Django",
    questionType: "production_issue",
    codeExpectation: "helpful",
    question:
      "How do select_related and prefetch_related differ internally in Django ORM, and how do you use custom Prefetch objects to eliminate N+1 queries without over-fetching?",
    keyPoints: [
      "select_related generates SQL JOINs in one query for single-valued relations (ForeignKey, OneToOne)",
      "prefetch_related runs a separate IN query per relation and joins in Python for multi-valued relations (ManyToMany, reverse FK)",
      "Prefetch(lookup, queryset=..., to_attr=...) filters/orders prefetched rows and avoids invalidating cache",
      "Also mention only()/defer() and django-debug-toolbar / assertNumQueries for verification",
    ],
  },
  {
    id: "Q012",
    language: "Python",
    technology: "Django Transactions",
    category: "Django",
    subCategory: "Django",
    questionType: "scenario_based",
    codeExpectation: "helpful",
    question:
      "How do you prevent race conditions and double-spending in a Django wallet or inventory update endpoint using transaction.atomic and select_for_update?",
    keyPoints: [
      "Wrap read-check-write inside transaction.atomic() and lock target rows with select_for_update()",
      "Discuss nowait=True vs skip_locked=True (for worker queues) and consistent lock ordering to avoid deadlocks",
      "Alternative: atomic conditional UPDATE with F() expressions and WHERE balance >= amount checking rows updated",
      "Keep external API calls outside the atomic block to avoid holding DB row locks",
    ],
  },
  {
    id: "Q013",
    language: "Python",
    technology: "Django Migrations",
    category: "Django",
    subCategory: "Django",
    questionType: "production_issue",
    codeExpectation: "optional",
    question:
      "How do you execute zero-downtime Django database migrations on a 100-million-row PostgreSQL table when adding a non-nullable column, creating an index, or renaming a column?",
    keyPoints: [
      "Expand-and-contract pattern across multiple deploys so old and new app code coexist safely",
      "Avoid ACCESS EXCLUSIVE lock timeouts: set lock_timeout, add nullable column first (or PG11+ constant default), backfill in batches, add NOT VALID check constraint then VALIDATE",
      "Use AddIndexConcurrently with atomic = False on the migration",
      "Never rename/drop columns directly in one deploy; dual-write, migrate reads, then remove",
    ],
  },
  {
    id: "Q014",
    language: "Python",
    technology: "Django Middleware",
    category: "Django",
    subCategory: "Django",
    questionType: "internal_working",
    codeExpectation: "optional",
    question:
      "How does Django's middleware onion architecture process requests, responses, and view exceptions, and why does middleware ordering matter in production?",
    keyPoints: [
      "Middleware wraps get_response like an onion: request phase runs top-to-bottom, response phase runs bottom-to-top",
      "Short-circuiting returns early without invoking inner middleware or view",
      "process_exception runs on view exceptions; SecurityMiddleware, SessionMiddleware, AuthenticationMiddleware, CsrfViewMiddleware order is critical",
      "Thread-safety: middleware is instantiated once per process, so never store per-request mutable state on self",
    ],
  },
  {
    id: "Q015",
    language: "Python",
    technology: "Django ORM Expressions",
    category: "Django",
    subCategory: "Django",
    questionType: "conceptual",
    codeExpectation: "helpful",
    question:
      "How do Django ORM F() expressions, Q() objects, and Subquery/OuterRef work, and when should you push logic into the database with them instead of Python?",
    keyPoints: [
      "F() generates SQL column references enabling atomic in-DB updates without race conditions or loading rows into Python",
      "Q() composes complex AND/OR/NOT WHERE predicates dynamically",
      "Subquery/OuterRef runs correlated subqueries for latest-per-group or annotated metrics without N+1",
      "Note gotcha: after update with F(), call refresh_from_db() before reading updated field on an instance",
    ],
  },
  {
    id: "Q016",
    language: "Python",
    technology: "Django Database Pooling",
    category: "Django",
    subCategory: "Django",
    questionType: "production_issue",
    codeExpectation: "optional",
    question:
      "What are the trade-offs of Django's CONN_MAX_AGE versus external connection pooling with PgBouncer in transaction pooling mode, and what Django settings must change when using PgBouncer?",
    keyPoints: [
      "CONN_MAX_AGE keeps one persistent connection per worker thread/process, which can exhaust Postgres max_connections at scale",
      "PgBouncer transaction pooling multiplexes many app workers onto far fewer Postgres backend connections",
      "With PgBouncer transaction mode: set CONN_MAX_AGE=0 (or CONN_HEALTH_CHECKS) and DISABLE_SERVER_SIDE_CURSORS=True (named cursors break across transactions)",
      "Mention prepared statements / session-level state incompatibilities in transaction pooling",
    ],
  },
  {
    id: "Q017",
    language: "Python",
    technology: "Django Signals & Architecture",
    category: "Django",
    subCategory: "Django",
    questionType: "scenario_based",
    codeExpectation: "optional",
    question:
      "Explain why many senior Django teams avoid Django signals like post_save for core business logic, and what bug occurs if a signal enqueues a Celery task without transaction.on_commit.",
    keyPoints: [
      "Signals hide control flow, execute synchronously, are bypassed by bulk_create/QuerySet.update(), and hurt testability/debugging",
      "Without transaction.on_commit(), Celery worker may run before the DB transaction commits (reading stale/missing rows) or run even if the transaction rolls back",
      "Prefer explicit service-layer functions and transaction.on_commit() (or transactional outbox) for side effects",
    ],
  },
  {
    id: "Q018",
    language: "Python",
    technology: "Django REST Framework",
    category: "Django",
    subCategory: "Django",
    questionType: "scenario_based",
    codeExpectation: "optional",
    question:
      "A Django REST Framework list endpoint takes 3 seconds even though the SQL queries finish in 40 milliseconds. What DRF serializer bottlenecks would you check and how would you optimize it?",
    keyPoints: [
      "DRF ModelSerializer object instantiation, nested serializers, and SerializerMethodField overhead on large pages",
      "Hidden per-row DB queries inside SerializerMethodField or property accessors",
      "Optimizations: paginate strictly, separate lightweight read serializers, use values()/values_list() or dataclass serialization for hot read endpoints, defer unused fields",
    ],
  },

  // ═══════════════════════════════ FASTAPI (5) ═══════════════════════════════
  {
    id: "Q019",
    language: "Python",
    technology: "FastAPI Execution Model",
    category: "FastAPI",
    subCategory: "FastAPI",
    questionType: "internal_working",
    codeExpectation: "optional",
    question:
      "How does FastAPI execute an async def endpoint differently from a regular def endpoint internally, and what goes wrong if you put blocking SQLAlchemy calls inside an async def route?",
    keyPoints: [
      "async def runs directly on the main asyncio event loop; regular def is dispatched to Starlette/AnyIO's external worker threadpool (default 40 threads)",
      "Blocking sync I/O inside async def freezes the entire event loop for all concurrent requests on that worker",
      "Sync def endpoints can still saturate the 40-thread pool under slow downstream calls if not tuned or migrated to async drivers",
    ],
  },
  {
    id: "Q020",
    language: "Python",
    technology: "FastAPI Dependency Injection",
    category: "FastAPI",
    subCategory: "FastAPI",
    questionType: "internal_working",
    codeExpectation: "helpful",
    question:
      "How does FastAPI's Depends() dependency injection lifecycle work, including per-request caching and yield dependencies for database session cleanup?",
    keyPoints: [
      "Dependency DAG resolved per request; by default use_cache=True reuses the same dependency result within one request",
      "yield dependencies run setup before the route and teardown (finally block) after the response is built",
      "Exceptions in the route propagate into the yield point so rollback/cleanup can occur cleanly",
      "Note interaction with StreamingResponse (teardown timing in newer FastAPI versions)",
    ],
  },
  {
    id: "Q021",
    language: "Python",
    technology: "FastAPI & Pydantic v2",
    category: "FastAPI",
    subCategory: "FastAPI",
    questionType: "conceptual",
    codeExpectation: "helpful",
    question:
      "How does Pydantic v2 improve validation and serialization performance in FastAPI, and what pitfalls arise with response_model validation on large payloads?",
    keyPoints: [
      "Pydantic v2 core is implemented in Rust (pydantic-core), compiling schema validators/serializers for much faster throughput",
      "response_model re-validates and copies outbound data, which can add CPU overhead on large lists of ORM objects",
      "Mitigations: paginate, return pre-validated models or direct ORJSONResponse when response shape is already guaranteed, avoid redundant from_attributes conversions",
    ],
  },
  {
    id: "Q022",
    language: "Python",
    technology: "FastAPI Background Tasks",
    category: "FastAPI",
    subCategory: "FastAPI",
    questionType: "scenario_based",
    codeExpectation: "optional",
    question:
      "When would you use FastAPI's built-in BackgroundTasks in production versus moving the work to an external queue like Celery, RQ, or Kafka?",
    keyPoints: [
      "BackgroundTasks runs in-process after sending the HTTP response — no persistence, no retries, no dead-letter queue, lost on pod crash/restart",
      "Also shares worker CPU/memory/threadpool with live HTTP traffic",
      "Acceptable only for lightweight, fire-and-forget non-critical work (e.g. non-critical audit log/metrics)",
      "Use durable external queues for billing, emails, webhooks, long jobs, or anything requiring retries/guarantees",
    ],
  },
  {
    id: "Q023",
    language: "Python",
    technology: "FastAPI Production Deployment",
    category: "FastAPI",
    subCategory: "FastAPI",
    questionType: "production_issue",
    codeExpectation: "optional",
    question:
      "When running FastAPI in production behind Kubernetes with multiple Uvicorn workers, how do you size workers, handle graceful shutdown, and prevent database connection pool exhaustion?",
    keyPoints: [
      "Prefer 1 Uvicorn worker per container in Kubernetes (let K8s handle replicas/CPU limits) or size workers carefully to CPU quota",
      "Connection multiplication: pods × workers × pool_size(+max_overflow) must stay below DB/PgBouncer limits",
      "Graceful shutdown: handle SIGTERM, configure preStop hook + timeout-graceful-shutdown, close DB/HTTP pools in lifespan context manager",
    ],
  },

  // ═══════════════════════════════ JAVA (8) ═══════════════════════════════
  {
    id: "Q024",
    language: "Java",
    technology: "Java Memory Model",
    category: "Java",
    subCategory: "Java",
    questionType: "internal_working",
    codeExpectation: "optional",
    question:
      "How does the Java Memory Model enforce visibility and ordering via happens-before, and what are the exact differences between volatile, synchronized, and Atomic classes?",
    keyPoints: [
      "JMM allows CPU caching and instruction reordering unless bounded by happens-before edges",
      "volatile guarantees visibility and ordering (memory barriers) for single reads/writes, NOT compound atomicity (count++)",
      "synchronized guarantees mutual exclusion plus visibility/ordering on monitor enter/exit",
      "Atomic* classes use hardware CAS (lock-free) with volatile semantics for atomic compound updates",
    ],
  },
  {
    id: "Q025",
    language: "Java",
    technology: "JVM Garbage Collection",
    category: "Java",
    subCategory: "Java",
    questionType: "production_issue",
    codeExpectation: "optional",
    question:
      "How do G1GC and Generational ZGC differ in how they manage heap regions and pause times, and how do you diagnose GC thrashing in a latency-sensitive Java microservice?",
    keyPoints: [
      "G1GC divides heap into regions, targets configurable pause times (MaxGCPauseMillis), uses Remembered Sets and Evacuation pauses; humongous allocations (>50% region) cause fragmentation",
      "ZGC uses colored pointers and load barriers to perform concurrent relocation with sub-millisecond pauses regardless of heap size, trading slight CPU/memory overhead",
      "Diagnose thrashing with GC logs (-Xlog:gc*), allocation rate vs promotion rate, heap dumps (MAT/JFR), and checking live-set size vs heap ceiling",
    ],
  },
  {
    id: "Q026",
    language: "Java",
    technology: "Java Concurrency",
    category: "Java",
    subCategory: "Java",
    questionType: "internal_working",
    codeExpectation: "optional",
    question:
      "How does ConcurrentHashMap work internally in Java 8 and later, and why is its iterator weakly consistent rather than fail-fast?",
    keyPoints: [
      "Replaced Java 7 Segment locking with lock-free CAS for empty bin insertion and fine-grained synchronized locking on the head node of a bin",
      "Reads are mostly lock-free via volatile node val/next fields; buckets treeify into Red-Black trees above threshold (8) when table >= 64",
      "Size tracking uses striped CounterCell array (LongAdder style) to avoid contention",
      "Weakly consistent iterators never throw ConcurrentModificationException and reflect some updates without locking the whole table",
    ],
  },
  {
    id: "Q027",
    language: "Java",
    technology: "Java Virtual Threads",
    category: "Java",
    subCategory: "Java",
    questionType: "scenario_based",
    codeExpectation: "optional",
    question:
      "How do Java Virtual Threads work on top of platform carrier threads, what causes carrier thread pinning, and when should you avoid virtual threads?",
    keyPoints: [
      "M:N user-mode threads scheduled by JVM onto a ForkJoinPool of carrier platform threads; blocking I/O unmounts the virtual thread continuation from the carrier",
      "Pinning occurs when blocking inside synchronized blocks (in Java 21; largely addressed by JEP 491 in Java 24) or native JNI calls, starving carrier threads",
      "Mitigate pinning with ReentrantLock; avoid virtual threads for CPU-bound work and do not pool virtual threads (use Semaphore for concurrency limits instead)",
    ],
  },
  {
    id: "Q028",
    language: "Java",
    technology: "Java Async Concurrency",
    category: "Java",
    subCategory: "Java",
    questionType: "scenario_based",
    codeExpectation: "helpful",
    question:
      "What happens when you run blocking I/O inside CompletableFuture.supplyAsync without a custom Executor, and how do you size thread pools and apply backpressure properly?",
    keyPoints: [
      "Default uses ForkJoinPool.commonPool() sized to CPU cores - 1; blocking I/O starves parallel streams and unrelated async tasks across the JVM",
      "Always supply a dedicated bounded ExecutorService with explicit queue bounds and rejection policy (CallerRunsPolicy or fail-fast 429)",
      "Size I/O pools based on downstream capacity/DB connection limits and concurrency, not naive unbounded queues (Executors.newFixedThreadPool has unbounded LinkedBlockingQueue -> OOM risk)",
    ],
  },
  {
    id: "Q029",
    language: "Java",
    technology: "Java Collections",
    category: "Java",
    subCategory: "Java",
    questionType: "simple_technical",
    codeExpectation: "helpful",
    question:
      "What happens in Java's HashMap and HashSet if a class violates the equals and hashCode contract or uses mutable fields as map keys?",
    keyPoints: [
      "Equal objects must return the same hashCode; otherwise get()/contains() hashes to the wrong bucket and misses the entry",
      "Mutating a key field after insertion changes its hashCode while the entry stays in the old bucket, making it unreachable and causing a memory leak",
      "Keys should be immutable (records, String, UUID, immutable value objects)",
    ],
  },
  {
    id: "Q030",
    language: "Java",
    technology: "JVM Troubleshooting",
    category: "Java",
    subCategory: "Java",
    questionType: "production_issue",
    codeExpectation: "optional",
    question:
      "How would you investigate whether a production Java service hitting 100% CPU and stalling requests is suffering from a deadlock, an infinite loop, or GC thrashing without restarting blindly?",
    keyPoints: [
      "Capture evidence before restarting: multiple thread dumps (jcmd Thread.print / jstack) spaced seconds apart",
      "Map hot OS thread IDs (top -H) to hex nid in thread dump to pinpoint looping or GC threads",
      "Deadlocks show explicitly in jstack ('Found one Java-level deadlock') with BLOCKED threads and low CPU, whereas spin loops/GC thrashing pin CPU",
      "Use Java Flight Recorder (JFR) / async-profiler flame graphs and GC logs to confirm root cause",
    ],
  },
  {
    id: "Q031",
    language: "Java",
    technology: "JVM References & ThreadLocal",
    category: "Java",
    subCategory: "Java",
    questionType: "internal_working",
    codeExpectation: "optional",
    question:
      "How does ThreadLocal store per-thread data internally in Java, and what causes memory leaks and cross-request data leakage in servlet thread pools when entries are not cleared?",
    keyPoints: [
      "Each Thread holds a ThreadLocalMap whose entries hold a WeakReference to the ThreadLocal key and a StrongReference to the value",
      "When the ThreadLocal key is GC'd, the entry becomes stale (null key) but the value stays strongly referenced until the thread exits or the map rehashes",
      "In long-lived thread pools, threads never exit — leaking memory and potentially leaking user/tenant context to the next request on that thread",
      "Always call threadLocal.remove() in a try/finally block (or use ScopedValue in modern Java)",
    ],
  },

  // ═══════════════════════════════ SPRING BOOT (5) ═══════════════════════════════
  {
    id: "Q032",
    language: "Java",
    technology: "Spring Transactions",
    category: "Spring Boot",
    subCategory: "Spring Boot",
    questionType: "internal_working",
    codeExpectation: "helpful",
    question:
      "How does Spring's @Transactional work internally with proxies, why does self-invocation silently bypass it, and how do propagation modes and checked exceptions affect rollback?",
    keyPoints: [
      "Spring wraps beans in JDK dynamic or CGLIB AOP proxies; internal this.method() calls bypass the proxy so no transaction interceptor runs",
      "Default rolls back only on unchecked (RuntimeException/Error), NOT checked exceptions unless rollbackFor is specified",
      "REQUIRED joins existing tx; REQUIRES_NEW suspends outer tx and opens a second DB connection (risking connection pool deadlock under load)",
      "Fix self-invocation by extracting to a separate bean (or AspectJ weaving)",
    ],
  },
  {
    id: "Q033",
    language: "Java",
    technology: "Spring IoC Container",
    category: "Spring Boot",
    subCategory: "Spring Boot",
    questionType: "conceptual",
    codeExpectation: "helpful",
    question:
      "What happens when you inject a prototype-scoped Spring bean into a singleton-scoped bean, and what are the clean ways to solve it?",
    keyPoints: [
      "Dependency injection happens once when the singleton is created, so the prototype bean becomes effectively a singleton (captive/stale instance)",
      "Solutions: inject ObjectProvider<T> / Provider<T>, use @Lookup method injection, or use ScopedProxyMode (proxy overhead)",
      "Often better: keep beans stateless singletons and pass per-call state as method parameters",
    ],
  },
  {
    id: "Q034",
    language: "Java",
    technology: "Spring Data JPA / Hibernate",
    category: "Spring Boot",
    subCategory: "Spring Boot",
    questionType: "production_issue",
    codeExpectation: "optional",
    question:
      "Why is spring.jpa.open-in-view=true dangerous in high-traffic Spring Boot APIs, and how do you handle LazyInitializationException cleanly after disabling it?",
    keyPoints: [
      "OSIV holds the Hibernate Session and database connection open for the entire HTTP request (including serialization and downstream calls), exhausting HikariCP under load and hiding N+1 queries",
      "Disabling OSIV closes the persistence context at the service transaction boundary, surfacing lazy loads as LazyInitializationException",
      "Fix by fetching needed associations explicitly with JOIN FETCH / @EntityGraph or projecting directly to DTOs inside @Transactional(readOnly = true) methods",
    ],
  },
  {
    id: "Q035",
    language: "Java",
    technology: "Spring Boot Auto-Configuration",
    category: "Spring Boot",
    subCategory: "Spring Boot",
    questionType: "internal_working",
    codeExpectation: "optional",
    question:
      "How does Spring Boot auto-configuration decide which beans to create at startup, and how do you debug or override an unwanted auto-configured bean?",
    keyPoints: [
      "@EnableAutoConfiguration loads candidate classes from META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports",
      "Evaluated via @Conditional annotations (@ConditionalOnClass, @ConditionalOnMissingBean, @ConditionalOnProperty)",
      "User-defined beans normally win over @ConditionalOnMissingBean; can also exclude via @SpringBootApplication(exclude=...) or spring.autoconfigure.exclude",
      "Debug with --debug (ConditionEvaluationReport) or Actuator /conditions endpoint",
    ],
  },
  {
    id: "Q036",
    language: "Java",
    technology: "Spring Security",
    category: "Spring Boot",
    subCategory: "Spring Boot",
    questionType: "architecture",
    codeExpectation: "optional",
    question:
      "How does the Spring Security filter chain authenticate and authorize a stateless JWT API request from incoming HTTP call to SecurityContextHolder?",
    keyPoints: [
      "DelegatingFilterProxy -> FilterChainProxy -> ordered SecurityFilterChain filters",
      "Stateless config sets SessionCreationPolicy.STATELESS and disables CSRF for bearer-token APIs",
      "JWT filter (or OAuth2 Resource Server BearerTokenAuthenticationFilter) validates signature/exp/iss/aud, builds Authentication with GrantedAuthorities, stores in ThreadLocal SecurityContextHolder",
      "AuthorizationFilter checks route rules / @PreAuthorize; SecurityContextHolder is cleared on request exit",
    ],
  },

  // ═══════════════════ C# / .NET / ASP.NET CORE (12: 6 + 6) ═══════════════════
  {
    id: "Q037",
    language: "C#",
    technology: ".NET Async Runtime",
    category: "C# / .NET / ASP.NET Core",
    subCategory: "C# / .NET",
    questionType: "internal_working",
    codeExpectation: "helpful",
    question:
      "How does the C# compiler transform an async/await method into a state machine, when should you use ValueTask instead of Task, and what are ValueTask's consumption rules?",
    keyPoints: [
      "Compiler generates an IAsyncStateMachine struct tracking state, locals, and awaiter continuations without blocking a thread",
      "ValueTask<T> avoids heap allocation when the hot path frequently completes synchronously (e.g. cache hit or buffered socket read)",
      "ValueTask rules: must be awaited at most once, never awaited concurrently, never call .Result/.GetAwaiter().GetResult() before completion; convert via .AsTask() if reuse is needed",
      "Mention SynchronizationContext capture and ConfigureAwait(false) in reusable libraries",
    ],
  },
  {
    id: "Q038",
    language: "C#",
    technology: ".NET Garbage Collector",
    category: "C# / .NET / ASP.NET Core",
    subCategory: "C# / .NET",
    questionType: "internal_working",
    codeExpectation: "optional",
    question:
      "How do .NET GC generations (Gen 0, Gen 1, Gen 2, and the Large Object Heap) work internally, and how do you avoid LOH fragmentation and GC pause spikes in high-throughput services?",
    keyPoints: [
      "Generational hypothesis: short-lived objects die in Gen 0; survivors promote to Gen 1 -> Gen 2 (expensive full/background GC)",
      "Objects >= 85,000 bytes go straight to LOH, which is collected only during Gen 2 GCs and not compacted by default (causing fragmentation)",
      "Server GC uses one heap/thread per logical core for throughput; Workstation GC targets lower memory footprint",
      "Avoid LOH churn with ArrayPool<T>, RecyclableMemoryStream, Span<T>, and streaming instead of giant byte[]/string buffers",
    ],
  },
  {
    id: "Q039",
    language: "C#",
    technology: ".NET High-Performance Memory",
    category: "C# / .NET / ASP.NET Core",
    subCategory: "C# / .NET",
    questionType: "conceptual",
    codeExpectation: "helpful",
    question:
      "How do Span<T> and Memory<T> enable zero-allocation slicing in C#, and why can Span<T> not be stored as a class field or used across an await boundary?",
    keyPoints: [
      "Span<T> is a ref struct (stack-only) wrapping a managed pointer + length over arrays, stackalloc, or native memory without allocating substrings/copies",
      "Because it contains an interior pointer that GC must track on the stack and cannot be boxed onto the heap, it cannot live in class fields, closures, or async state machines (which may be heap-boxed across await)",
      "Memory<T> is a regular struct safe across await boundaries; call .Span synchronously inside each step",
    ],
  },
  {
    id: "Q040",
    language: "C#",
    technology: "LINQ & Entity Framework Core",
    category: "C# / .NET / ASP.NET Core",
    subCategory: "C# / .NET",
    questionType: "production_issue",
    codeExpectation: "helpful",
    question:
      "What is the internal difference between IEnumerable<T> and IQueryable<T> in C#, and how can returning IEnumerable from a repository cause catastrophic production performance bugs?",
    keyPoints: [
      "IEnumerable<T> uses Func<T, bool> delegates executed in-memory via LINQ-to-Objects",
      "IQueryable<T> builds an Expression<Func<T, bool>> tree translated by the query provider (EF Core) into SQL executed on the database",
      "Casting to IEnumerable<T> before .Where()/.Take() pulls the entire table into app memory before filtering",
      "Also mention deferred execution and accidental multiple enumeration causing repeated SQL queries",
    ],
  },
  {
    id: "Q041",
    language: "C#",
    technology: ".NET Resource Management",
    category: "C# / .NET / ASP.NET Core",
    subCategory: "C# / .NET",
    questionType: "conceptual",
    codeExpectation: "helpful",
    question:
      "How do IDisposable, IAsyncDisposable, and finalizers work in .NET, and why should most classes avoid writing a finalizer?",
    keyPoints: [
      "IDisposable / using provides deterministic cleanup of managed/unmanaged resources (sockets, DB connections, file handles); IAsyncDisposable / await using supports async flush/close",
      "Finalizers (~Class) run non-deterministically on a single finalizer thread, promote objects to an older generation (delayed GC), and hurt throughput",
      "Wrap raw unmanaged handles in SafeHandle instead of writing custom finalizers; call GC.SuppressFinalize(this) when implementing the full Dispose pattern",
    ],
  },
  {
    id: "Q042",
    language: "C#",
    technology: ".NET Concurrency",
    category: "C# / .NET / ASP.NET Core",
    subCategory: "C# / .NET",
    questionType: "scenario_based",
    codeExpectation: "helpful",
    question:
      "Explain why you cannot await inside a C# lock block, how SemaphoreSlim solves async locking, and what concurrency pitfall exists with ConcurrentDictionary.GetOrAdd.",
    keyPoints: [
      "lock uses Monitor.Enter/Exit which has thread affinity; an await continuation can resume on a different threadpool thread, breaking ownership",
      "Use SemaphoreSlim(1, 1) with await WaitAsync() and Release() in finally for async critical sections",
      "ConcurrentDictionary.GetOrAdd's valueFactory is NOT executed under a lock, so concurrent misses can execute the factory multiple times (wasting DB/API calls) before discarding duplicates",
      "Mitigate double execution with ConcurrentDictionary<K, Lazy<T>> or single-flight keying",
    ],
  },
  {
    id: "Q043",
    language: "C#",
    technology: "ASP.NET Core DI",
    category: "C# / .NET / ASP.NET Core",
    subCategory: "ASP.NET Core",
    questionType: "production_issue",
    codeExpectation: "helpful",
    question:
      "How do Singleton, Scoped, and Transient lifetimes work in ASP.NET Core dependency injection, what is a captive dependency bug, and how do you safely use a Scoped service like DbContext inside a Singleton?",
    keyPoints: [
      "Singleton: one instance per app lifetime; Scoped: one per HTTP request/scope; Transient: new instance per resolution",
      "Captive dependency: injecting a Scoped (or disposable Transient) service into a Singleton keeps it alive forever, causing thread-safety corruption and disposed-object errors with DbContext",
      "ASP.NET Core validates scopes in Development (ValidateScopes=true)",
      "Fix by injecting IServiceScopeFactory (or IDbContextFactory<T>) and creating an explicit scope per unit of work",
    ],
  },
  {
    id: "Q044",
    language: "C#",
    technology: "ASP.NET Core Middleware",
    category: "C# / .NET / ASP.NET Core",
    subCategory: "ASP.NET Core",
    questionType: "internal_working",
    codeExpectation: "optional",
    question:
      "How does the ASP.NET Core middleware request pipeline work internally, why is ordering around UseRouting, UseAuthentication, and UseAuthorization critical, and when do you use IMiddleware instead of convention middleware?",
    keyPoints: [
      "Nested RequestDelegate chain: code before await next(context) runs on request ingress, code after runs on response egress; omitting next() short-circuits",
      "Ordering: exception handler first, HTTPS/HSTS, routing before CORS/auth/rate-limiting, UseAuthentication before UseAuthorization before endpoint execution",
      "Convention middleware is singleton-instantiated (inject scoped services via InvokeAsync parameters), whereas IMiddleware is resolved per request from DI (supports scoped constructor injection)",
    ],
  },
  {
    id: "Q045",
    language: "C#",
    technology: "ASP.NET Core Kestrel & ThreadPool",
    category: "C# / .NET / ASP.NET Core",
    subCategory: "ASP.NET Core",
    questionType: "production_issue",
    codeExpectation: "optional",
    question:
      "How would you troubleshoot and fix thread pool starvation when an ASP.NET Core API on Kestrel shows low CPU usage and free RAM, yet request latency climbs to 15 seconds under moderate load?",
    keyPoints: [
      "Classic sync-over-async (.Result, .Wait(), GetAwaiter().GetResult()) or blocking I/O exhausts .NET ThreadPool threads; hill-climbing injects new threads slowly (~1-2/sec)",
      "Diagnose with dotnet-counters (threadpool-queue-length, threadpool-thread-count), dotnet-dump / parallel stacks showing blocked Wait/Monitor frames",
      "Fix by making the call chain genuinely async all the way down, never blocking on Tasks, and checking third-party sync SDKs",
    ],
  },
  {
    id: "Q046",
    language: "C#",
    technology: "ASP.NET Core HttpClient",
    category: "C# / .NET / ASP.NET Core",
    subCategory: "ASP.NET Core",
    questionType: "production_issue",
    codeExpectation: "helpful",
    question:
      "Explain why creating a new HttpClient per request causes socket exhaustion in .NET, why a single static HttpClient breaks DNS updates, and how IHttpClientFactory fixes both.",
    keyPoints: [
      "Disposing HttpClient per request leaves TCP sockets in TIME_WAIT, exhausting ephemeral ports under high RPS",
      "A long-lived static HttpClient keeps pooled TCP connections open indefinitely and ignores DNS TTL changes during blue/green or failover switches",
      "IHttpClientFactory pools underlying HttpMessageHandler instances and rotates them periodically (default HandlerLifetime = 2 min) while SocketsHttpHandler's PooledConnectionLifetime enforces periodic reconnects for fresh DNS",
    ],
  },
  {
    id: "Q047",
    language: "C#",
    technology: "Entity Framework Core",
    category: "C# / .NET / ASP.NET Core",
    subCategory: "ASP.NET Core",
    questionType: "scenario_based",
    codeExpectation: "helpful",
    question:
      "What are the highest-impact Entity Framework Core performance optimizations for read-heavy ASP.NET Core APIs, and what trade-offs come with AsSplitQuery and AsNoTracking?",
    keyPoints: [
      "AsNoTracking() skips change-tracker snapshotting and identity resolution (big RAM/CPU win on reads; use AsNoTrackingWithIdentityResolution if graph deduplication matters)",
      "Project directly into DTOs with Select() instead of fetching full entities",
      "AsSplitQuery() prevents Cartesian explosion across multiple collection Include()s, at the trade-off of extra DB round-trips and non-atomic snapshot consistency unless inside a serializable/repeatable-read transaction",
      "Also mention compiled queries, ExecuteUpdateAsync/ExecuteDeleteAsync for bulk ops, and avoiding N+1",
    ],
  },
  {
    id: "Q048",
    language: "C#",
    technology: "ASP.NET Core BackgroundService",
    category: "C# / .NET / ASP.NET Core",
    subCategory: "ASP.NET Core",
    questionType: "scenario_based",
    codeExpectation: "optional",
    question:
      "Explain the production pitfalls of running background loops with BackgroundService in ASP.NET Core, including unhandled exceptions, graceful shutdown, and scoped dependencies.",
    keyPoints: [
      "Since .NET 6, an unhandled exception in BackgroundService stops the entire host by default (BackgroundServiceExceptionBehavior.StopHost) — catch and log/retry inside the loop",
      "Pass stoppingToken into every async call and configure HostOptions.ShutdownTimeout so in-flight work drains cleanly on SIGTERM",
      "BackgroundService is a Singleton: create a fresh IServiceScope per iteration/message to safely resolve DbContext or scoped services",
      "Be aware of horizontal scaling: multiple pods will all run the BackgroundService unless coordinated with a queue or distributed lock",
    ],
  },

  // ═══════════════ JAVASCRIPT / TYPESCRIPT / NODE.JS (8: 2 + 3 + 3) ═══════════════
  {
    id: "Q049",
    language: "JavaScript",
    technology: "JavaScript Engine Internals",
    category: "JavaScript / TypeScript / Node.js",
    subCategory: "JavaScript",
    questionType: "internal_working",
    codeExpectation: "optional",
    question:
      "How do closures and the prototype chain work internally in JavaScript engines like V8, and how can closures accidentally retain large objects in memory?",
    keyPoints: [
      "Objects delegate property lookups up [[Prototype]] chain; V8 optimizes property access via Hidden Classes (Maps) and Inline Caches",
      "Closures capture outer lexical environment variables into a shared heap Context object",
      "In V8, multiple closures inside the same outer function share one Context — so one long-lived closure can keep alive large variables only referenced by a sibling closure",
      "Fix by nulling references, avoiding capturing huge request/buffer objects inside long-lived listeners/timers",
    ],
  },
  {
    id: "Q050",
    language: "JavaScript",
    technology: "JavaScript Event Loop",
    category: "JavaScript / TypeScript / Node.js",
    subCategory: "JavaScript",
    questionType: "internal_working",
    codeExpectation: "helpful",
    question:
      "How do microtasks and macrotasks differ in JavaScript's event loop execution order, and how can recursive Promises starve timers and I/O?",
    keyPoints: [
      "After each macrotask (timer, I/O callback), the engine drains the entire microtask queue (Promise.then/catch/finally, queueMicrotask) before moving to the next macrotask",
      "Microtasks scheduled during microtask execution run in the same drain cycle",
      "Unbounded recursive microtasks starve the event loop, blocking I/O callbacks, timers, and rendering indefinitely",
    ],
  },
  {
    id: "Q051",
    language: "TypeScript",
    technology: "TypeScript Type System",
    category: "JavaScript / TypeScript / Node.js",
    subCategory: "TypeScript",
    questionType: "conceptual",
    codeExpectation: "required",
    question:
      "How do discriminated unions and exhaustive checking with the never type prevent bugs in TypeScript backend domain models? Show a concise example.",
    keyPoints: [
      "A common literal discriminant property (e.g. status or type) enables exact control-flow narrowing in switch/if branches",
      "Assigning the default branch value to never (assertNever) causes a compile-time error whenever a new union variant is added and unhandled",
      "Models illegal states as unrepresentable (e.g. paid order always has transactionId; failed order always has errorReason)",
    ],
  },
  {
    id: "Q052",
    language: "TypeScript",
    technology: "TypeScript Runtime Safety",
    category: "JavaScript / TypeScript / Node.js",
    subCategory: "TypeScript",
    questionType: "simple_technical",
    codeExpectation: "helpful",
    question:
      "What is the practical difference between unknown and any in TypeScript, and why are TypeScript interfaces alone insufficient for validating incoming HTTP API payloads?",
    keyPoints: [
      "any disables type checking completely and spreads unsafety; unknown is the type-safe top type that forces narrowing before use",
      "TypeScript types are completely erased at compile time — zero runtime checks exist on JSON from network, env vars, or external APIs",
      "At system boundaries, parse unknown input with runtime schema validators (Zod, Valibot, Ajv) and infer TypeScript types from the schema",
    ],
  },
  {
    id: "Q053",
    language: "TypeScript",
    technology: "TypeScript Advanced Types",
    category: "JavaScript / TypeScript / Node.js",
    subCategory: "TypeScript",
    questionType: "conceptual",
    codeExpectation: "helpful",
    question:
      "How do conditional types, infer, and mapped types work in TypeScript, and where do you draw the line in production codebases before type-level logic becomes a liability?",
    keyPoints: [
      "Conditional types (T extends U ? X : Y) branch types and distribute over naked union type parameters; infer extracts nested types (like ReturnType/Awaited)",
      "Mapped types transform properties across keys (Partial, Pick, Readonly, key remapping)",
      "Trade-offs: overly clever recursive/deeply nested types slow tsc/IDE autocomplete and produce unreadable error messages; restrict advanced metaprogramming to shared SDK/API contract boundaries",
    ],
  },
  {
    id: "Q054",
    language: "TypeScript",
    technology: "Node.js libuv Runtime",
    category: "JavaScript / TypeScript / Node.js",
    subCategory: "Node.js",
    questionType: "internal_working",
    codeExpectation: "optional",
    question:
      "How do Node.js's libuv event loop phases, process.nextTick versus setImmediate, and the libuv thread pool affect production API latency?",
    keyPoints: [
      "libuv phases: timers -> pending callbacks -> poll (I/O) -> check (setImmediate) -> close callbacks",
      "process.nextTick queue drains before Promise microtasks after every C++->JS callback; recursive nextTick starves I/O whereas setImmediate yields to the check phase",
      "libuv thread pool (UV_THREADPOOL_SIZE default 4) handles fs, crypto (pbkdf2/scrypt), zlib, and dns.lookup — heavy hashing or fs calls can saturate those 4 threads and stall DNS lookups",
    ],
  },
  {
    id: "Q055",
    language: "TypeScript",
    technology: "Node.js Streams",
    category: "JavaScript / TypeScript / Node.js",
    subCategory: "Node.js",
    questionType: "production_issue",
    codeExpectation: "helpful",
    question:
      "How does backpressure work in Node.js streams, why does ignoring write() return values or using raw .pipe() cause memory spikes and leaked file descriptors, and how does stream.pipeline fix it?",
    keyPoints: [
      "When a readable source produces faster than a writable destination consumes, data buffers in memory up to highWaterMark",
      "writable.write() returns false when buffer is full; producer must pause until the 'drain' event fires, or heap grows until OOM",
      "Raw .pipe() does not propagate errors or destroy all streams on failure, leaking sockets/FDs",
      "stream.pipeline (or stream/promises pipeline) automatically handles backpressure, error propagation, and stream cleanup",
    ],
  },
  {
    id: "Q056",
    language: "TypeScript",
    technology: "Node.js Scaling",
    category: "JavaScript / TypeScript / Node.js",
    subCategory: "Node.js",
    questionType: "scenario_based",
    codeExpectation: "optional",
    question:
      "When would you choose worker_threads versus cluster mode versus an external worker service to handle CPU-heavy tasks like image resizing or report generation in a Node.js backend?",
    keyPoints: [
      "cluster runs multiple Node processes sharing a port (good for horizontal multi-core HTTP scaling, though K8s pods often replace it); still blocks an HTTP worker if CPU work runs inline",
      "worker_threads run separate V8 isolates in one process with low-overhead MessageChannel/SharedArrayBuffer (good for bounded in-process CPU tasks using a worker pool like piscina)",
      "External queue + dedicated worker service isolates CPU/memory spikes completely from API latency, supports retries, and scales independently",
    ],
  },

  // ═══════════════════════════════ PHP (4) ═══════════════════════════════
  {
    id: "Q057",
    language: "PHP",
    technology: "PHP-FPM & OPcache",
    category: "PHP",
    subCategory: "PHP",
    questionType: "internal_working",
    codeExpectation: "optional",
    question:
      "How do PHP-FPM's shared-nothing process model and OPcache work internally, and how do you calculate and tune pm.max_children safely for a production server?",
    keyPoints: [
      "Shared-nothing: each HTTP request starts fresh state and tears down memory at request end, preventing cross-request state leaks but requiring re-bootstrap unless cached",
      "OPcache compiles PHP scripts into opcodes in shared memory once (plus preloading/JIT in PHP 8+), eliminating disk read and parse overhead per request",
      "Size pm.max_children = (available RAM for PHP) / (average RSS per FPM worker) with safety margin; compare pm=static (predictable latency) vs dynamic/ondemand",
      "Watch pm.max_requests to recycle workers against extension memory leaks and validate opcache.validate_timestamps=0 in immutable deploys",
    ],
  },
  {
    id: "Q058",
    language: "PHP",
    technology: "PHP Production Debugging",
    category: "PHP",
    subCategory: "PHP",
    questionType: "production_issue",
    codeExpectation: "optional",
    question:
      "How would you troubleshoot intermittent 502 and 504 errors on an Nginx + PHP-FPM API during traffic spikes to distinguish FPM worker exhaustion, slow downstream calls, and PHP session locking?",
    keyPoints: [
      "Distinguish 502 (FPM crashed/restarted/socket backlog full) vs 504 (fastcgi_read_timeout exceeded while worker still running)",
      "Check PHP-FPM status page (active/idle processes, listen queue), FPM slowlog (request_slowlog_timeout) for exact PHP stack traces, and Nginx error logs",
      "Check PHP file/Redis session locking: default session_start() holds an exclusive lock until request ends, serializing concurrent AJAX requests from the same user (call session_write_close() early)",
    ],
  },
  {
    id: "Q059",
    language: "PHP",
    technology: "Modern PHP 8+",
    category: "PHP",
    subCategory: "PHP",
    questionType: "conceptual",
    codeExpectation: "helpful",
    question:
      "How do declare(strict_types=1), union/readonly types, and static analysis tools change reliability in modern PHP 8+ backends compared to legacy loosely-typed PHP?",
    keyPoints: [
      "strict_types=1 enforces exact scalar types at call sites instead of silent type juggling (e.g. '123abc' -> 123 or null coercions)",
      "Readonly properties/classes, enums, union/intersection types, and attributes make domain DTOs immutable and self-documenting",
      "Pairing PHP 8 types with PHPStan/Psalm at high levels in CI catches null-dereference and contract mismatches before runtime",
      "Note gotcha: strict_types applies per-file to calls made FROM that file, not calls made INTO it",
    ],
  },
  {
    id: "Q060",
    language: "PHP",
    technology: "PHP Security",
    category: "PHP",
    subCategory: "PHP",
    questionType: "scenario_based",
    codeExpectation: "helpful",
    question:
      "How do PDO prepared statements actually prevent SQL injection in PHP, what edge case with PDO::ATTR_EMULATE_PREPARES can still bite you, and how do you safely handle dynamic ORDER BY columns?",
    keyPoints: [
      "Native prepared statements send SQL structure and parameter values separately so user input is never parsed as SQL tokens",
      "PDO MySQL defaults to ATTR_EMULATE_PREPARES=true (client-side escaping); disable it for true server-side prepares and proper native typing (with utf8mb4 DSN charset)",
      "Prepared statements cannot parameterize identifiers (table names, column names, ASC/DESC); validate dynamic ORDER BY strictly against an explicit allowlist",
    ],
  },

  // ═══════════════════════════════ GO (4) ═══════════════════════════════
  {
    id: "Q061",
    language: "Go",
    technology: "Go Runtime Scheduler",
    category: "Go",
    subCategory: "Go",
    questionType: "internal_working",
    codeExpectation: "optional",
    question:
      "How does Go's GMP scheduler (G, M, P) multiplex hundreds of thousands of goroutines onto OS threads, and how does it handle blocking network I/O versus blocking syscalls?",
    keyPoints: [
      "G = goroutine (starts ~2KB growable stack), M = OS thread, P = logical processor holding local run queue (count = GOMAXPROCS)",
      "Work stealing: idle P steals half of another P's local run queue or polls global queue/netpoller",
      "Network I/O uses non-blocking epoll/kqueue/IOCP via Go's netpoller — G parks off M without blocking an OS thread",
      "Blocking C/file syscalls detach P from M (handoff to another M) so other goroutines keep running; Go 1.14+ adds asynchronous preemption",
    ],
  },
  {
    id: "Q062",
    language: "Go",
    technology: "Go Concurrency & Context",
    category: "Go",
    subCategory: "Go",
    questionType: "production_issue",
    codeExpectation: "helpful",
    question:
      "What are the most common causes of goroutine leaks in production Go services, and how do context.Context cancellation and select prevent them?",
    keyPoints: [
      "Sending or receiving on an unbuffered/full channel when the other side exits early (e.g. request timeout) leaves goroutines blocked forever",
      "Always pass ctx context.Context, select on <-ctx.Done() alongside channel ops, and defer cancel() on child contexts",
      "Use buffered channels of size 1 for single-result worker returns so the worker can exit even if caller timed out",
      "Detect leaks in prod via pprof /debug/pprof/goroutine and runtime.NumGoroutine metrics",
    ],
  },
  {
    id: "Q063",
    language: "Go",
    technology: "Go Slices & Memory",
    category: "Go",
    subCategory: "Go",
    questionType: "internal_working",
    codeExpectation: "helpful",
    question:
      "Explain how slices are represented internally in Go, and how slicing or appending can cause subtle data corruption and memory leaks in backend services.",
    keyPoints: [
      "Slice header is a 3-word struct: pointer to backing array, len, cap",
      "Sub-slicing shares the same backing array: append() within spare capacity overwrites elements visible to the original slice unless full slice expression s[a:b:b] or copy() is used",
      "Retaining a tiny sub-slice of a large backing array (e.g. 10 bytes from a 10MB file buffer) keeps the entire 10MB array pinned in GC — fix by copy()ing into a newly allocated slice",
    ],
  },
  {
    id: "Q064",
    language: "Go",
    technology: "Go Interfaces & Error Handling",
    category: "Go",
    subCategory: "Go",
    questionType: "simple_technical",
    codeExpectation: "helpful",
    question:
      "Explain why a Go interface holding a nil concrete pointer evaluates as non-nil (`err != nil`), and how to structure error wrapping with %w, errors.Is, and errors.As.",
    keyPoints: [
      "An interface value is a two-word pair (type descriptor, data pointer); it is nil ONLY when both type and data are nil",
      "Returning a typed nil pointer (e.g. var e *MyError = nil) as an error interface produces (type=*MyError, data=nil), so err != nil is true — always return explicit nil for error",
      "Wrap errors with fmt.Errorf('context: %w', err) and inspect chains using errors.Is (sentinel/value match) and errors.As (type match) rather than == or type assertions",
    ],
  },

  // ═══════════════════════════════ C / C++ (3) ═══════════════════════════════
  {
    id: "Q065",
    language: "C++",
    technology: "C++ Memory & Smart Pointers",
    category: "C / C++",
    subCategory: "C / C++",
    questionType: "internal_working",
    codeExpectation: "helpful",
    question:
      "How do std::unique_ptr, std::shared_ptr, and std::weak_ptr work internally in C++, what is the cost of std::shared_ptr's control block, and how does std::make_shared optimize it?",
    keyPoints: [
      "RAII ties resource lifetime to stack scope; unique_ptr has zero runtime overhead (move-only, single pointer size with default deleter)",
      "shared_ptr stores two pointers (object + heap control block with atomic strong and weak ref counts), incurring atomic increment/decrement overhead on copy/destroy",
      "make_shared allocates object and control block in one contiguous allocation (better cache locality, exception safety), though object memory stays until weak_count hits zero too",
      "weak_ptr observes without owning and breaks cyclic references via lock()",
    ],
  },
  {
    id: "Q066",
    language: "C++",
    technology: "C++ Move Semantics",
    category: "C / C++",
    subCategory: "C / C++",
    questionType: "conceptual",
    codeExpectation: "helpful",
    question:
      "How do C++ move semantics, rvalue references, and Return Value Optimization (RVO/NRVO) avoid heap copies, and when does writing std::move on a return statement actually make code slower?",
    keyPoints: [
      "Move constructor/assignment transfers ownership of internal heap pointers (O(1)) leaving source in a valid-but-unspecified state; std::move is just an unconditional cast to rvalue reference",
      "Mark move constructors noexcept so std::vector reallocations move instead of copying for strong exception safety",
      "Writing return std::move(local) defeats mandatory/named copy elision (NRVO), forcing a move instead of constructing directly in the caller's slot",
    ],
  },
  {
    id: "Q067",
    language: "C++",
    technology: "C/C++ Memory Safety & Debugging",
    category: "C / C++",
    subCategory: "C / C++",
    questionType: "production_issue",
    codeExpectation: "optional",
    question:
      "How would you debug intermittent segfaults, use-after-free bugs, buffer overflows, and data races in a production C++ service when the crash disappears under a debugger?",
    keyPoints: [
      "Heisenbugs disappear under debuggers due to timing/memory layout changes from undefined behavior or data races",
      "Run staging/CI builds with AddressSanitizer (ASan) for use-after-free/heap-buffer-overflow, UndefinedBehaviorSanitizer (UBSan), and ThreadSanitizer (TSan) for data races",
      "Capture production core dumps (ulimit/systemd-coredump) with debug symbols separated (DWARF) to inspect crash stacks via gdb/lldb",
      "Harden code by replacing raw owning pointers with smart pointers, std::span/bounds-checked access, and proper atomic/mutex synchronization",
    ],
  },

  // ═══════════════════ SQL AND DATABASE CONCEPTS (10) ═══════════════════
  {
    id: "Q068",
    language: "SQL",
    technology: "PostgreSQL Indexing",
    category: "SQL and Database Concepts",
    subCategory: "SQL and Databases",
    questionType: "internal_working",
    codeExpectation: "optional",
    question:
      "How do B-Tree composite indexes enforce the leftmost-prefix rule, how do covering indexes enable index-only scans in PostgreSQL, and why does wrapping an indexed column in a function break index usage?",
    keyPoints: [
      "Composite B-Tree index (a, b, c) is ordered lexicographically by a, then b, then c — equality on leading columns lets range/sort use trailing columns; skipping leading column prevents standard B-Tree seek",
      "Covering index (INCLUDE columns) lets PostgreSQL satisfy SELECT from index pages alone (Index Only Scan, checked against visibility map) avoiding heap fetches",
      "Applying functions like LOWER(email) or DATE(created_at) hides raw indexed values unless an expression/functional index matches or the predicate is rewritten as a sargable range",
    ],
  },
  {
    id: "Q069",
    language: "SQL",
    technology: "PostgreSQL MVCC",
    category: "SQL and Database Concepts",
    subCategory: "SQL and Databases",
    questionType: "internal_working",
    codeExpectation: "optional",
    question:
      "How does PostgreSQL MVCC work internally with tuple versions, and why can long-running transactions cause severe table bloat and autovacuum trouble?",
    keyPoints: [
      "Readers do not block writers and writers do not block readers; UPDATE creates a new tuple version and marks the old one obsolete (xmin/xmax transaction IDs)",
      "VACUUM / autovacuum reclaims dead tuples for reuse and updates visibility map/free space map",
      "A long-running open transaction (even idle in transaction) holds back the xmin horizon, preventing VACUUM from reclaiming dead tuples across the database -> bloat and slower scans",
      "Unvacuumed tables also risk transaction ID (XID) wraparound requiring emergency aggressive freezing",
    ],
  },
  {
    id: "Q070",
    language: "SQL",
    technology: "Database Transactions & Isolation",
    category: "SQL and Database Concepts",
    subCategory: "SQL and Databases",
    questionType: "internal_working",
    codeExpectation: "optional",
    question:
      "How do Read Committed, Repeatable Read, and Serializable isolation levels behave in PostgreSQL, and what is a write skew anomaly that Snapshot Isolation fails to prevent?",
    keyPoints: [
      "Read Committed takes a fresh snapshot per statement; Repeatable Read in PostgreSQL uses Snapshot Isolation (one snapshot per transaction, rejects concurrent updates to same row with serialization error)",
      "Write skew: two concurrent transactions read overlapping data (e.g. two on-call doctors checking count >= 2), then update disjoint rows, violating a global invariant without conflicting on the same row",
      "Prevent write skew using Serializable (SSI — predicate locks/SIREAD), explicit SELECT ... FOR UPDATE on a parent row, or database constraints/exclusion constraints",
    ],
  },
  {
    id: "Q071",
    language: "SQL",
    technology: "SQL Query Tuning",
    category: "SQL and Database Concepts",
    subCategory: "SQL and Databases",
    questionType: "production_issue",
    codeExpectation: "optional",
    question:
      "When tuning a slow production PostgreSQL query with EXPLAIN (ANALYZE, BUFFERS), what specific plan signals tell you the root cause and how do you fix them?",
    keyPoints: [
      "Compare estimated vs actual rows — huge mismatch signals stale stats (ANALYZE), correlated columns (CREATE STATISTICS), or non-sargable predicates",
      "Check Buffers (shared hit vs read, temp read/written) for disk I/O and hash/sort spilling when work_mem is too small",
      "Spot expensive Seq Scans on large tables, Nested Loops multiplying outer rows by thousands, or heavy Heap Fetches in Index Only Scans",
      "Remember EXPLAIN ANALYZE actually executes the query (wrap DML in BEGIN; ... ROLLBACK;)",
    ],
  },
  {
    id: "Q072",
    language: "SQL",
    technology: "PostgreSQL Window Functions",
    category: "SQL and Database Concepts",
    subCategory: "SQL and Databases",
    questionType: "conceptual",
    codeExpectation: "required",
    question:
      "Write a PostgreSQL query to find the top 2 highest-paid employees in each department, properly handling salary ties, and explain why you chose that ranking function.",
    keyPoints: [
      "Use CTE or subquery with DENSE_RANK() OVER (PARTITION BY department_id ORDER BY salary DESC) and filter WHERE rnk <= 2",
      "Clearly distinguish ROW_NUMBER (arbitrary tie-break), RANK (leaves gaps like 1,1,3), and DENSE_RANK (keeps top 2 distinct salary tiers 1,1,2)",
      "Note composite index on (department_id, salary DESC) can help avoid expensive sorting",
    ],
  },
  {
    id: "Q073",
    language: "SQL",
    technology: "SQL Pagination",
    category: "SQL and Database Concepts",
    subCategory: "SQL and Databases",
    questionType: "scenario_based",
    codeExpectation: "required",
    question:
      "Why does OFFSET pagination degrade severely on deep pages of a 50-million-row orders table, and how do you write keyset (cursor) pagination in PostgreSQL with a deterministic tie-breaker?",
    keyPoints: [
      "OFFSET N still scans and discards N rows on every page (O(N) work) and produces duplicate/skipped rows if new rows are inserted between pages",
      "Keyset pagination uses a tuple comparison on an indexed unique sort key, e.g. WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT 50",
      "Indexed seek runs in O(log N + page_size) regardless of depth; trade-off is no arbitrary jump to page 47",
    ],
  },
  {
    id: "Q074",
    language: "SQL",
    technology: "Database Locking & Deadlocks",
    category: "SQL and Database Concepts",
    subCategory: "SQL and Databases",
    questionType: "production_issue",
    codeExpectation: "optional",
    question:
      "How does a database deadlock occur between two concurrent transactions, how does the database engine detect and resolve it, and how do you eliminate deadlocks in application code?",
    keyPoints: [
      "Circular wait: Tx A locks Row 1 and waits for Row 2 while Tx B locks Row 2 and waits for Row 1 (also happens via foreign keys or gap locks in InnoDB)",
      "Engine builds a wait-for graph (after deadlock_timeout in Postgres) and aborts one victim transaction with a deadlock error code (40P01)",
      "Prevention: acquire locks in a deterministic canonical order (e.g. sort account IDs ascending before SELECT FOR UPDATE), keep transactions short, avoid external I/O inside transactions, and add idempotent retry on serialization/deadlock errors",
    ],
  },
  {
    id: "Q075",
    language: "SQL",
    technology: "Database Connection Pooling",
    category: "SQL and Database Concepts",
    subCategory: "SQL and Databases",
    questionType: "scenario_based",
    codeExpectation: "optional",
    question:
      "Why does increasing a PostgreSQL server's max_connections from 100 to 2000 often make latency worse instead of better, and how does a connection pooler like PgBouncer or HikariCP solve it?",
    keyPoints: [
      "Each PostgreSQL connection spawns a separate OS backend process (~5-10MB RAM), increasing context switching, CPU cache thrashing, lock contention, and snapshot scanning overhead",
      "Poolers keep a small optimal number of active DB connections (proportional to CPU cores + I/O concurrency) and queue/multiplex bursty app requests cleanly",
      "Contrast PgBouncer session vs transaction pooling modes and mention pool wait timeouts for backpressure",
    ],
  },
  {
    id: "Q076",
    language: "SQL",
    technology: "Database Scaling",
    category: "SQL and Database Concepts",
    subCategory: "SQL and Databases",
    questionType: "architecture",
    codeExpectation: "optional",
    question:
      "What is the difference between table partitioning and database sharding, when should you use partitioning first, and what operational limitations come with each?",
    keyPoints: [
      "Partitioning splits one logical table into physical child partitions on the same DB node (e.g. by time range for fast partition pruning and instant DROP retention)",
      "Sharding distributes data horizontally across independent database servers for write/storage scaling beyond a single node",
      "Partitioning limitations: unique/primary keys must include the partition key; cross-partition queries scan many partitions",
      "Sharding trade-offs: cross-shard joins and distributed transactions are hard, resharding is painful, shard key choice creates hotspot risks — exhaust vertical scaling, indexing, read replicas, and partitioning first",
    ],
  },
  {
    id: "Q077",
    language: "SQL",
    technology: "PostgreSQL Upserts & Concurrency",
    category: "SQL and Database Concepts",
    subCategory: "SQL and Databases",
    questionType: "conceptual",
    codeExpectation: "required",
    question:
      "Write a PostgreSQL upsert query for idempotent webhook event processing using INSERT ... ON CONFLICT, and explain why check-then-insert in application code fails under concurrency.",
    keyPoints: [
      "Application-level SELECT then INSERT has a TOCTOU race window where two concurrent webhook deliveries both see no row and both insert (causing duplicate processing or unique violation crash)",
      "Use UNIQUE constraint on event_id with INSERT INTO webhook_events (...) VALUES (...) ON CONFLICT (event_id) DO NOTHING (or DO UPDATE ... WHERE status <> 'processed') RETURNING *",
      "Database enforces atomicity at the unique index level cleanly without manual table locks",
    ],
  },

  // ═══════════════════ OOP AND DESIGN PATTERNS (5) ═══════════════════
  {
    id: "Q078",
    language: "Java",
    technology: "OOP Design",
    category: "OOP and Design Patterns",
    subCategory: "OOP and Design Patterns",
    questionType: "conceptual",
    codeExpectation: "helpful",
    question:
      "Explain why experienced backend engineers prefer composition over inheritance, and what concrete maintenance problems show up when a service class hierarchy goes three or four levels deep.",
    keyPoints: [
      "Deep inheritance causes fragile base class problem, tight coupling to parent internals, combinatorial subclass explosion (e.g. CachingLoggingRetryClient), and Liskov Substitution violations",
      "Composition delegates behavior to small focused interfaces injected at runtime, making features mix-and-matchable and unit-testable in isolation",
      "Inheritance still fits true is-a taxonomies with shared invariant contracts or small template hooks",
    ],
  },
  {
    id: "Q079",
    language: "Java",
    technology: "SOLID Principles",
    category: "OOP and Design Patterns",
    subCategory: "OOP and Design Patterns",
    questionType: "conceptual",
    codeExpectation: "helpful",
    question:
      "How do the Open/Closed Principle and Dependency Inversion Principle work together in a backend payment or notification service, and how do you avoid over-abstracting too early?",
    keyPoints: [
      "DIP: high-level billing/order service depends on a PaymentGateway interface rather than concrete Stripe/Adyen SDKs",
      "OCP: adding a new provider implements the interface without modifying core checkout orchestration",
      "Pragmatic senior judgment: avoid speculative interfaces for code with only one implementation that is unlikely to vary (YAGNI / Rule of Three)",
    ],
  },
  {
    id: "Q080",
    language: "Java",
    technology: "Behavioral & Creational Patterns",
    category: "OOP and Design Patterns",
    subCategory: "OOP and Design Patterns",
    questionType: "scenario_based",
    codeExpectation: "helpful",
    question:
      "What is the practical difference between the Strategy pattern and the State pattern when both look structurally similar, and when would you pair them with a Factory?",
    keyPoints: [
      "Strategy encapsulates interchangeable algorithms selected by the caller/config (e.g. pricing or discount calculation) — strategies do not transition between each other",
      "State encapsulates lifecycle behavior tied to an entity's internal state (e.g. Order: Pending -> Paid -> Shipped -> Refunded) where states govern valid transitions",
      "Factory centralizes instantiation/lookup of the concrete strategy or state from config/request inputs, keeping callers decoupled from concrete classes",
    ],
  },
  {
    id: "Q081",
    language: "C#",
    technology: "Dependency Injection & IoC",
    category: "OOP and Design Patterns",
    subCategory: "OOP and Design Patterns",
    questionType: "simple_technical",
    codeExpectation: "optional",
    question:
      "Why is constructor-based Dependency Injection preferred over the Service Locator anti-pattern in enterprise backend services?",
    keyPoints: [
      "Constructor DI makes a class's dependencies explicit in its signature and fails fast at startup/compile time",
      "Service Locator hides dependencies inside method bodies, couples classes to the DI container, breaks encapsulation, and makes unit tests brittle (runtime failures when a hidden registration is missing)",
      "Large constructor parameter lists also serve as a useful code smell signaling violation of Single Responsibility",
    ],
  },
  {
    id: "Q082",
    language: "C#",
    technology: "Enterprise Data Access Patterns",
    category: "OOP and Design Patterns",
    subCategory: "OOP and Design Patterns",
    questionType: "scenario_based",
    codeExpectation: "optional",
    question:
      "When would you use the Repository and Unit of Work patterns on top of a modern ORM like Entity Framework Core, SQLAlchemy, or Spring Data JPA versus treating them as redundant boilerplate?",
    keyPoints: [
      "Modern ORMs already implement Unit of Work (DbContext/Session) and generic Repository (DbSet/JpaRepository)",
      "Thin generic IRepository<T> wrappers often leak IQueryable or cripple ORM query optimizations (projections, joins, batching) for zero benefit",
      "Focused domain repositories add value when encapsulating complex aggregate invariants, query specifications, multi-store persistence, or strict hexagonal/clean-architecture boundaries",
    ],
  },

  // ═══════════════ REST APIS AND MICROSERVICES (5: 2 + 3) ═══════════════
  {
    id: "Q083",
    language: "Python",
    technology: "REST API Reliability",
    category: "REST APIs and Microservices",
    subCategory: "REST APIs",
    questionType: "scenario_based",
    codeExpectation: "optional",
    question:
      "How do you implement idempotency for a payment creation POST REST API so network retries and concurrent duplicate requests never double-charge an account?",
    keyPoints: [
      "Client sends a unique Idempotency-Key header scoped to the user/endpoint; store key + request payload hash + status + serialized response in a durable store with a UNIQUE constraint",
      "If same key arrives with a different payload hash, reject with 409/422; if an earlier request is still in-progress, return 409 Conflict (or wait briefly) rather than executing twice",
      "If completed, replay the exact stored response; keep DB charge + idempotency record atomic or reconcile with payment gateway idempotency key",
      "Set a sensible key TTL (e.g. 24-72h) and clean up expired keys",
    ],
  },
  {
    id: "Q084",
    language: "Python",
    technology: "REST API Design & Evolution",
    category: "REST APIs and Microservices",
    subCategory: "REST APIs",
    questionType: "conceptual",
    codeExpectation: "optional",
    question:
      "How do you evolve a public REST API without breaking existing clients, and how do HTTP ETags and conditional requests prevent lost updates and save bandwidth?",
    keyPoints: [
      "Prefer additive backward-compatible changes (new optional fields, new endpoints) over frequent major version bumps; when breaking, version cleanly (URI /v2 or header) with deprecation headers and sunset timelines",
      "ETag + If-None-Match enables 304 Not Modified responses saving bandwidth/serialization on reads",
      "ETag + If-Match implements optimistic concurrency control on PUT/PATCH, returning 412 Precondition Failed instead of silently overwriting a concurrent edit",
    ],
  },
  {
    id: "Q085",
    language: "Java",
    technology: "Microservices Data Consistency",
    category: "REST APIs and Microservices",
    subCategory: "Microservices",
    questionType: "architecture",
    codeExpectation: "optional",
    question:
      "Explain why dual-writing to a database and a message broker fails in microservices, and how the Transactional Outbox pattern and the Saga pattern preserve consistency across services.",
    keyPoints: [
      "Dual-write problem: DB commit can succeed while broker publish fails (or vice versa), leaving services permanently out of sync without 2PC",
      "Transactional Outbox writes business state and event row in the SAME local DB transaction; a poller or CDC (Debezium) relays events to Kafka/RabbitMQ with at-least-once delivery (consumers must be idempotent)",
      "Saga breaks a multi-service transaction into local transactions with compensating actions on failure — compare choreography (event-driven, looser coupling, harder visibility) vs orchestration (central coordinator, clearer state/retries)",
    ],
  },
  {
    id: "Q086",
    language: "Java",
    technology: "Microservices Resilience",
    category: "REST APIs and Microservices",
    subCategory: "Microservices",
    questionType: "production_issue",
    codeExpectation: "optional",
    question:
      "How do timeouts, retries with jitter, circuit breakers, and bulkheads work together to stop one slow downstream microservice from causing a cascading outage?",
    keyPoints: [
      "Strict connect + read timeouts prevent threads/connections from hanging indefinitely",
      "Retries ONLY on idempotent/transient errors with exponential backoff + jitter (plus retry budgets) to avoid retry storms amplifying load on an already sick service",
      "Circuit breaker (Closed -> Open -> Half-Open) fails fast once error/slow-call threshold trips, giving downstream room to recover",
      "Bulkheads isolate thread pools / connection pools / semaphores per dependency so one degraded downstream cannot starve unrelated endpoints",
    ],
  },
  {
    id: "Q087",
    language: "Go",
    technology: "Service Communication Protocols",
    category: "REST APIs and Microservices",
    subCategory: "Microservices",
    questionType: "scenario_based",
    codeExpectation: "optional",
    question:
      "Compare gRPC, REST, and GraphQL for internal service-to-service calls versus external public APIs, and explain the operational trade-offs of gRPC.",
    keyPoints: [
      "gRPC: HTTP/2 multiplexing, compact binary Protobuf, strict contracts, bidirectional streaming — strong for internal high-throughput polyglot services",
      "gRPC trade-offs: harder manual debugging/browser support, L4 load balancers pin persistent HTTP/2 connections (need L7/Envoy/client-side LB), proto schema governance",
      "REST: universal tooling, HTTP caching, great for public APIs and simple CRUD; GraphQL: solves over/under-fetching for diverse frontend clients but introduces N+1/query-complexity/caching challenges",
    ],
  },

  // ═══════════════ REDIS, CELERY, RABBITMQ AND KAFKA (5) ═══════════════
  {
    id: "Q088",
    language: "Python",
    technology: "Redis Caching & Operations",
    category: "Redis, Celery, RabbitMQ and Kafka",
    subCategory: "Redis",
    questionType: "production_issue",
    codeExpectation: "optional",
    question:
      "How do cache stampede (thundering herd) and cache penetration happen in Redis, how do you prevent them, and how do RDB and AOF persistence trade off durability against latency?",
    keyPoints: [
      "Stampede: hot key expires and hundreds of concurrent requests miss cache and hammer DB simultaneously — fix with single-flight/mutex lock, staggered jittered TTLs, or stale-while-revalidate/background refresh",
      "Penetration: requests for non-existent IDs bypass cache every time — fix with negative caching (short TTL) or Bloom filter",
      "RDB snapshots fork() (compact, fast restart, potential minutes of data loss, COW memory spike); AOF logs every write (appendfsync everysec loses <=1s, larger files needing rewrite); often combine both or disable persistence for pure caches",
    ],
  },
  {
    id: "Q089",
    language: "Python",
    technology: "Redis Distributed Locking",
    category: "Redis, Celery, RabbitMQ and Kafka",
    subCategory: "Redis",
    questionType: "internal_working",
    codeExpectation: "helpful",
    question:
      "How does a distributed lock in Redis using SET NX PX and a Lua unlock script work, and why can it still lose mutual exclusion during GC pauses or primary failover?",
    keyPoints: [
      "Acquire with SET key unique_token NX PX ttl_ms (atomic set-if-not-exists with expiry); release with a Lua script that checks GET == token before DEL so you never delete another client's lock",
      "Failure modes: client 1 pauses (GC/network) past TTL -> lock expires -> client 2 acquires lock -> client 1 wakes up and writes stale data; also async master->replica failover can lose the lock key",
      "For strict correctness on storage writes, pair locks with monotonic fencing tokens validated by the downstream database/resource",
    ],
  },
  {
    id: "Q090",
    language: "Python",
    technology: "Celery Task Queues",
    category: "Redis, Celery, RabbitMQ and Kafka",
    subCategory: "Celery",
    questionType: "production_issue",
    codeExpectation: "optional",
    question:
      "How do acks_late, worker_prefetch_multiplier, and Redis visibility_timeout interact in Celery, and why can a long-running Celery task execute twice in production?",
    keyPoints: [
      "acks_late=True acknowledges only after task completion (at-least-once instead of losing task on crash), paired with task_reject_on_worker_lost=True",
      "With Redis broker, if a task runs longer than visibility_timeout (default 1 hour), Redis redelivers the unacked message to another worker -> duplicate concurrent execution",
      "Default prefetch (4) can hoard slow tasks behind one worker; set worker_prefetch_multiplier=1 for long/uneven tasks",
      "Always design tasks to be idempotent, set soft/hard time limits, separate queues by priority/latency, and route exhausted failures to a dead-letter store/alert",
    ],
  },
  {
    id: "Q091",
    language: "Python",
    technology: "RabbitMQ Messaging",
    category: "Redis, Celery, RabbitMQ and Kafka",
    subCategory: "RabbitMQ",
    questionType: "internal_working",
    codeExpectation: "optional",
    question:
      "How do RabbitMQ exchanges, queues, prefetch count (basic.qos), manual acks, and dead-letter exchanges work together for reliable message processing?",
    keyPoints: [
      "Producers publish to exchanges (direct, topic, fanout, headers) which route via bindings/routing keys to queues; use publisher confirms + durable queues + persistent messages so messages survive broker restart",
      "basic.qos prefetch limits unacked messages per consumer, preventing one slow consumer from hoarding messages or running out of RAM",
      "Manual ack after processing ensures crash redelivery; poison messages rejected with requeue=false route to a Dead-Letter Exchange (DLX) for inspection/delayed retry instead of infinite crash loops",
    ],
  },
  {
    id: "Q092",
    language: "Java",
    technology: "Apache Kafka",
    category: "Redis, Celery, RabbitMQ and Kafka",
    subCategory: "Kafka",
    questionType: "internal_working",
    codeExpectation: "optional",
    question:
      "How do Apache Kafka partitions, consumer group rebalancing, and manual offset commits guarantee ordering and delivery semantics, and how do you handle poison-pill messages without stalling a partition?",
    keyPoints: [
      "Ordering is guaranteed only within a single partition (choose partition key carefully, e.g. customer_id, watching for hot partitions); max active consumers in a group = partition count",
      "Manual commit after processing gives at-least-once (consumers must be idempotent); auto-commit before processing risks data loss on crash",
      "Long message processing exceeds max.poll.interval.ms triggering rebalance storms — keep processing bounded and use cooperative sticky assignor",
      "Poison pills: bounded retries -> dead-letter topic (DLT) with headers/error metadata so the partition does not block indefinitely",
    ],
  },

  // ═══════ BACKEND ARCHITECTURE, SECURITY AND PERFORMANCE (8: 4 + 4) ═══════
  {
    id: "Q093",
    language: "Python",
    technology: "Rate Limiting Architecture",
    category: "Backend Architecture, Security and Performance",
    subCategory: "Backend Architecture",
    questionType: "architecture",
    codeExpectation: "optional",
    question:
      "How do token bucket, fixed window, and sliding window counter rate-limiting algorithms compare, and how do you enforce consistent rate limits across multiple stateless API instances?",
    keyPoints: [
      "Fixed window is simple/cheap but allows 2x burst at window boundaries; sliding window log is exact but memory-heavy; sliding window counter approximates smoothly with O(1) memory; token bucket naturally allows controlled bursts at a steady refill rate",
      "Across multiple instances, centralize counters in Redis using atomic Lua scripts (avoiding read-modify-write race conditions) keyed by API key/user/tenant/IP",
      "Return 429 Too Many Requests with Retry-After and X-RateLimit-* headers; decide fail-open vs fail-closed if Redis is unavailable",
    ],
  },
  {
    id: "Q094",
    language: "Python",
    technology: "Deployment Architecture",
    category: "Backend Architecture, Security and Performance",
    subCategory: "Backend Architecture",
    questionType: "architecture",
    codeExpectation: "optional",
    question:
      "How do rolling updates, blue/green deployments, and canary releases differ in risk and rollback speed, and what database and API rules must hold for zero-downtime rollouts?",
    keyPoints: [
      "Rolling replaces pods incrementally (low infra cost, mixed old/new versions live simultaneously); Blue/Green runs full parallel stack with instant traffic switch and fast rollback (2x compute cost); Canary shifts small traffic slice (1-5%) watching error/latency SLOs before full rollout",
      "Because old and new code run simultaneously (or during rollback), DB schema changes must use expand-and-contract backward-compatible migrations and APIs/queues must tolerate both payload versions",
      "Combine with readiness probes, graceful SIGTERM draining, and feature flags to decouple deploy from release",
    ],
  },
  {
    id: "Q095",
    language: "Go",
    technology: "Observability & Telemetry",
    category: "Backend Architecture, Security and Performance",
    subCategory: "Backend Architecture",
    questionType: "architecture",
    codeExpectation: "optional",
    question:
      "How do logs, metrics, and distributed traces complement each other in a production backend, and why can putting user_id or order_id in a Prometheus metric label take down your monitoring stack?",
    keyPoints: [
      "Metrics (RED: Rate, Errors, Duration; USE: Utilization, Saturation, Errors) drive fast alerting and dashboards; traces (OpenTelemetry W3C traceparent propagation) pinpoint latency across service hops; structured JSON logs with trace_id give detailed event context",
      "High-cardinality labels (user_id, request_id, full URL with IDs) explode the number of unique Prometheus time series, causing OOM crashes in Prometheus and slow PromQL queries",
      "Keep metric labels bounded (route template, status class, service); put high-cardinality IDs in logs and trace attributes/spans",
    ],
  },
  {
    id: "Q096",
    language: "Python",
    technology: "Webhook Pipeline Architecture",
    category: "Backend Architecture, Security and Performance",
    subCategory: "Backend Architecture",
    questionType: "architecture",
    codeExpectation: "optional",
    question:
      "Explain what makes an outbound webhook delivery subsystem reliable and secure in production when downstream receiver endpoints are slow, flaky, or unreachable.",
    keyPoints: [
      "Decouple from request path via durable queue/outbox; enforce tight HTTP timeouts so slow customer servers do not block delivery workers",
      "Per-endpoint concurrency limits / circuit breaking (noisy-neighbor isolation) + exponential backoff with jitter + dead-lettering and manual replay",
      "Security: HMAC-SHA256 payload signature + timestamp header (replay protection), constant-time verification, and SSRF protection blocking private/metadata IP ranges after DNS resolution",
      "Include unique event ID so receivers can deduplicate at-least-once deliveries",
    ],
  },
  {
    id: "Q097",
    language: "TypeScript",
    technology: "Auth & JWT Security",
    category: "Backend Architecture, Security and Performance",
    subCategory: "Security and Performance",
    questionType: "architecture",
    codeExpectation: "optional",
    question:
      "What are the real security trade-offs between stateless JWTs and opaque server-side sessions in backend APIs, and how do you handle token revocation and refresh token rotation safely?",
    keyPoints: [
      "Stateless JWTs avoid a DB lookup per request across services, but cannot be immediately revoked before expiry and bloat headers if stuffed with claims",
      "Mitigate with short-lived access tokens (5-15 min) + opaque refresh tokens stored hashed in DB/Redis with rotation and reuse detection (revoking token family if a rotated token is replayed)",
      "Critical JWT checks: enforce explicit allowed algorithm (reject alg=none and RS256/HS256 confusion), validate exp/iss/aud, store browser tokens in HttpOnly/Secure/SameSite cookies rather than localStorage",
    ],
  },
  {
    id: "Q098",
    language: "Python",
    technology: "Backend Application Security",
    category: "Backend Architecture, Security and Performance",
    subCategory: "Security and Performance",
    questionType: "scenario_based",
    codeExpectation: "optional",
    question:
      "How do you prevent Broken Object Level Authorization (IDOR/BOLA) and Server-Side Request Forgery (SSRF) in backend APIs, and why does CORS not protect a backend endpoint from unauthorized API calls?",
    keyPoints: [
      "IDOR/BOLA: never trust client-supplied resource IDs alone — enforce tenant/owner authorization on every query (e.g. WHERE id = $1 AND tenant_id = $auth_tenant) at the service/data layer, not just gateway auth",
      "SSRF: validate URL schemes (http/https only), resolve DNS and block private/loopback/link-local/cloud metadata (169.254.169.254) IPs right before connecting (preventing DNS rebinding), and restrict redirects or use an egress proxy",
      "CORS is a browser-enforced same-origin policy control, not server-side authentication — curl, mobile apps, or attacker servers completely ignore CORS headers",
    ],
  },
  {
    id: "Q099",
    language: "Python",
    technology: "Performance Troubleshooting",
    category: "Backend Architecture, Security and Performance",
    subCategory: "Security and Performance",
    questionType: "production_issue",
    codeExpectation: "optional",
    question:
      "How would you investigate and isolate the bottleneck when an API's p99 latency jumps from 120ms to 4 seconds in production while application CPU stays under 25%?",
    keyPoints: [
      "Low CPU + high p99 latency strongly points to waiting/queueing rather than compute: DB lock contention, connection pool saturation, thread/event-loop starvation, downstream timeouts, DNS delays, or GC pauses",
      "Start with distributed traces for the slow p99 requests to split time between ingress queue, app code, DB queries, and external HTTP calls",
      "Inspect connection pool wait time, DB active locks (pg_stat_activity), worker/threadpool saturation metrics, and recent deploys/traffic shape changes",
      "Verify whether p50 is also up or only tail latency (e.g. cold cache, single hot partition/tenant, or retry storm)",
    ],
  },
  {
    id: "Q100",
    language: "Python",
    technology: "Multi-Layer Caching & Performance",
    category: "Backend Architecture, Security and Performance",
    subCategory: "Security and Performance",
    questionType: "architecture",
    codeExpectation: "optional",
    question:
      "How do you design a multi-layer caching strategy across CDN, in-process memory, and Redis, and how do you handle cache invalidation and stale data consistency trade-offs?",
    keyPoints: [
      "Layer responsibilities: CDN for public/edge static or cacheable responses; L1 in-process cache (small bounded LRU with short TTL) for ultra-hot immutable/low-churn config saving Redis network hops; L2 Redis for shared cross-instance data",
      "Cache-aside (lazy load + delete-on-write) is default; write-through/write-behind add complexity and failure modes",
      "Invalidation trade-offs: delete cache after DB commit (avoid update races), use versioned keys or short TTLs as safety net, pub/sub or CDC invalidation for L1 caches across pods",
      "Never cache sensitive per-user data on shared CDN layers without strict Vary/Authorization isolation",
    ],
  },
];

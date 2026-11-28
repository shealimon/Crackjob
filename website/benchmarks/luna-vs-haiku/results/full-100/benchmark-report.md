# Comprehensive Technical Interview Benchmark: Luna vs Haiku (100 Questions)

- **Run Name:** `full-100`
- **Generated:** 2026-11-27T05:04:57.878Z
- **Answer Generation Models:** Luna (`gpt-6-luna`) vs Haiku (`claude-haiku-5-5`) — strictly ONLY these two models generated interview answers.
- **Independent Blind Evaluator:** `gpt-6.2-sol` (evaluation only; received anonymized `Answer A` / `Answer B` in a deterministic 50/50 balanced blind order, combined with deterministic length, syntax, and fabrication checks).
- **Target Seniority:** Senior Backend Engineer (10 years / `senior` band).
- **Prompt Fairness & Production Compatibility:** Both models received byte-for-byte identical Crackjob production system prompts (`selectSolveSystemPrompt` + `COMMON_CORE` + `roundPromptFor` + `responseModeBlock`), identical user prompts (`assembleSolveUserText` including `technical_screening` / `sql_database` mandatory rules, dynamic `THIS-TURN ANSWER LENGTH`, `DIRECT-ANSWER ILLUSTRATIVE EXAMPLE`, language & PostgreSQL settings), and identical output token ceiling (`2400`). Divergent per-model prompt adapters (`MODEL_ADAPTERS.luna` vs `MODEL_ADAPTERS.haiku`) and Haiku's production `modelOutputTokenBudget` cap were neutralized so neither model was advantaged or truncated artificially. Provider-mandatory API flags matched production (`reasoning_effort: "low"` for Luna technical tasks; `thinking: { type: "disabled" }` for Haiku; provider-default temperature for both).
- **Execution Completeness:** **100/100** paired questions completed and evaluated (**100** Luna ok, **100** Haiku ok, **0** incomplete).

## A. Overall Performance

| Metric | Luna (`gpt-6-luna`) | Haiku (`claude-haiku-5-5`) | Delta (Luna - Haiku) |
|---|---:|---:|---:|
| Questions tested (paired complete) | 100 | 100 | 0 |
| **Average overall score (0–100)** | **81.52** | **75.45** | **+6.07** |
| Technical accuracy (20%, 0–10) | 8.78 | 6.71 | +2.08 |
| Answer completeness (15%, 0–10) | 7.93 | 8.08 | -0.15 |
| Practical real-world experience (15%, 0–10) | 7.73 | 7.65 | +0.08 |
| Examples and code quality (10%, 0–10) | 7.14 | 7.42 | -0.27 |
| Internal working & technical depth (10%, 0–10) | 7.63 | 7.82 | -0.20 |
| Production-level understanding (10%, 0–10) | 7.65 | 7.46 | +0.19 |
| Speakability & natural communication (10%, 0–10) | 8.90 | 8.03 | +0.87 |
| Structure and clarity (5%, 0–10) | 9.00 | 8.57 | +0.44 |
| Appropriate answer length (5%, 0–10) | 9.29 | 7.01 | +2.28 |
| Average latency (ms) | 3871 | 3350 | 521 |
| Median / p95 latency (ms) | 3808 / 5779 | 3375 / 4294 | - |
| Average TTFT (ms) | 2051 | 596 | 1456 |
| Total token usage (in + out) | 265,928 | 422,911 | -156,983 |
| Total API cost | Unavailable (pricing not configured) | Unavailable (pricing not configured) | - |
| **Overall wins (Ties: 0)** | **80** | **20** | **+60** |

**Statistical summary (paired Luna − Haiku across 100 questions):** mean difference = **+6.07** points (SD = 8.28), paired *t* = **7.32**, Cohen's *d* = **0.73**.
- Spoken length: Luna avg **152** spoken words (99/100 within target; 0 over; 1 under) vs Haiku avg **242** spoken words (62/100 within target; 38 over; 0 under).
- Material technical errors flagged: Luna **9** questions vs Haiku **56** questions.
- Fabricated personal experience flagged: Luna **0** vs Haiku **2**.

## B. Language-wise and Category-wise Comparison

### By Fine-Grained Technology / Sub-Category (Section 10 Coverage)

*Note: Categories with fewer than 3 questions are marked `Insufficient sample (n<3)` rather than forcing a technology-specific winner.*

| Technology / Category | Qs | Luna Avg | Haiku Avg | Diff (L−H) | Winner | Luna Key Strengths | Haiku Key Strengths |
|---|---:|---:|---:|---:|---|---|---|
| Python | 10 | 82.18 | 75.66 | +6.52 | Luna | Appropriate answer length (9.2), Structure and clarity (9.1) | Structure and clarity (8.6), Answer completeness (8.3) |
| Django | 8 | 77.06 | 73.73 | +3.33 | Luna | Appropriate answer length (9.3), Structure and clarity (8.9) | Structure and clarity (8.5), Speakability & natural communication (7.9) |
| FastAPI | 5 | 82.50 | 77.57 | +4.93 | Luna | Appropriate answer length (9.3), Technical accuracy (9.1) | Structure and clarity (8.6), Speakability & natural communication (8.4) |
| Java | 8 | 81.79 | 76.46 | +5.33 | Luna | Appropriate answer length (9.3), Technical accuracy (9.1) | Structure and clarity (8.5), Answer completeness (8.1) |
| Spring Boot | 5 | 79.75 | 76.84 | +2.91 | Luna | Appropriate answer length (9.5), Speakability & natural communication (9.1) | Structure and clarity (8.6), Answer completeness (8.1) |
| C# / .NET | 6 | 81.17 | 71.28 | +9.89 | Luna | Technical accuracy (9.1), Appropriate answer length (9.1) | Structure and clarity (8.3), Speakability & natural communication (7.8) |
| ASP.NET Core | 6 | 82.48 | 68.88 | +13.60 | Luna | Appropriate answer length (9.4), Structure and clarity (9.1) | Structure and clarity (8.4), Speakability & natural communication (7.8) |
| JavaScript | 2 | 82.10 | 85.75 | -3.65 | Insufficient sample (n<3) | Technical accuracy (9.4), Appropriate answer length (9.4) | Answer completeness (9.4), Internal working & technical depth (8.9) |
| TypeScript | 3 | 90.77 | 90.13 | +0.63 | Tie / Marginal | Technical accuracy (9.7), Appropriate answer length (9.7) | Technical accuracy (9.4), Answer completeness (9.4) |
| Node.js | 3 | 81.83 | 78.97 | +2.87 | Luna | Appropriate answer length (9.2), Structure and clarity (9.1) | Answer completeness (8.5), Structure and clarity (8.5) |
| PHP | 4 | 79.64 | 74.69 | +4.95 | Luna | Appropriate answer length (9.4), Speakability & natural communication (8.9) | Structure and clarity (8.6), Practical real-world experience (8.0) |
| Go | 4 | 79.36 | 72.85 | +6.51 | Luna | Appropriate answer length (9.3), Technical accuracy (9.1) | Structure and clarity (8.0), Internal working & technical depth (7.9) |
| C / C++ | 3 | 87.48 | 75.12 | +12.37 | Luna | Appropriate answer length (9.4), Technical accuracy (9.3) | Appropriate answer length (8.7), Structure and clarity (8.6) |
| SQL and Databases | 10 | 83.45 | 78.33 | +5.12 | Luna | Technical accuracy (9.2), Structure and clarity (9.1) | Structure and clarity (8.8), Examples and code quality (8.5) |
| OOP and Design Patterns | 5 | 85.13 | 73.14 | +11.99 | Luna | Technical accuracy (9.3), Appropriate answer length (9.3) | Structure and clarity (8.6), Answer completeness (8.3) |
| REST APIs | 2 | 78.13 | 63.90 | +14.23 | Insufficient sample (n<3) | Appropriate answer length (9.5), Speakability & natural communication (8.9) | Structure and clarity (8.3), Speakability & natural communication (7.6) |
| Microservices | 3 | 82.77 | 83.80 | -1.03 | Haiku | Appropriate answer length (9.4), Technical accuracy (9.2) | Technical accuracy (8.7), Structure and clarity (8.6) |
| Redis | 2 | 88.55 | 84.70 | +3.85 | Insufficient sample (n<3) | Technical accuracy (9.4), Structure and clarity (9.4) | Structure and clarity (9.2), Appropriate answer length (9.1) |
| Celery | 1 | 78.40 | 65.70 | +12.70 | Insufficient sample (n<3) | Appropriate answer length (9.5), Structure and clarity (8.8) | Structure and clarity (8.0), Internal working & technical depth (7.5) |
| RabbitMQ | 1 | 86.45 | 71.70 | +14.75 | Insufficient sample (n<3) | Appropriate answer length (9.8), Structure and clarity (9.3) | Structure and clarity (8.4), Internal working & technical depth (8.2) |
| Kafka | 1 | 62.00 | 60.75 | +1.25 | Insufficient sample (n<3) | Speakability & natural communication (8.5), Structure and clarity (8.0) | Appropriate answer length (9.0), Speakability & natural communication (8.5) |
| Backend Architecture | 4 | 77.20 | 75.00 | +2.20 | Luna | Appropriate answer length (9.4), Structure and clarity (8.7) | Structure and clarity (8.7), Answer completeness (8.3) |
| Security and Performance | 4 | 77.09 | 71.06 | +6.02 | Luna | Appropriate answer length (8.9), Structure and clarity (8.9) | Structure and clarity (8.6), Speakability & natural communication (8.3) |

### By Top-Level Category (Section 3 Distribution — 100 Questions)

| Top-Level Category | Qs | Luna Avg | Haiku Avg | Diff (L−H) | Luna Wins | Haiku Wins | Ties | Winner | Key Weaknesses (Luna vs Haiku) |
|---|---:|---:|---:|---:|---:|---:|---:|---|---|
| Python | 10 | 82.18 | 75.66 | +6.52 | 9 | 1 | 0 | Luna | L: Production-level understanding (7.5), Practical real-world experience (7.6) \| H: Appropriate answer length (6.6), Technical accuracy (6.7) |
| Django | 8 | 77.06 | 73.73 | +3.33 | 6 | 2 | 0 | Luna | L: Examples and code quality (6.2), Internal working & technical depth (7.1) \| H: Appropriate answer length (6.7), Technical accuracy (6.8) |
| FastAPI | 5 | 82.50 | 77.57 | +4.93 | 5 | 0 | 0 | Luna | L: Examples and code quality (7.2), Internal working & technical depth (7.5) \| H: Examples and code quality (6.8), Technical accuracy (7.4) |
| Java | 8 | 81.79 | 76.46 | +5.33 | 7 | 1 | 0 | Luna | L: Examples and code quality (6.9), Internal working & technical depth (7.5) \| H: Technical accuracy (6.8), Appropriate answer length (7.1) |
| Spring Boot | 5 | 79.75 | 76.84 | +2.91 | 4 | 1 | 0 | Luna | L: Examples and code quality (7.2), Production-level understanding (7.3) \| H: Appropriate answer length (7.1), Technical accuracy (7.3) |
| C# / .NET / ASP.NET Core | 12 | 81.83 | 70.08 | +11.75 | 11 | 1 | 0 | Luna | L: Examples and code quality (7.2), Internal working & technical depth (7.6) \| H: Technical accuracy (5.8), Production-level understanding (6.7) |
| JavaScript / TypeScript / Node.js | 8 | 85.25 | 84.85 | +0.40 | 5 | 3 | 0 | Tie / Marginal | L: Production-level understanding (7.7), Practical real-world experience (7.8) \| H: Appropriate answer length (7.2), Speakability & natural communication (8.3) |
| PHP | 4 | 79.64 | 74.69 | +4.95 | 2 | 2 | 0 | Luna | L: Examples and code quality (6.3), Internal working & technical depth (7.6) \| H: Appropriate answer length (6.0), Technical accuracy (6.8) |
| Go | 4 | 79.36 | 72.85 | +6.51 | 3 | 1 | 0 | Luna | L: Examples and code quality (5.8), Practical real-world experience (7.3) \| H: Appropriate answer length (6.1), Examples and code quality (6.3) |
| C / C++ | 3 | 87.48 | 75.12 | +12.37 | 3 | 0 | 0 | Luna | L: Examples and code quality (7.9), Production-level understanding (8.3) \| H: Technical accuracy (6.0), Production-level understanding (7.2) |
| SQL and Database Concepts | 10 | 83.45 | 78.33 | +5.12 | 7 | 3 | 0 | Luna | L: Production-level understanding (7.7), Internal working & technical depth (7.7) \| H: Technical accuracy (6.6), Production-level understanding (7.5) |
| OOP and Design Patterns | 5 | 85.13 | 73.14 | +11.99 | 5 | 0 | 0 | Luna | L: Examples and code quality (7.6), Production-level understanding (7.8) \| H: Technical accuracy (5.8), Appropriate answer length (6.3) |
| REST APIs and Microservices | 5 | 80.91 | 75.84 | +5.07 | 3 | 2 | 0 | Luna | L: Examples and code quality (6.1), Internal working & technical depth (7.6) \| H: Appropriate answer length (6.6), Examples and code quality (6.9) |
| Redis, Celery, RabbitMQ and Kafka | 5 | 80.79 | 73.51 | +7.28 | 5 | 0 | 0 | Luna | L: Examples and code quality (7.1), Internal working & technical depth (7.6) \| H: Technical accuracy (6.2), Examples and code quality (6.8) |
| Backend Architecture, Security and Performance | 8 | 77.14 | 73.03 | +4.11 | 5 | 3 | 0 | Luna | L: Examples and code quality (6.1), Internal working & technical depth (7.3) \| H: Technical accuracy (6.1), Examples and code quality (6.5) |

### By Question Complexity Type (Section 6 Adaptive Length)

| Question Type | Qs | Luna Avg | Haiku Avg | Diff (L−H) | Luna Avg Words | Haiku Avg Words | Luna Len Score | Haiku Len Score |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `internal_working` | 27 | 80.52 | 74.55 | +5.97 | 157 | 256 | 9.36 | 6.56 |
| `production_issue` | 23 | 82.08 | 74.95 | +7.13 | 154 | 239 | 9.40 | 7.09 |
| `conceptual` | 17 | 82.90 | 76.94 | +5.96 | 132 | 210 | 9.15 | 7.15 |
| `simple_technical` | 5 | 86.62 | 84.33 | +2.29 | 118 | 204 | 9.26 | 7.40 |
| `scenario_based` | 19 | 81.48 | 74.04 | +7.44 | 154 | 238 | 9.21 | 7.19 |
| `architecture` | 9 | 77.72 | 74.71 | +3.01 | 188 | 293 | 9.31 | 7.29 |

## C. Best 10 Luna Answers (Largest Luna Margin Over Haiku)

### 1. Q048 (ASP.NET Core / ASP.NET Core BackgroundService) — Margin: Luna +28.00

**Question:** Explain the production pitfalls of running background loops with BackgroundService in ASP.NET Core, including unhandled exceptions, graceful shutdown, and scoped dependencies.

- **Luna Scores:** Total **87.75/100** — Acc 9.5, Comp 8.5, Prac 8.5, Ex/Code 8.0, Depth 8.5, Prod 8.5, Speak 9.0, Struct 9.0, Len 9.5
- **Haiku Scores:** Total **59.75/100** — Acc 4.0, Comp 6.0, Prac 7.0, Ex/Code 7.5, Depth 5.5, Prod 6.0, Speak 7.0, Struct 7.5, Len 5.0
- **Why Luna Performed Better:** Luna (blind B) is stronger because it accurately explains current host behavior and distinguishes retryable failures from failures that should stop the host. Haiku (blind A) adds useful details about retry delays and scope creation, but its incorrect exception history and shutdown mechanics undermine that practical advice. Luna (blind B) is also easier to deliver aloud and fits the spoken target; neither answer mentions that each replica runs its own worker.
- **Haiku Material Technical Errors:** The historical default was that an unhandled ExecuteAsync exception could leave the worker stopped while the host continued running, often without a log. Logging the exception and initiating host shutdown by default was introduced in .NET 6.; The token passed to StopAsync represents the shutdown deadline, not the initial stop signal for the loop. BackgroundService cancels the separate ExecuteAsync stopping token when StopAsync begins.; ShutdownTimeout does not forcibly kill in-flight operations. It bounds the host's graceful wait; work that ignores cancellation may still be running when that wait ends.

**Luna Answer (Full):**

> A `BackgroundService` runs as a singleton, so the main production pitfalls are exception handling, cancellation, and dependency lifetimes.
> 
> If an exception escapes `ExecuteAsync`, the host logs it and, by default, stops the application; configuring it to ignore the exception can leave the service dead while the app stays up.
> 
> We should catch exceptions at the right boundary, decide whether to retry or let the host fail, and avoid swallowing cancellation.
> 
> During shutdown, the host cancels the stopping token and waits for the service to finish, subject to the shutdown timeout.
> 
> The loop needs to pass that token to delays and I/O, stop accepting new work, and finish or safely abandon in-flight work without assuming shutdown time is unlimited.
> 
> Because the hosted service is a singleton, we should not constructor-inject scoped services such as a database context.
> 
> Instead, we create and dispose an async scope for each unit of work, so scoped dependencies are not reused beyond their intended lifetime.

**Haiku Answer (Full):**

> We run background loops in ASP.NET Core with BackgroundService, and the main production pitfalls I watch for are unhandled exceptions, shutdown behaviour, and scoped dependencies.
> 
> First, unhandled exceptions. In older .NET versions, an exception that escapes ExecuteAsync stops the hosted service permanently and can take the whole host down, so the loop silently stops doing its work. We wrap the loop body in a try-catch, log the failure, and wait a short delay before the next iteration so a persistent fault does not spin the CPU or flood the logs.
> 
> Second, graceful shutdown. The host calls StopAsync and passes a cancellation token that fires when the app is stopping. Our loop must check that token in every iteration and pass it into any Task.Delay or async call, otherwise the host waits until its shutdown timeout expires and then kills the work mid-operation. We also set HostOptions.ShutdownTimeout deliberately, so in-flight batches have time to finish.
> 
> Third, scoped dependencies. BackgroundService is a singleton, so injecting a DbContext or any scoped service directly into it causes captured-lifetime bugs and stale state. We inject IServiceScopeFactory, create a new scope for each unit of work, and resolve the scoped services inside that scope, then dispose it.
> 
> So the three things I would check in a review are: the loop body catches and logs its own exceptions, every await honours the stop token, and scoped services are only resolved inside a fresh scope.

### 2. Q012 (Django / Django Transactions) — Margin: Luna +25.35

**Question:** How do you prevent race conditions and double-spending in a Django wallet or inventory update endpoint using transaction.atomic and select_for_update?

- **Luna Scores:** Total **77.60/100** — Acc 8.8, Comp 7.0, Prac 7.5, Ex/Code 6.0, Depth 7.2, Prod 7.0, Speak 8.8, Struct 9.0, Len 9.5
- **Haiku Scores:** Total **52.25/100** — Acc 3.5, Comp 6.0, Prac 5.5, Ex/Code 2.0, Depth 6.5, Prod 5.5, Speak 7.5, Struct 8.0, Len 5.0
- **Why Luna Performed Better:** Luna (blind B) is the stronger interview answer: its guarded debit is technically sound, while Haiku (blind A)'s example can double-debit on retries or record a debit that never happened. Haiku (blind A) offers more depth on database constraints and uniqueness, but Luna (blind B) communicates the practical distinction between concurrency control and retry deduplication more clearly. Luna (blind B) also fits the spoken target, though neither answer demonstrates a complete Django implementation with ledger writes and database-backed idempotency.
- **Haiku Material Technical Errors:** On a duplicate idempotency key, the balance update can succeed before the ledger insert hits ON CONFLICT DO NOTHING, committing a second debit without a second ledger entry.; If the conditional update affects zero rows because funds are insufficient, the unconditional insert can still record a debit that never occurred.

**Luna Answer (Full):**

> In PostgreSQL, I would wrap the wallet or inventory update in Django’s `transaction.atomic()` and lock the relevant row with `select_for_update()` before checking its balance or quantity.  
> The lock makes concurrent requests wait, so each request checks the latest committed value instead of spending or decrementing from a stale read.  
> Inside that same transaction, I would validate the requested amount, perform the update, and record the corresponding ledger or inventory movement; if validation fails, the transaction rolls back and releases the lock.  
> For transfers involving two wallets, I would lock both rows in a consistent order to reduce deadlock risk.  
> I would also use an idempotency key where clients may retry requests, because row locking prevents concurrent overspending but does not by itself prevent a repeated request from being applied twice.
> 
> ```postgresql
> BEGIN;
> 
> SELECT balance
> FROM wallet
> WHERE id = 42
> FOR UPDATE;
> 
> UPDATE wallet
> SET balance = balance - 25
> WHERE id = 42
>   AND balance >= 25
> RETURNING balance;
> 
> COMMIT;
> ```

**Haiku Answer (Full):**

> We prevent race conditions and double-spending in a Django wallet by making the balance check and the update one atomic unit, and by locking the row so no other request can read and change it at the same time. PostgreSQL is the database we use for this, and it gives us row-level locks through SELECT ... FOR UPDATE.
> 
> We wrap the whole operation in transaction.atomic, so either the debit, the ledger entry, and the status change all commit together, or none of them do. Inside that block we fetch the wallet with select_for_update. That takes a row lock, so a second request trying to debit the same wallet waits until the first transaction commits or rolls back. Only then does it read the balance, which is now current.
> 
> Once we hold the lock, we check that the balance covers the amount, subtract it, and write a ledger row in the same transaction. We also add a database constraint, like a CHECK that balance is not negative, as a last line of defense.
> 
> For double-spending across retries, we add an idempotency key on the request. A unique constraint on that key means a repeated request cannot post the same debit twice, even if the client retries after a timeout.
> 
> One thing we watch is lock ordering. When a transfer touches two wallets, we always lock them in a consistent order, usually by primary key, to avoid deadlocks.
> 
> ```postgresql
> -- Debit a wallet safely: lock the row, check the balance, then write the change.
> BEGIN;
> 
> SELECT id, balance
> FROM wallets
> WHERE id = 42
> FOR UPDATE;
> 
> UPDATE wallets
> SET balance = balance - 500
> WHERE id = 42
>   AND balance >= 500;
> 
> INSERT INTO wallet_ledger (wallet_id, amount, idempotency_key)
> VALUES (42, -500, 'req-7f3a9c')
> ON CONFLICT (idempotency_key) DO NOTHING;
> 
> COMMIT;
> ```

### 3. Q093 (Backend Architecture / Rate Limiting Architecture) — Margin: Luna +25.25

**Question:** How do token bucket, fixed window, and sliding window counter rate-limiting algorithms compare, and how do you enforce consistent rate limits across multiple stateless API instances?

- **Luna Scores:** Total **83.25/100** — Acc 9.0, Comp 8.0, Prac 8.0, Ex/Code 8.5, Depth 8.0, Prod 7.0, Speak 8.5, Struct 9.0, Len 9.5
- **Haiku Scores:** Total **58.00/100** — Acc 4.0, Comp 7.5, Prac 6.5, Ex/Code 3.0, Depth 7.0, Prod 6.0, Speak 7.0, Struct 8.0, Len 4.0
- **Why Luna Performed Better:** Luna (blind B) is stronger because its Redis script makes the admission decision and update atomic, while Haiku (blind A)'s example can over-admit under concurrency. Haiku (blind A) goes deeper on boundary bursts and the latency-versus-precision trade-off; Luna (blind B) demonstrates stronger implementation judgment through policy keying, server time, and idle-state expiration. Luna (blind B) is also easier to deliver within the interview time, while neither answer specifies an outage policy or the HTTP throttling response.
- **Haiku Material Technical Errors:** Putting INCR and EXPIRE in one network round trip does not by itself make the operations atomic or make a separate admission check atomic.; The Python example reads and checks both counters before executing the pipeline. Concurrent callers can pass the check against the same counts and all admit requests, even if the pipeline executes as a transaction.

**Luna Answer (Full):**

> The main differences are how each algorithm handles bursts and how much state it needs, while consistent enforcement across instances requires shared, atomic state.
> 
> A token bucket adds tokens at a steady rate up to a capacity, allowing short bursts while limiting the long-term request rate.
> 
> A fixed window counts requests in a time interval and resets at the boundary, so it is simple and cheap but can allow a burst on either side of that boundary.
> 
> A sliding window counter combines the current window’s count with a weighted portion of the previous window, smoothing boundary bursts with less state than tracking every request.
> 
> I would use token buckets when controlled bursts are acceptable, fixed windows when simplicity matters, and sliding counters when smoother limits are needed without per-request history.
> 
> Across stateless API instances, we would keep counters or bucket state in a shared store such as Redis and update it atomically, typically with a script, using a key for the client and policy.
> 
> That prevents concurrent instances from independently granting requests, and shared server time avoids inconsistent decisions from different application clocks.
> 
> This example uses Redis server time and atomically updates a shared token bucket.
> 
> ```python
> import redis
> 
> client = redis.Redis.from_url("redis://localhost:6379/0", decode_responses=True)
> 
> script = """
> local now = redis.call('TIME')
> local time = now[1] + now[2] / 1000000
> local state = redis.call('HMGET', KEYS[1], 'tokens', 'time')
> local capacity = tonumber(ARGV[1])
> local rate = tonumber(ARGV[2])
> local tokens = tonumber(state[1]) or capacity
> local previous = tonumber(state[2]) or time
> 
> tokens = math.min(capacity, tokens + math.max(0, time - previous) * rate)
> local allowed = 0
> if tokens >= 1 then
>   tokens = tokens - 1
>   allowed = 1
> end
> 
> redis.call('HSET', KEYS[1], 'tokens', tokens, 'time', time)
> redis.call('EXPIRE', KEYS[1], math.ceil(capacity / rate) + 1)
> return allowed
> """
> 
> allowed = bool(client.eval(script, 1, "rate-limit:client-123", 10, 2))
> print("allowed" if allowed else "limited")
> ```

**Haiku Answer (Full):**

> Token bucket, fixed window, and sliding window counter are three ways to count requests against a limit, and they differ mainly in how they handle bursts and how accurate they are at window edges.
> 
> Token bucket keeps a bucket that holds up to a maximum number of tokens and refills at a steady rate. Each request takes one token, and if the bucket is empty the request is rejected. This lets short bursts through up to the bucket size while keeping the long-run average at the refill rate.
> 
> Fixed window splits time into fixed intervals, such as one minute, and keeps a counter per interval that resets when the next one starts. It is the cheapest to implement and needs only one counter per key. Its weakness is the boundary problem: a client can send the full limit at the end of one window and the full limit at the start of the next, so twice the allowed rate passes in a short span.
> 
> Sliding window counter fixes that boundary problem by weighting the previous window's count by how much of it still overlaps the current moment, then adding the current window's count. It needs two counters per key and gives a smooth, close approximation of a true sliding window without storing every timestamp.
> 
> So we would use fixed window when simplicity matters more than precision, token bucket when we want to allow controlled bursts, and sliding window counter when we need an even, accurate limit without much memory cost.
> 
> For multiple stateless API instances, the rule is that the counter cannot live inside any one instance. We keep the state in a shared store such as Redis, and every instance performs the check against that same store. For the increment and check to be atomic, we run the logic as a Lua script or use INCR with EXPIRE inside a single round trip, so two instances cannot both read the same count and both let the request through.
> 
> When the limit must hold very tightly, we route the check through the shared store on every request and accept the extra latency. When a small overshoot is acceptable, we let each instance keep a local allowance and sync it periodically, which trades accuracy for speed. Either way, the store is the single source of truth, and we make sure the store itself is highly available so a failure there does not silently disable limiting.
> 
> ```python
> import time
> import redis
> 
> r = redis.Redis()
> 
> # Sliding window counter: weight the previous window by its remaining overlap.
> def allow(key, limit, window=60):
>     now = time.time()
>     current = int(now // window)
>     prev_count = int(r.get(f"{key}:{current - 1}") or 0)
>     curr_count = int(r.get(f"{key}:{current}") or 0)
>     elapsed = (now % window) / window
>     estimated = prev_count * (1 - elapsed) + curr_count
>     if estimated >= limit:
>         return False
>     pipe = r.pipeline()
>     pipe.incr(f"{key}:{current}")
>     pipe.expire(f"{key}:{current}", window * 2)
>     pipe.execute()
>     return True
> ```

### 4. Q058 (PHP / PHP Production Debugging) — Margin: Luna +24.50

**Question:** How would you troubleshoot intermittent 502 and 504 errors on an Nginx + PHP-FPM API during traffic spikes to distinguish FPM worker exhaustion, slow downstream calls, and PHP session locking?

- **Luna Scores:** Total **83.50/100** — Acc 8.5, Comp 8.0, Prac 8.5, Ex/Code 7.5, Depth 7.5, Prod 8.5, Speak 9.0, Struct 9.0, Len 9.5
- **Haiku Scores:** Total **59.00/100** — Acc 4.0, Comp 7.0, Prac 6.5, Ex/Code 4.5, Depth 6.5, Prod 5.5, Speak 7.5, Struct 8.0, Len 5.5
- **Why Luna Performed Better:** Luna (blind B) is more technically reliable and operationally grounded: it correlates Nginx error logs with queue depth and checks capacity headroom before tuning. Haiku (blind A) offers useful detail on FPM counters and same-session contention, but its CPU interpretation and Redis recommendation could send the investigation in the wrong direction. Luna (blind B) is easier to deliver within the time target, and its focused session example helps even though it does not demonstrate outbound timeout configuration.
- **Haiku Material Technical Errors:** Low idle CPU means the CPU is busy; it does not establish that PHP workers are waiting on downstream I/O.; Moving sessions to Redis does not inherently resolve session serialization. Redis-backed session locking depends on the handler and configuration; disabling locking can expose concurrent session writes to races.

**Luna Answer (Full):**

> I would correlate Nginx access and error logs with PHP-FPM status and application timings over the same spike window, starting with whether requests are failing to connect to FPM or timing out while waiting for it.
> 
> If FPM workers are exhausted, the listen queue grows and active workers reach `pm.max_children`; Nginx often logs an upstream connection or read failure, producing a 502 or 504 depending on where the request stalls. I would check the FPM status page, queue depth, slow log, and process limits, then tune capacity only after checking memory per worker and host headroom.
> 
> If workers are occupied by slow downstream calls, the FPM slow log and per-dependency latency should show where time is spent. I would set bounded connection and response timeouts, and address the slow dependency rather than simply adding workers.
> 
> For session locking, I would check whether concurrent requests from the same session serialize around PHP’s session lock. A request that only needs session data should copy it and close the session before doing slow work. The key edge case is that raising FPM capacity can mask queueing briefly while worsening memory pressure or downstream load.
> 
> ```php
> <?php
> session_start();
> $userId = $_SESSION['user_id'] ?? null;
> session_write_close();
> 
> $response = file_get_contents('https://api.example.test/data');
> ```

**Haiku Answer (Full):**

> I would start with the access logs and the FPM status page, because the 502 and 504 patterns point to different failures. A 502 usually means Nginx got a bad or closed connection from PHP-FPM, often because workers crashed or were killed. A 504 means Nginx waited longer than fastcgi_read_timeout for FPM to reply.
> 
> First I would check whether FPM is running out of workers. I would turn on the pm.status_path endpoint and watch active, idle, and max children reached during a spike. If max children reached keeps climbing and idle drops to zero right when the errors start, we have worker exhaustion. The fix there is tuning pm.max_children against the memory each worker uses, or moving to pm = ondemand or dynamic with sensible limits, and checking the FPM slow log to see which requests hold workers longest.
> 
> Second I would test for slow downstream calls. The FPM slow log and the per-request timing in our APM show whether the time goes into a database query, an HTTP call, or a cache. If the workers are busy but idle CPU is low, the process is waiting on I/O, and that points to a downstream service. The fix is a timeout on each outbound call that is shorter than the Nginx timeout, a circuit breaker, and caching where the data allows it.
> 
> Third I would look for session locking. PHP's default file session handler takes an exclusive lock per session, so concurrent requests from the same user queue behind each other and sit in the FPM pool while holding a worker. If the stuck requests share a session ID and the wait happens before any downstream call, that is the signature. The fix is to call session_write_close() as soon as the code stops writing to the session, or to move sessions to Redis, which handles this better.
> 
> The edge case I would check last is whether the 504s are only on one endpoint. That usually means one slow route, not a pool-wide problem, so I would profile that route on its own.

### 5. Q046 (ASP.NET Core / ASP.NET Core HttpClient) — Margin: Luna +20.50

**Question:** Explain why creating a new HttpClient per request causes socket exhaustion in .NET, why a single static HttpClient breaks DNS updates, and how IHttpClientFactory fixes both.

- **Luna Scores:** Total **83.00/100** — Acc 9.0, Comp 7.5, Prac 7.5, Ex/Code 8.5, Depth 8.0, Prod 7.5, Speak 9.0, Struct 9.5, Len 9.5
- **Haiku Scores:** Total **62.50/100** — Acc 4.0, Comp 7.0, Prac 6.0, Ex/Code 7.5, Depth 6.0, Prod 5.5, Speak 8.0, Struct 8.5, Len 7.5
- **Why Luna Performed Better:** Luna (blind A) is more technically reliable: it describes stale DNS as a consequence of connection reuse without promising a refresh deadline. Haiku (blind B) adds the useful two-minute default and a practical named-client example, but its timing guarantee is especially misleading if the service retains the client it created. Luna (blind A) is tighter and easier to deliver aloud; both could add a brief diagnostic check and explain when to use PooledConnectionLifetime.
- **Haiku Material Technical Errors:** A static HttpClient does not necessarily keep connections indefinitely or wait for them to break before resolving DNS again. New connections can resolve DNS after idle eviction or when a configured PooledConnectionLifetime expires.; The default two-minute HandlerLifetime does not guarantee that DNS changes are picked up within two minutes. Existing clients can keep using the old handler; expiration allows a subsequent CreateClient call to get a new handler.

**Luna Answer (Full):**

> Creating an `HttpClient` per request can exhaust sockets because each client typically owns a handler and connection pool, and disposing it does not immediately release the underlying TCP connections; they can remain in `TIME_WAIT` while the operating system closes them.
> 
> A single static `HttpClient` avoids that churn, but it can keep reusing connections created with an old DNS resolution, so it may continue reaching an outdated address after DNS changes.
> 
> `IHttpClientFactory` separates the short-lived client objects from pooled handlers. We can create clients as needed while the factory reuses handlers and rotates them after a configured lifetime, allowing new connections to resolve updated DNS without creating a fresh connection pool for every request.
> 
> ```csharp
> using Microsoft.Extensions.DependencyInjection;
> using Microsoft.Extensions.Hosting;
> 
> var builder = Host.CreateApplicationBuilder(args);
> builder.Services.AddHttpClient<WeatherService>(client =>
>     client.BaseAddress = new Uri("https://api.example.com/"));
> 
> using var host = builder.Build();
> var service = host.Services.GetRequiredService<WeatherService>();
> Console.WriteLine(await service.GetAsync());
> 
> public sealed class WeatherService(HttpClient client)
> {
>     public async Task<string> GetAsync() =>
>         await client.GetStringAsync("/");
> }
> ```

**Haiku Answer (Full):**

> Creating a new HttpClient for every request causes socket exhaustion because each HttpClient owns its own connection pool, and when it is disposed the underlying TCP socket does not close right away.
> 
> It stays in the TIME_WAIT state for a while, so a burst of requests can use up the available ephemeral ports before the sockets are released.
> 
> A single static HttpClient avoids that, but it has the opposite problem: the connection pool keeps its connections open indefinitely, so it never picks up a DNS change for the host it is talking to.
> 
> If the service's IP moves, the static client keeps sending traffic to the old address until the connection breaks.
> 
> IHttpClientFactory solves both by managing a pool of handlers rather than clients. We get a new HttpClient each time we ask for one, but the underlying handler is reused, so we avoid socket churn.
> 
> The factory also rotates those handlers on a timer, by default every two minutes, so DNS changes are picked up within that window.
> 
> We register the client once and inject it, which keeps the setup clean:
> 
> ```csharp
> // Program.cs
> builder.Services.AddHttpClient("orders", client =>
> {
>     client.BaseAddress = new Uri("https://orders.internal.example.com/");
> });
> 
> // Consumer
> public class OrderService
> {
>     private readonly HttpClient _client;
> 
>     public OrderService(IHttpClientFactory factory)
>     {
>         _client = factory.CreateClient("orders");
>     }
> 
>     public Task<string> GetOrderAsync(int id) =>
>         _client.GetStringAsync($"api/orders/{id}");
> }
> ```

### 6. Q066 (C / C++ / C++ Move Semantics) — Margin: Luna +20.05

**Question:** How do C++ move semantics, rvalue references, and Return Value Optimization (RVO/NRVO) avoid heap copies, and when does writing std::move on a return statement actually make code slower?

- **Luna Scores:** Total **85.65/100** — Acc 9.2, Comp 8.8, Prac 8.1, Ex/Code 8.0, Depth 8.6, Prod 7.2, Speak 8.8, Struct 9.3, Len 9.3
- **Haiku Scores:** Total **65.60/100** — Acc 4.0, Comp 7.0, Prac 6.8, Ex/Code 7.0, Depth 6.5, Prod 6.2, Speak 8.3, Struct 8.8, Len 9.0
- **Why Luna Performed Better:** Luna (blind B) is technically stronger: it distinguishes guaranteed C++17 prvalue construction from optional NRVO and correctly explains implicit move when NRVO is not applied. Haiku (blind A) offers a useful side-by-side vector example, but its claims about parameters, members, and moved-from state make its guidance less reliable in practice. Both are easy to say aloud and appropriately sized; neither covers how noexcept can affect vector relocation.
- **Haiku Material Technical Errors:** Returning an eligible by-value parameter with std::move does not disable the implicit move; it explicitly requests rvalue treatment, and parameters are not eligible for NRVO. An ordinary member returned by name is not implicitly moved in the first place.; Moving a resource-owning object does not generally guarantee that the source becomes empty or that no bytes are copied. For example, moving a small-string-optimized std::string can copy inline characters rather than hand over a heap buffer.

**Luna Answer (Full):**

> Move semantics avoid copying an object’s resources by allowing its move constructor or move assignment operator to transfer them from an object that is no longer needed.
> 
> An rvalue reference, written `T&&`, lets an overload distinguish such temporary or expiring objects from values that must remain usable; the move operation can, for example, take ownership of a heap buffer instead of allocating and copying it.
> 
> `std::move` itself does not move anything: it casts an expression so an appropriate move operation can be selected, and the moved-from object remains valid but its value is generally unspecified.
> 
> RVO can avoid even that move. With C++17, returning a same-type prvalue constructs the result directly in the caller’s destination, with no intermediate object.
> 
> NRVO can similarly construct a named local directly in the return destination, although NRVO for a named local is not guaranteed in every case.
> 
> Writing `return std::move(local);` can make code slower because the return expression is no longer the plain local eligible for NRVO, so the compiler may need to perform a move instead of constructing the result directly.
> 
> For a normal local return, I would write `return local;`; the compiler can apply NRVO, and when it does not, the language can still implicitly move the eligible local.

**Haiku Answer (Full):**

> We move-construct the new object instead of copying it, so the heavy internals like a std::vector's heap buffer or a std::string's character array are simply handed over.
> 
> An rvalue reference, written as T&&, binds only to temporaries or to objects we explicitly cast with std::move. Inside a move constructor, we take the source's pointer and set the source's pointer to null, so the source is left in a valid but empty state and nothing gets allocated or copied.
> 
> Return Value Optimization is different. The compiler constructs the returned object directly in the caller's memory, so there is no copy and no move at all. With NRVO, that applies to a named local, and it is not guaranteed by the standard, but every mainstream compiler does it when it can.
> 
> Now the trap. If we write return std::move(local) on a local that NRVO would have handled, we block the elision and force a move constructor call, which is usually cheap but is not free. Worse, if the local is a function parameter or a member, we can disable the implicit move that already happens on return. So for a plain return of a local, we just write return local and let the compiler decide.
> 
> Code:
> 
> ```cpp
> #include <vector>
> 
> std::vector<int> build() {
>     std::vector<int> result(1000000, 1);
>     return result;            // NRVO: no copy, no move
> }
> 
> std::vector<int> build_slow() {
>     std::vector<int> result(1000000, 1);
>     return std::move(result); // blocks NRVO, forces a move
> }
> ```

### 7. Q063 (Go / Go Slices & Memory) — Margin: Luna +19.45

**Question:** Explain how slices are represented internally in Go, and how slicing or appending can cause subtle data corruption and memory leaks in backend services.

- **Luna Scores:** Total **88.70/100** — Acc 9.3, Comp 9.0, Prac 8.2, Ex/Code 9.0, Depth 8.5, Prod 8.3, Speak 9.0, Struct 9.2, Len 9.8
- **Haiku Scores:** Total **69.25/100** — Acc 6.0, Comp 7.5, Prac 7.5, Ex/Code 6.0, Depth 8.0, Prod 7.5, Speak 7.0, Struct 7.5, Len 5.0
- **Why Luna Performed Better:** Luna (blind B) is more technically reliable: it separates copying for independent ownership from capacity limiting for append safety, and its example visibly demonstrates the overwrite. Haiku (blind A) adds useful depth about capacity-dependent bugs and a concrete cache-retention scenario, but incorrectly presents capacity limiting as a retention remedy. Luna (blind B) is easier to deliver aloud and fits the spoken target; Haiku (blind A) substantially exceeds it.
- **Haiku Material Technical Errors:** A full slice expression limits capacity and prevents a subsequent nonempty append from overwriting the parent's elements, but the capped subslice still references the original allocation and does not fix memory retention.

**Luna Answer (Full):**

> A Go slice is a small descriptor containing a pointer to an underlying array, a length, and a capacity; copying the slice copies that descriptor, not the array.
> 
> When we slice it, the new slice usually shares the same array, so writing through either slice can change data visible through the other.
> 
> Appending reuses that array when capacity allows, which can overwrite elements beyond the slice’s current length; if capacity is exhausted, Go allocates a new array and copies the elements, so the slices then diverge.
> 
> That shared storage can cause subtle corruption when code assumes a subslice is independent, especially when appending into it.
> 
> A small subslice can also keep a much larger backing array reachable, preventing the garbage collector from reclaiming it.
> 
> We avoid these issues by copying data when independent ownership is needed, and can cap a subslice with a full slice expression to prevent append from reusing excess capacity.
> 
> ```go
> package main
> 
> import "fmt"
> 
> func main() {
> 	data := []int{1, 2, 3, 4}
> 	part := data[:2]
> 	part = append(part, 9)
> 	fmt.Println(data) // [1 2 9 4]
> 
> 	independent := append([]int(nil), data[:2]...)
> 	fmt.Println(independent) // [1 2]
> }
> ```

**Haiku Answer (Full):**

> A Go slice is a small header with three fields: a pointer to the first element of an underlying array, a length, and a capacity. Copying a slice copies only that header, so two slices can point at the same backing array. That sharing is the root of most slice bugs.
> 
> When we reslice, s[i:j] creates a new header that points into the same array, so writes through one slice are visible through the other. If we append and the length is under capacity, Go writes into the existing array in place. Another slice that shares that array may see its elements change, which is silent data corruption in a service that keeps views of the same buffer.
> 
> When append exceeds capacity, Go allocates a new, larger array and copies the data. Then the two slices no longer share memory, so later writes diverge. Code that depends on whether a write reached the other slice will behave differently depending on the capacity at that moment, which makes the bug hard to reproduce.
> 
> The memory leak comes from the same sharing. If we keep a small subslice of a huge buffer, such as the first 10 bytes of a 10 MB read, the whole 10 MB array stays alive because the subslice points into it. In a long-running backend, caching or storing those small views can slowly retain large amounts of memory. The fix we use is to copy the bytes we need into a new slice, or to set the capacity with a full slice expression so later appends cannot reach into the parent array.
> 
> ```go
> package main
> 
> import "fmt"
> 
> func main() {
> 	base := make([]int, 3, 10)
> 	a := base[:2]
> 	b := base[:2]
> 
> 	a = append(a, 99) // writes into base's array because capacity allows it
> 	fmt.Println(b)    // b sees the change: [0 0]? no, b[:2] is still [0 0]; base[2] now 99
> 
> 	safe := make([]int, 2)
> 	copy(safe, base[:2]) // independent copy, so no shared backing array
> 	fmt.Println(safe)
> }
> ```

### 8. Q081 (OOP and Design Patterns / Dependency Injection & IoC) — Margin: Luna +18.60

**Question:** Why is constructor-based Dependency Injection preferred over the Service Locator anti-pattern in enterprise backend services?

- **Luna Scores:** Total **85.50/100** — Acc 9.5, Comp 8.4, Prac 8.0, Ex/Code 8.0, Depth 7.8, Prod 7.7, Speak 9.3, Struct 9.2, Len 9.0
- **Haiku Scores:** Total **66.90/100** — Acc 4.0, Comp 8.2, Prac 7.3, Ex/Code 8.3, Depth 6.4, Prod 6.0, Speak 7.8, Struct 8.5, Len 5.8
- **Why Luna Performed Better:** Luna (blind A) is more technically reliable and better suited to a short spoken interview response. Haiku (blind B) adds useful production context about the composition root and lifetimes, but its extra depth is undermined by incorrect claims about startup validation and one-time graph construction. Both payment examples demonstrate explicit dependencies, but Luna (blind A) stays within the spoken target while Haiku (blind B) substantially exceeds it.
- **Haiku Material Technical Errors:** Claims constructor injection guarantees that missing registrations fail at startup. With the built-in .NET container, this depends on validation settings and coverage or on eager resolution; otherwise failures can occur on first resolution.; Claims the object graph is built once at the composition root. Centralized registration does not imply one-time construction: ASP.NET Core generally resolves services on demand, with instance reuse governed by lifetime.

**Luna Answer (Full):**

> Constructor-based dependency injection makes a service’s required dependencies explicit, so we can see its needs in the constructor and provide them when the service is created. With a service locator, dependencies are hidden behind runtime lookups, which makes coupling harder to discover and missing registrations harder to catch early. Explicit dependencies also make unit tests simpler because we can pass in test implementations directly. In an enterprise service, that clarity helps keep changes and failures localized. The trade-off is that constructors can grow too large, which can signal the class has too many responsibilities.
> 
> ```csharp
> using System;
> 
> public interface IPaymentProcessor
> {
>     void Process();
> }
> 
> public sealed class PaymentProcessor : IPaymentProcessor
> {
>     public void Process() => Console.WriteLine("Payment processed");
> }
> 
> public sealed class OrderService
> {
>     private readonly IPaymentProcessor _paymentProcessor;
> 
>     public OrderService(IPaymentProcessor paymentProcessor)
>     {
>         _paymentProcessor = paymentProcessor;
>     }
> 
>     public void PlaceOrder() => _paymentProcessor.Process();
> }
> 
> public static class Program
> {
>     public static void Main()
>     {
>         var service = new OrderService(new PaymentProcessor());
>         service.PlaceOrder();
>     }
> }
> ```

**Haiku Answer (Full):**

> Constructor-based dependency injection makes a class declare what it needs in its constructor, so the dependencies are visible and can be swapped out. We use it in enterprise services because the wiring is explicit and checked at startup, and anyone reading the class can see its contract right away.
> 
> A Service Locator hides those dependencies. The class reaches into a global registry to grab whatever it needs, so the real requirements are buried in method bodies. That makes unit testing harder, since you have to configure the global locator before you can test anything. It also makes failures show up at runtime instead of at composition time.
> 
> With constructor injection, the object graph is built once at the composition root, usually with a container like the one in ASP.NET Core. Lifetimes are managed in one place, and a missing registration fails fast when the app starts. That matters a lot in long-lived backend services where we need predictable behavior and easy maintenance.
> 
> The main cost is that constructors can get long if a class takes on too many responsibilities, and that is a signal we should split the class rather than hide the dependencies.
> 
> ```csharp
> public interface IPaymentGateway
> {
>     Task<bool> ChargeAsync(decimal amount, string customerId);
> }
> 
> public class OrderService
> {
>     private readonly IPaymentGateway _payments;
> 
>     public OrderService(IPaymentGateway payments)
>     {
>         _payments = payments;
>     }
> 
>     public async Task<bool> PlaceOrderAsync(decimal amount, string customerId)
>     {
>         return await _payments.ChargeAsync(amount, customerId);
>     }
> }
> ```

### 9. Q097 (Security and Performance / Auth & JWT Security) — Margin: Luna +17.50

**Question:** What are the real security trade-offs between stateless JWTs and opaque server-side sessions in backend APIs, and how do you handle token revocation and refresh token rotation safely?

- **Luna Scores:** Total **79.70/100** — Acc 8.4, Comp 7.5, Prac 8.0, Ex/Code 6.4, Depth 7.9, Prod 7.5, Speak 9.0, Struct 9.0, Len 8.7
- **Haiku Scores:** Total **62.20/100** — Acc 4.0, Comp 7.4, Prac 6.2, Ex/Code 3.5, Depth 6.3, Prod 6.7, Speak 8.5, Struct 8.8, Len 8.8
- **Why Luna Performed Better:** Luna (blind B) is stronger on the central safety requirement: it explains why concurrent refreshes must not both succeed, whereas Haiku (blind A)'s example allows exactly that. Haiku (blind A) offers more practical detail on browser cookies, credential lifetimes, and route-scoped revocation; Luna (blind B)'s in-memory example illustrates the invariant but does not show how to enforce it across instances. Both are clear and within the spoken target, with Luna (blind B) more concise; neither covers explicit JWT algorithm and claim validation.
- **Haiku Material Technical Errors:** Separate lookup, mark-used, and insert operations let concurrent requests both accept the same refresh token and issue replacements; a failure after marking it used can also leave the session without a replacement.; The shown flow checks only existence and prior use before issuing credentials; it has no explicit expiration or family-revocation guard, and no store contract establishes that those checks happen elsewhere.

**Luna Answer (Full):**

> JWTs let an API validate access tokens locally, which reduces session-store lookups and works well across services, but a stolen token remains valid until expiry unless we add a revocation check. Opaque sessions require a server-side lookup, adding storage latency and availability concerns, but they are easier to revoke immediately and keep authorization state off the client.
> 
> I would usually keep access tokens short-lived and treat refresh tokens as high-value credentials. For JWT revocation, we can use short expirations and, when immediate invalidation is required, check a denylist or a user/session version in shared storage; that gives up some of the statelessness. With opaque sessions, revocation is a server-side delete or disable.
> 
> For refresh rotation, I would store only a hash of each random refresh token, associate it with a session family, and atomically mark it used while issuing its replacement. If an already-used token appears again, I would treat that as possible theft and revoke the family. The atomic operation matters because concurrent refresh requests must not both succeed.
> 
> ```typescript
> import { createHash, randomBytes } from "node:crypto";
> 
> type Record = { family: string; used: boolean; revoked: boolean };
> const records = new Map<string, Record>();
> 
> const hash = (token: string) =>
>   createHash("sha256").update(token).digest("hex");
> 
> function issue(family: string): string {
>   const token = randomBytes(32).toString("base64url");
>   records.set(hash(token), { family, used: false, revoked: false });
>   return token;
> }
> 
> function rotate(oldToken: string): string | null {
>   const record = records.get(hash(oldToken));
>   if (!record || record.revoked) return null;
> 
>   if (record.used) {
>     for (const item of records.values()) {
>       if (item.family === record.family) item.revoked = true;
>     }
>     return null;
>   }
> 
>   record.used = true;
>   return issue(record.family);
> }
> ```

**Haiku Answer (Full):**

> Stateless JWTs give you no server-side lookup on each request, so the token itself carries the claims and a signature. The real trade-off is that you cannot revoke an access token before it expires unless you add a check, which quietly brings back state. Opaque sessions keep the state on the server, so revoking is a single delete, but every request needs a store hit.
> 
> For a backend API, we usually pick short-lived JWT access tokens, around five to fifteen minutes, so the window for a stolen token stays small.
> 
> For revocation, we keep a denylist keyed by token ID for the rare cases that need immediate cutoff, and we check it only on sensitive routes. We do not put it on every request unless the cost is acceptable.
> 
> For refresh tokens, we issue an opaque random value, store only a hash of it server side, and rotate it on every use. Each refresh returns a new refresh token and marks the old one as used. If a previously used token shows up again, that signals theft, so we revoke the whole token family for that session and force a fresh login.
> 
> We also bind refresh tokens to the device or session record, set them as HttpOnly, Secure, SameSite cookies, and keep their lifetime bounded, for example seven to thirty days, with an absolute cap.
> 
> The reason I push for this design is that it gives fast validation on most calls and a clean kill switch on the calls that matter most.
> 
> ```typescript
> async function refresh(oldToken: string): Promise<{ access: string; refresh: string }> {
>   const hash = sha256(oldToken);
>   const record = await store.findRefreshByHash(hash);
>   if (!record) throw new Error("invalid");
>   if (record.usedAt) {
>     await store.revokeFamily(record.familyId);
>     throw new Error("reuse detected");
>   }
>   await store.markUsed(hash);
>   const next = randomToken();
>   await store.insertRefresh(sha256(next), record.familyId, record.userId);
>   return { access: signJwt(record.userId, "10m"), refresh: next };
> }
> ```

### 10. Q083 (REST APIs / REST API Reliability) — Margin: Luna +17.35

**Question:** How do you implement idempotency for a payment creation POST REST API so network retries and concurrent duplicate requests never double-charge an account?

- **Luna Scores:** Total **79.15/100** — Acc 8.3, Comp 7.6, Prac 8.0, Ex/Code 5.8, Depth 7.7, Prod 7.8, Speak 8.8, Struct 8.6, Len 9.5
- **Haiku Scores:** Total **61.80/100** — Acc 5.5, Comp 6.2, Prac 5.8, Ex/Code 6.0, Depth 6.5, Prod 5.5, Speak 7.7, Struct 8.0, Len 6.2
- **Why Luna Performed Better:** Luna (blind B) is more accurate and production-ready because it scopes local keys to the account and uses processor-side idempotency to cover a lost response. Haiku (blind A) gives a clearer code-level walkthrough of conflict handling and replay, but its unscoped lookup is unsafe and its flow cannot recover an ambiguous gateway outcome. Luna (blind B) is also easier to deliver aloud and fits the time target, although its code illustrates only the uniqueness constraint.
- **Haiku Material Technical Errors:** The example stores and retrieves payment records by the client-supplied key alone. Two accounts using the same key and request body can cause one account to receive the other's stored payment response instead of creating its own payment.

**Luna Answer (Full):**

> I would enforce idempotency in the payment service, using a client-supplied key scoped to the account and stored under a unique database constraint. I would also store a hash of the request, so reusing a key with different payment details returns a conflict rather than silently changing the operation. The first request atomically claims the key and creates a payment record; concurrent requests hit the same unique constraint, then return the existing status or result. I would pass that same key to the payment processor, so a retry after a timeout cannot create a second charge even if the first processor response was lost. While the payment is still processing, duplicates receive its current status rather than starting another charge.
> 
> ```python
> import sqlite3
> 
> db = sqlite3.connect(":memory:")
> db.execute("""CREATE TABLE payments (
>     account_id TEXT NOT NULL,
>     idempotency_key TEXT NOT NULL,
>     request_hash TEXT NOT NULL,
>     status TEXT NOT NULL,
>     PRIMARY KEY (account_id, idempotency_key)
> )""")
> 
> with db:
>     db.execute(
>         "INSERT INTO payments VALUES (?, ?, ?, ?)",
>         ("acct-1", "key-123", "sha256:request", "processing"),
>     )
> ```

**Haiku Answer (Full):**

> Here's how I'd do it. We put an Idempotency-Key header on the POST, and the client generates a unique key for each payment attempt and reuses that same key on every retry. On the server, before we charge anything, we look up that key in a shared store like Postgres or Redis with a unique constraint. If the key is new, we insert it with status "in progress" and then process the charge. If it already exists and is completed, we return the stored response without charging again. If it exists and is still in progress, we return a 409 so the client retries later. For concurrency, the unique constraint is what stops two simultaneous requests with the same key from both proceeding, because only one insert can win. We also store a hash of the request body with the key, so reusing a key with different parameters gets rejected.
> 
> ```python
> def create_payment(request, store, gateway):
>     key = request.headers["Idempotency-Key"]
>     body_hash = sha256(request.body)
> 
>     if not store.try_insert(key, body_hash, status="in_progress"):
>         record = store.get(key)
>         if record.body_hash != body_hash:
>             return Response(422, "Key reused with different parameters")
>         if record.status == "in_progress":
>             return Response(409, "Request already in progress")
>         return Response(record.status_code, record.body)
> 
>     result = gateway.charge(request.json())
>     store.complete(key, status_code=201, body=result)
>     return Response(201, result)
> ```
> 
> The unique insert is the lock, so the gateway is only called once per key, even under concurrent duplicates.

## D. Best 10 Haiku Answers (Largest Haiku Margin Over Luna)

### 1. Q094 (Backend Architecture / Deployment Architecture) — Margin: Haiku +14.20

**Question:** How do rolling updates, blue/green deployments, and canary releases differ in risk and rollback speed, and what database and API rules must hold for zero-downtime rollouts?

- **Haiku Scores:** Total **75.20/100** — Acc 6.0, Comp 8.3, Prac 8.1, Ex/Code 7.5, Depth 7.7, Prod 8.0, Speak 8.4, Struct 8.5, Len 5.5
- **Luna Scores:** Total **61.00/100** — Acc 4.0, Comp 7.2, Prac 6.5, Ex/Code 3.0, Depth 6.2, Prod 6.5, Speak 8.0, Struct 8.0, Len 9.5
- **Why Haiku Performed Better:** Haiku (blind A) gives the stronger practical explanation, with concrete canary signals, migration steps, and draining, but incorrectly treats rolling rollback duration as fixed relative to the forward rollout. Luna (blind B) qualifies rollback timing better and is easier to deliver within the time limit, but its schema cleanup rule and rollout-safety predicate introduce more consequential errors. Haiku (blind A) has greater technical depth and more useful examples, though it substantially exceeds the spoken target and misses the requested example fence.
- **Luna Material Technical Errors:** Removing obsolete schema once old instances are gone can still break rollback if the old binary remains an eligible rollback target. Destructive cleanup must wait until that version is no longer needed for rollback.; The example labels a rollout safe based only on two schema-acceptance checks. Both can pass while concurrent writes produce data the other version cannot consume or while API and message contracts are incompatible.

**Haiku Answer (Full):**

> Rolling updates, blue/green, and canary releases all replace old code with new, but they differ in how much traffic sees the new version at once and how fast you can go back.
> 
> A rolling update replaces instances a few at a time. Rollback means rolling the other way, which takes as long as the original rollout, so it is the slowest to undo and the risk grows as more pods flip.
> 
> Blue/green keeps two full environments. We switch the load balancer from blue to green in one step, and rollback is just switching back, usually within seconds. The cost is double capacity during the cutover.
> 
> Canary sends a small slice of traffic, say five percent, to the new version. We watch error rates and latency, then increase the slice. It has the lowest blast radius, and rollback is shifting traffic back to zero, but it needs good metrics to judge the canary.
> 
> For zero-downtime rollouts, the database must stay compatible with both versions at the same time. We use expand-and-contract: add new columns or tables as nullable or with defaults, deploy code that writes both shapes, backfill, then remove the old columns in a later release. Never rename or drop a column in the same release that stops using it.
> 
> On the API side, changes must be backward compatible. We add optional fields rather than removing or renaming them, keep old endpoints alive until clients migrate, and version breaking changes explicitly. Health checks and connection draining keep in-flight requests from failing during a switch.

**Luna Answer (Full):**

> In PostgreSQL, rolling updates replace instances gradually, blue/green switches traffic between two complete environments, and canaries expose a small share of traffic to the new version first.  
> Rolling updates use fewer resources, but old and new versions run together, so rollback can take time as instances are replaced again.  
> Blue/green gives the fastest rollback because we can switch traffic back, though both environments must be ready and data changes must remain compatible.  
> Canaries limit the initial blast radius and let us stop or revert early, but rollback speed depends on how quickly traffic can be shifted and the change reversed.  
> For zero-downtime rollouts, we use expand-and-contract database changes: add compatible schema first, deploy code that supports old and new shapes, migrate data safely, then remove obsolete schema only after old code is gone.  
> We keep APIs backward-compatible across versions, including fields, behavior, and message formats, and avoid requiring clients or services to upgrade in lockstep.  
> That compatibility is what allows old and new application instances to serve traffic together.
> 
> ```python
> def rollout_is_safe(old_api, new_api, old_schema, new_schema):
>     return (
>         old_api.accepts_new_schema(new_schema)
>         and new_api.accepts_old_schema(old_schema)
>     )
> ```

### 2. Q057 (PHP / PHP-FPM & OPcache) — Margin: Haiku +12.85

**Question:** How do PHP-FPM's shared-nothing process model and OPcache work internally, and how do you calculate and tune pm.max_children safely for a production server?

- **Haiku Scores:** Total **79.90/100** — Acc 8.6, Comp 7.8, Prac 8.5, Ex/Code 7.8, Depth 7.5, Prod 8.4, Speak 7.8, Struct 8.5, Len 5.0
- **Luna Scores:** Total **67.05/100** — Acc 6.0, Comp 6.5, Prac 7.4, Ex/Code 3.0, Depth 6.2, Prod 7.2, Speak 8.8, Struct 8.7, Len 9.3
- **Why Haiku Performed Better:** Haiku (blind B) is stronger overall: it provides a runnable example, explains worker reuse and concurrency in more depth, and gives more actionable tuning guidance through FPM metrics and downstream capacity checks. Luna (blind A) is more concise and easier to deliver within the spoken target, but its PHP example fails to parse. Both leave request teardown underexplained and could distinguish per-worker memory growth from shared pages counted in RSS.
- **Luna Material Technical Errors:** The assignment `peakWorkerMemoryMb = 160;` is invalid PHP because the variable lacks a `$` prefix. The example fails to parse.

**Haiku Answer (Full):**

> PHP-FPM uses a shared-nothing model, so each worker is a separate process with its own memory and its own connection to the request. We run a master process that owns the listening socket and forks a set of child workers. Each child handles one request at a time, then goes back to waiting, so a slow request only ties up its own worker.
> 
> OPcache sits between the code and the engine. The first time a script runs, PHP compiles it to opcodes and OPcache stores those in shared memory that all workers read from. Later requests skip parsing and compiling entirely, which is why we set opcache.validate_timestamps and a sensible revalidate_freq in production, so we are not stat-ing files on every request.
> 
> For pm.max_children, I start from the memory each worker actually uses. I check the resident size of a worker under real traffic, then divide the memory I can give PHP by that number and leave headroom for the OS, the database, and caches. With pm = static or dynamic, the number of children caps how many requests run at once, so exceeding available RAM makes the box swap and everything slows down together.
> 
> I then confirm the number with load testing and the FPM status page, watching active processes, max children reached, and slow requests. If max children reached keeps climbing, I raise the limit only after checking that memory and the database can take the extra concurrency. I also set pm.max_requests so workers recycle and slow memory growth cannot build up over time.
> 
> ```php
> <?php
> // Check how much memory one worker really uses, then size pm.max_children.
> $availableForPhp = 6 * 1024; // MB reserved for PHP-FPM
> $perWorkerMb = 60;           // measured RSS of one worker under load
> $maxChildren = intdiv($availableForPhp, $perWorkerMb);
> echo "pm.max_children = {$maxChildren}\n";
> ```

**Luna Answer (Full):**

> PHP-FPM uses separate worker processes, so each request runs in its worker’s isolated memory space; workers do not share application state between requests. OPcache is the exception: it keeps compiled bytecode in shared memory, allowing workers in the same PHP-FPM instance to reuse it instead of compiling scripts on every request.
> 
> To set `pm.max_children`, we reserve memory for the operating system and other services, then divide the remaining PHP-FPM memory budget by the measured peak resident memory per worker. I would measure under representative traffic, not rely on PHP’s configured memory limit, because workers often use less or more depending on the application and extensions.
> 
> We then validate the setting under load: too low can create a request queue, while too high can exhaust memory and trigger swapping or out-of-memory kills. I would adjust it gradually and check both queueing and memory pressure.
> 
> ```php
> <?php
> 
> $totalMemoryMb = 8192;
> $reservedMemoryMb = 2048;
> peakWorkerMemoryMb = 160;
> 
> $availableForWorkersMb = $totalMemoryMb - $reservedMemoryMb;
> $maxChildren = intdiv($availableForWorkersMb, $peakWorkerMemoryMb);
> 
> echo "Suggested pm.max_children: {$maxChildren}\n";
> ```

### 3. Q013 (Django / Django Migrations) — Margin: Haiku +10.55

**Question:** How do you execute zero-downtime Django database migrations on a 100-million-row PostgreSQL table when adding a non-nullable column, creating an index, or renaming a column?

- **Haiku Scores:** Total **86.30/100** — Acc 8.9, Comp 8.8, Prac 8.5, Ex/Code 8.7, Depth 9.2, Prod 8.6, Speak 8.3, Struct 9.0, Len 6.5
- **Luna Scores:** Total **75.75/100** — Acc 5.9, Comp 7.5, Prac 8.0, Ex/Code 7.6, Depth 6.8, Prod 8.0, Speak 9.1, Struct 9.0, Len 9.4
- **Why Haiku Performed Better:** Haiku (blind A) is stronger overall because it explains the PostgreSQL mechanics needed to enforce non-null safely and gives concrete controls for lock waits and batching. Luna (blind B) is easier to deliver aloud and better highlights writer compatibility and replication lag, but it leaves the critical enforcement step unspecified and incorrectly promises reversibility after the destructive contract step. Haiku (blind A) should be trimmed to the spoken target without losing the constraint sequence.
- **Luna Material Technical Errors:** The staged approach does not make every deploy reversible: dropping the old column discards its stored data, and rolling back to application code that expects the column is unsafe without first restoring the schema and repopulating the data.

**Haiku Answer (Full):**

> For a 100-million-row table, I would never run a blocking ALTER that rewrites the table in one shot. We keep every step short and lock-light, and we split the work into expand, backfill, and contract phases.
> 
> For adding a non-nullable column, we first add the column as nullable with no default. In PostgreSQL that is a metadata-only change, so it returns almost instantly. Then we backfill in batches of a few thousand rows, using primary-key ranges so each batch is small and commits on its own. Once the backfill is done, we add a CHECK constraint as NOT VALID, validate it separately so it does not block writes, and then set NOT NULL, which is cheap once the constraint proves no nulls exist.
> 
> For creating an index, I would use CREATE INDEX CONCURRENTLY, because a plain CREATE INDEX takes a lock that blocks writes for the whole build. Concurrent builds cannot run inside a transaction, so Django's migration needs atomic set to False, and we check afterward that the index is not marked invalid.
> 
> For renaming a column, we never rename in place. We add the new column, dual-write from the application, backfill, switch reads, and only then drop the old column in a later release.
> 
> We also set lock_timeout and statement_timeout on the migration session so a blocked lock fails fast instead of queuing behind live traffic.

**Luna Answer (Full):**

> For a 100-million-row table in PostgreSQL, I would use an expand-and-contract rollout and keep each schema change compatible with both application versions.  
> For a non-nullable column, I would add it as nullable, deploy code that writes it, backfill existing rows in small batches, then enforce non-null after validating the data.  
> I would avoid a single large update or a migration that holds a long table lock, and I would monitor locks, replication lag, and database load during the rollout.  
> For an index, I would create it concurrently in a non-atomic Django migration, then verify it is valid before relying on it.  
> For a rename, I would add the replacement column, dual-write and backfill it, switch reads to the new column, and remove the old column only after all application versions have stopped using it.  
> That staged approach keeps each deploy reversible and avoids requiring the application and schema to change at the same instant.

### 4. Q049 (JavaScript / JavaScript Engine Internals) — Margin: Haiku +9.80

**Question:** How do closures and the prototype chain work internally in JavaScript engines like V8, and how can closures accidentally retain large objects in memory?

- **Haiku Scores:** Total **87.40/100** — Acc 8.7, Comp 9.4, Prac 9.0, Ex/Code 8.7, Depth 9.0, Prod 9.0, Speak 8.2, Struct 9.0, Len 6.0
- **Luna Scores:** Total **77.60/100** — Acc 9.4, Comp 6.8, Prac 6.3, Ex/Code 7.6, Depth 7.0, Prod 6.2, Speak 9.1, Struct 9.0, Len 9.5
- **Why Haiku Performed Better:** Haiku (blind A) offers the stronger senior-level explanation: it names shape-based inline caching, explains how a sibling closure can retain data it never reads, and shows a prevention technique. Luna (blind B) is more precise about optimization caveats and easier to deliver within the time target, but its example covers only direct capture and it leaves out mitigation. Haiku (blind A) would be stronger with tighter wording and a qualification that the retention scenario depends on the closures actually sharing a materialized context.

**Haiku Answer (Full):**

> Closures in V8 are implemented through a scope chain. When a function is created, it keeps a reference to the environment it was created in. V8 analyzes which variables inner functions actually reference, and it stores only those captured variables in a heap-allocated context object. Variables nobody closes over can stay in registers or on the stack. So a closure is really a function object plus a pointer to that context.
> 
> The prototype chain works differently. Each object has an internal [[Prototype]] link. When we read a property, V8 looks on the object first, then walks up the chain. V8 uses hidden classes, which are shape descriptors, so repeated property lookups on objects with the same layout are fast through inline caches.
> 
> The memory risk comes from the fact that a closure keeps its whole captured context alive, not just the variable it uses. If two closures share a scope, and one of them references a small value while the other references a large array, the large array stays reachable as long as either closure exists. For example, a long-lived event handler that only needs a small config value can still pin a big buffer if that buffer lives in the same scope.
> 
> The fix is to keep closures narrow. Copy out just the values you need into a local variable inside a small factory function, or null out large references once they're no longer needed, and remove event listeners when a component unmounts.
> 
> ```javascript
> function makeHandler(config) {
>   const label = config.label; // copy only what we need
>   return function onClick() {
>     console.log(label);
>   };
> }
> 
> // The closure captures only `label`, not the large `config` object.
> ```

**Luna Answer (Full):**

> A closure keeps access to variables from the lexical scope where its function was created, while the prototype chain is how JavaScript resolves properties that an object does not own.
> 
> In V8, a function that needs outer-scope variables can keep a reference to an environment context, with those variables stored in context slots; V8 can optimize storage when they do not need to escape. If the function remains reachable, its context remains reachable too.
> 
> For property lookup, the engine checks the object first, then follows its internal prototype link and repeats until it finds the property or reaches `null`. V8 can optimize common lookups, but the observable behavior follows that chain.
> 
> A closure can retain a large object when its context still references that object, even if the closure is kept only for a small callback. For example, returning a function that reads the array length keeps the array reachable as long as that function is reachable.
> 
> ```javascript
> function createCallback() {
>   const largeData = new Array(1_000_000).fill("data");
>   return () => largeData.length;
> }
> 
> const callback = createCallback();
> console.log(callback());
> ```

### 5. Q095 (Backend Architecture / Observability & Telemetry) — Margin: Haiku +7.90

**Question:** How do logs, metrics, and distributed traces complement each other in a production backend, and why can putting user_id or order_id in a Prometheus metric label take down your monitoring stack?

- **Haiku Scores:** Total **87.15/100** — Acc 8.6, Comp 9.3, Prac 8.6, Ex/Code 7.5, Depth 8.8, Prod 9.0, Speak 8.8, Struct 9.2, Len 8.8
- **Luna Scores:** Total **79.25/100** — Acc 8.5, Comp 8.2, Prac 7.4, Ex/Code 5.5, Depth 7.4, Prod 7.8, Speak 9.0, Struct 9.0, Len 9.3
- **Why Haiku Performed Better:** Haiku (blind A) and Luna (blind B) are broadly accurate, and Luna (blind B) is more explicit that label dimensions multiply. Haiku (blind A) goes deeper on how cardinality can lead to an outage and offers a more practical incident walkthrough and Go instrumentation example, although its app does not expose a scrape endpoint. Both are speakable and within the target; Luna (blind B) is tighter, but Haiku (blind A) uses most of its extra time to explain production consequences.

**Haiku Answer (Full):**

> Logs, metrics, and traces each answer a different question, and we use them together to go from "something is wrong" to "here is the exact request that failed."
> 
> Metrics are numeric time series, like request rate, error rate, and p99 latency. We use them for alerting and dashboards because they are cheap to store and fast to query over long windows. They tell us that something changed, but not which request or why.
> 
> Traces follow a single request across services. Each service adds a span with a start time, duration, and status, all tied together by a trace ID that gets passed along in headers. When a p99 spike shows up in metrics, we pull example traces from that window to see which downstream call is slow.
> 
> Logs carry the detailed context: the error message, the stack trace, the payload fields that matter. We attach the trace ID to every log line, so we can jump from a slow span straight to the log that explains it. That linkage is what makes the three signals complement each other rather than sit in three separate tools.
> 
> Now the label question. In Prometheus, every unique combination of label values creates a separate time series. Putting user_id or order_id in a label means one series per user or per order. With millions of users, we get millions of series, and each series costs memory in the Prometheus head block, index space, and query time. Ingestion slows, queries time out, and the server can run out of memory and stop scraping, which means the monitoring goes blind exactly when we need it.
> 
> The fix is to keep labels to bounded values like route, status code, or region, and put the high-cardinality identifier in the trace or the log instead, where it belongs.
> 
> ```go
> package main
> 
> import (
> 	"net/http"
> 
> 	"github.com/prometheus/client_golang/prometheus"
> 	"github.com/prometheus/client_golang/prometheus/promauto"
> )
> 
> var requests = promauto.NewCounterVec(
> 	prometheus.CounterOpts{Name: "http_requests_total", Help: "Requests by route and status."},
> 	[]string{"route", "status"}, // bounded labels only, never user_id
> )
> 
> func handler(w http.ResponseWriter, r *http.Request) {
> 	requests.WithLabelValues("/orders", "200").Inc()
> 	w.WriteHeader(http.StatusOK)
> }
> 
> func main() {
> 	http.HandleFunc("/orders", handler)
> 	http.ListenAndServe(":8080", nil)
> }
> ```
> 
> We keep the counter's labels to route and status, so the series count stays small no matter how many users we have. The user ID goes into the span attributes and the structured log line for that request.

**Luna Answer (Full):**

> Logs, metrics, and distributed traces give us complementary views of the same production system: metrics show whether a problem is happening, traces help locate where a request is spending time or failing, and logs provide detailed events that explain what happened.
> 
> Metrics aggregate measurements such as request rate, error rate, and latency, so we can spot changes across the service without inspecting every request. A trace follows one request across service boundaries, with spans showing the work and timing at each step. Logs capture contextual details such as an error message or relevant operation state. A shared trace ID lets us move from an unusual metric to a representative trace and then to the related logs.
> 
> Prometheus labels define distinct time series. Every unique combination of label values creates another series, so putting `user_id` or `order_id` there can create a series for each individual user or order, and the combinations multiply across other labels. That high cardinality consumes memory and storage, increases query and ingestion costs, and can overwhelm Prometheus. We keep metric labels to bounded dimensions such as route templates and status codes, and use logs or traces for per-user or per-order details.
> 
> ```go
> package main
> 
> import "fmt"
> 
> func main() {
> 	route := "/orders/{id}"
> 	status := "200"
> 	fmt.Printf("request_total{route=%q,status=%q}\n", route, status)
> }
> ```

### 6. Q052 (TypeScript / TypeScript Runtime Safety) — Margin: Haiku +5.75

**Question:** What is the practical difference between unknown and any in TypeScript, and why are TypeScript interfaces alone insufficient for validating incoming HTTP API payloads?

- **Haiku Scores:** Total **92.25/100** — Acc 9.6, Comp 9.8, Prac 9.0, Ex/Code 9.1, Depth 9.1, Prod 8.6, Speak 8.9, Struct 9.5, Len 8.8
- **Luna Scores:** Total **86.50/100** — Acc 9.6, Comp 8.6, Prac 7.9, Ex/Code 8.1, Depth 8.2, Prod 7.7, Speak 9.2, Struct 9.1, Len 9.6
- **Why Haiku Performed Better:** Haiku (blind A) and Luna (blind B) are both technically sound, but Haiku (blind A) goes deeper on assignment behavior and offers a more production-ready schema-first pattern that avoids maintaining a separate interface and guard. Luna (blind B) is shorter and slightly easier to deliver aloud, and its handwritten guard is valid for a tiny payload, but it leaves the invalid-input path implicit. Haiku (blind A) is stronger overall for a senior interview while still staying within the spoken-length target.

**Haiku Answer (Full):**

> Unknown and any both accept any value, but they behave very differently. With any, the compiler stops checking that value, so you can call methods on it, pass it anywhere, and assign it to any type without an error. With unknown, the compiler blocks almost everything until you narrow the type with a typeof check, an instanceof check, or a type guard. So we use unknown for data we do not trust yet, like a parsed JSON body, and any only as a last resort when we want to opt out of checking entirely.
> 
> TypeScript interfaces are not enough for HTTP payloads because they only exist at compile time. They are erased when the code runs, so a request body from the network is never checked against them. A client can send a missing field, a string where we expect a number, or an extra property, and the interface will not catch any of it. We need a runtime validator, such as a schema library like Zod, that checks the actual value and returns a typed result. The schema becomes the single source of truth: we derive the TypeScript type from it, so the runtime check and the compile-time type cannot drift apart.
> 
> ```typescript
> import { z } from "zod";
> 
> const CreateUser = z.object({
>   name: z.string().min(1),
>   age: z.number().int().nonnegative(),
> });
> 
> type CreateUser = z.infer<typeof CreateUser>;
> 
> function handleBody(body: unknown): CreateUser {
>   const result = CreateUser.safeParse(body);
>   if (!result.success) {
>     throw new Error("Invalid payload");
>   }
>   return result.data;
> }
> ```
> 
> Here the body arrives as unknown, and the parse step narrows it to a verified CreateUser type before any business logic touches it.

**Luna Answer (Full):**

> `unknown` and `any` both can hold values of any type, but `unknown` makes us prove a value’s type before using it, while `any` disables that checking and lets unsafe operations pass.
> 
> With `unknown`, we narrow the value using checks such as `typeof` or a type guard, so mistakes are more likely to be caught at compile time.
> 
> With `any`, TypeScript permits property access and function calls without checking whether they are valid, which can move errors to runtime.
> 
> An interface describes the shape TypeScript expects during compilation, but it is erased from the emitted JavaScript and does not inspect incoming data.
> 
> For an HTTP payload, we should treat the parsed body as untrusted and validate its actual values at runtime before treating it as an interface.
> 
> I would use `unknown` at untrusted boundaries and narrow it through validation; I would reserve `any` for cases where type safety must be bypassed deliberately.
> 
> ```typescript
> interface User {
>   name: string;
> }
> 
> function isUser(value: unknown): value is User {
>   return (
>     typeof value === "object" &&
>     value !== null &&
>     "name" in value &&
>     typeof value.name === "string"
>   );
> }
> 
> const payload: unknown = JSON.parse('{"name":"Ava"}');
> 
> if (isUser(payload)) {
>   console.log(payload.name);
> }
> ```

### 7. Q054 (Node.js / Node.js libuv Runtime) — Margin: Haiku +5.00

**Question:** How do Node.js's libuv event loop phases, process.nextTick versus setImmediate, and the libuv thread pool affect production API latency?

- **Haiku Scores:** Total **84.55/100** — Acc 8.2, Comp 9.0, Prac 8.4, Ex/Code 8.6, Depth 8.7, Prod 8.2, Speak 8.3, Struct 8.7, Len 7.8
- **Luna Scores:** Total **79.55/100** — Acc 8.6, Comp 7.4, Prac 7.4, Ex/Code 7.5, Depth 7.1, Prod 7.3, Speak 9.1, Struct 9.0, Len 9.3
- **Why Haiku Performed Better:** Haiku (blind B) is stronger overall: both answers get the core mechanics right, but Haiku (blind B) explains shared-pool queueing more concretely and gives more actionable production diagnostics and mitigations. Luna (blind A) is more concise and natural aloud, while Haiku (blind B) exceeds the spoken target and is less precise about phase traversal and the conditions under which the loop may be idle.

**Haiku Answer (Full):**

> The event loop has six phases in order: timers, pending callbacks, idle/prepare, poll, check, and close callbacks. We pass through them on every tick, and anything that blocks one phase delays everything behind it.
> 
> process.nextTick callbacks run right after the current operation finishes, before the loop moves to its next phase. Promise microtasks run after that. Because nextTick drains before I/O, a recursive nextTick loop can starve the loop and stall every request, so we avoid it in request handlers.
> 
> setImmediate runs in the check phase, which comes after poll. When we call it from inside an I/O callback, it runs before any timer scheduled for the same moment. That makes it the safer choice for deferring work until I/O has been serviced.
> 
> The libuv thread pool has four threads by default. It handles file system calls, DNS lookups through getaddrinfo, zlib, and some crypto work like pbkdf2 and scrypt. If we fill those four threads with slow calls, every other request that needs the pool waits in a queue, and latency climbs even though the event loop itself is idle.
> 
> In production, the effect on API latency comes down to three things. Long synchronous work in a handler blocks poll and delays every request. Heavy nextTick recursion starves I/O. And pool saturation from crypto or DNS shows up as tail latency that does not match CPU usage. We watch event loop lag and pool queue depth, and we raise UV_THREADPOOL_SIZE or move CPU work to worker threads when the pool is the bottleneck.
> 
> ```typescript
> import { pbkdf2 } from "node:crypto";
> 
> // Each call takes a libuv thread pool slot until it finishes.
> // With the default pool size of 4, a fifth concurrent call waits in queue.
> function hashPassword(password: string, salt: string): Promise<Buffer> {
>   return new Promise((resolve, reject) => {
>     pbkdf2(password, salt, 100_000, 64, "sha512", (err, key) => {
>       if (err) reject(err);
>       else resolve(key);
>     });
>   });
> }
> ```

**Luna Answer (Full):**

> The key difference is that the event loop schedules JavaScript callbacks, while the thread pool handles certain operations off the main thread; both can affect API latency in different ways.
> 
> We move through phases such as timers, pending callbacks, poll, check, and close callbacks, with the poll phase handling I/O events and the check phase running `setImmediate` callbacks.
> 
> `process.nextTick` is not a libuv phase; Node drains its queue after the current JavaScript operation and before continuing the loop, so recursively scheduling it can starve I/O and increase latency.
> 
> `setImmediate` runs in the check phase, typically after poll; from an I/O callback, it lets the loop process I/O before running that callback, which makes it a better choice when we want to yield.
> 
> The libuv thread pool runs selected work such as filesystem operations, some crypto operations, and `dns.lookup`; a busy or saturated pool can delay those operations, even while the event loop remains available.
> 
> For production APIs, we use `setImmediate` to yield between chunks of JavaScript work, reserve `nextTick` for small urgent follow-up work, and keep CPU-heavy work and pool contention from delaying request handling.
> 
> ```typescript
> import { readFile } from "node:fs";
> 
> readFile(__filename, () => {
>   process.nextTick(() => console.log("nextTick"));
>   setImmediate(() => console.log("setImmediate"));
> });
> ```

### 8. Q087 (Microservices / Service Communication Protocols) — Margin: Haiku +5.00

**Question:** Compare gRPC, REST, and GraphQL for internal service-to-service calls versus external public APIs, and explain the operational trade-offs of gRPC.

- **Haiku Scores:** Total **82.15/100** — Acc 8.8, Comp 8.5, Prac 8.7, Ex/Code 7.0, Depth 8.6, Prod 8.5, Speak 7.7, Struct 8.1, Len 5.8
- **Luna Scores:** Total **77.15/100** — Acc 9.3, Comp 7.7, Prac 7.1, Ex/Code 4.5, Depth 6.6, Prod 7.2, Speak 8.8, Struct 9.1, Len 9.4
- **Why Haiku Performed Better:** Luna (blind A) is more precise in its qualifications and fits the spoken target, but its Go example does little to illustrate the trade-offs. Haiku (blind B) is stronger on operational depth and practicality: it explains why long-lived HTTP/2 connections can skew load and gives concrete debugging and schema-evolution practices. Haiku (blind B)'s extra detail is useful, but its length makes it less effective as a spoken answer, and its CDN and browser claims need qualification.

**Haiku Answer (Full):**

> We compare these three by who calls them and what the contract needs to be stable.
> 
> For internal service-to-service calls, we usually pick gRPC.
> 
> It uses Protocol Buffers, so payloads are compact and schemas are strict, and it runs over HTTP/2, which gives us multiplexed streams and streaming in both directions.
> 
> REST over JSON is simpler to debug and works with any client, but the payloads are larger and the contracts are looser unless we add OpenAPI discipline.
> 
> GraphQL lets a client ask for exactly the fields it needs in one round trip, which is useful for front ends aggregating many backends, but it adds a resolver layer we have to protect against expensive queries.
> 
> For external public APIs, we usually pick REST, because it is cached well at the CDN, every language and tool speaks it, and developers can try it with curl.
> 
> GraphQL is a reasonable choice for public APIs when the consumers are varied and need flexible reads, but we have to budget query complexity and rate-limit by cost, not by request count.
> 
> gRPC is rarely the first choice for a public API, because browsers cannot call it directly without a gRPC-Web proxy.
> 
> The operational trade-offs of gRPC are mostly about tooling and debugging.
> 
> Load balancing is harder, because HTTP/2 keeps long-lived connections, so a plain L4 balancer can send all traffic to one backend; we need L7-aware balancing or client-side load balancing.
> 
> Payloads are binary, so we cannot read them in logs or with a browser, and we have to invest in reflection, grpcurl, and good logging interceptors.
> 
> Schema changes need discipline: we keep field numbers stable, never reuse them, and version breaking changes deliberately.
> 
> Deadlines and retries need explicit handling, because a missing deadline can let calls hang across a whole chain of services.
> 
> So our rule is gRPC inside the perimeter for performance and strong contracts, and REST or GraphQL at the edge where reach and caching matter most.

**Luna Answer (Full):**

> The main difference is that gRPC optimizes typed, efficient service communication, REST prioritizes broad HTTP compatibility, and GraphQL lets clients select the data they need.
> 
> With gRPC, we define services and messages in Protocol Buffers, generate client and server code, and send compact messages over HTTP/2, including support for streaming.
> 
> With REST, we expose resources through standard HTTP methods and typically use JSON, which makes the API straightforward to inspect, cache, and consume across many languages and tools.
> 
> With GraphQL, we expose a schema and clients request specific fields, which can reduce over-fetching but adds complexity around query cost, caching, and authorization.
> 
> For internal calls, we would often choose gRPC when teams need strong contracts, efficient communication, or streaming, and REST when simplicity and easy debugging matter more.
> 
> For public APIs, REST is broadly accessible, while GraphQL fits clients with varied data needs; gRPC can work publicly, but requires compatible clients or a translation layer.
> 
> Operationally, gRPC needs good support for protobuf versioning, deadlines, health checks, load balancing, and observability, and its binary traffic can be less convenient to inspect or troubleshoot than JSON.
> 
> ```go
> package main
> 
> import (
> 	"encoding/json"
> 	"net/http"
> )
> 
> func main() {
> 	http.HandleFunc("/items", func(w http.ResponseWriter, r *http.Request) {
> 		w.Header().Set("Content-Type", "application/json")
> 		_ = json.NewEncoder(w).Encode([]string{"item-1", "item-2"})
> 	})
> 	_ = http.ListenAndServe(":8080", nil)
> }
> ```

### 9. Q099 (Security and Performance / Performance Troubleshooting) — Margin: Haiku +3.95

**Question:** How would you investigate and isolate the bottleneck when an API's p99 latency jumps from 120ms to 4 seconds in production while application CPU stays under 25%?

- **Haiku Scores:** Total **83.80/100** — Acc 9.1, Comp 8.4, Prac 8.8, Ex/Code 7.6, Depth 8.6, Prod 8.7, Speak 7.8, Struct 8.7, Len 5.5
- **Luna Scores:** Total **79.85/100** — Acc 9.0, Comp 7.7, Prac 7.8, Ex/Code 5.9, Depth 7.3, Prod 7.6, Speak 8.7, Struct 8.6, Len 9.6
- **Why Haiku Performed Better:** Both answers are technically sound, but Haiku (blind A) offers deeper, more actionable checks for shared-resource contention and a clearer way to verify recovery. Luna (blind B) is easier to deliver within the target and does a better job validating the symptom and comparing healthy with slow traces, but its percentile code does not demonstrate request-level attribution. Haiku (blind A)'s main interview trade-off is length; Luna (blind B) uses its shorter format well but leaves mitigation and post-change verification underspecified.

**Haiku Answer (Full):**

> We would start by splitting the request path into stages, because a p99 jump with low CPU usually means requests are waiting, not computing.
> 
> First, we check whether the latency is in our service or upstream. We look at per-span timing in tracing, comparing time spent in our handler against time spent in each downstream call, database query, cache lookup, and queue.
> 
> Second, we look for waiting on shared resources. Low CPU with high latency usually points at thread pool or connection pool exhaustion, lock contention, or a rate limiter. We check active and queued requests, pool wait times, and whether the event loop is blocked.
> 
> Third, we check the database and external dependencies. A slow query plan, a lock wait, replica lag, or a dependency that started retrying can add seconds while our CPU stays idle. We compare query latency percentiles before and after the jump.
> 
> Fourth, we look at the tail specifically. Since it is p99 and not the average, we filter for slow requests and see whether they share a trait, such as one endpoint, one tenant, one payload size, or one pod. A single bad instance or a GC pause on one node can drive the tail while the fleet average looks fine.
> 
> Finally, we check what changed. We look at recent deploys, config changes, traffic shape, and any dependency incidents around the time the jump started. Once we find the slow stage, we confirm it by reproducing it or by rolling back the suspect change and watching p99 recover.

**Luna Answer (Full):**

> I would first verify that the p99 increase is real and identify which endpoints, regions, and versions are affected, then compare the latency distribution before and after the jump.  
> With CPU below 25 percent, I would look for time spent waiting rather than assume the application is compute-bound.  
> I would inspect distributed traces for slow requests and break their time down across application handling and downstream calls.  
> Then I would check the slowest dependency and its queues, connection pools, locks, retries, and timeouts, correlating those signals with traffic and deployment changes.  
> I would compare slow traces with healthy ones to isolate where the extra time begins, then validate the suspected cause against the same p99 window before choosing a mitigation.  
> This small example shows how I would compare per-stage p99 measurements; production data should be grouped by endpoint and time window.
> 
> ```python
> def percentile_99(values):
>     if not values:
>         raise ValueError("values must not be empty")
>     ordered = sorted(values)
>     index = max(0, (99 * len(ordered) + 99) // 100 - 1)
>     return ordered[index]
> 
> 
> stage_samples_ms = {
>     "application": [20, 22, 25, 28, 31],
>     "database": [30, 35, 42, 180, 3200],
>     "cache": [2, 3, 4, 5, 6],
> }
> 
> for stage, samples in stage_samples_ms.items():
>     print(f"{stage}: p99={percentile_99(samples)} ms")
> ```

### 10. Q072 (SQL and Databases / PostgreSQL Window Functions) — Margin: Haiku +3.75

**Question:** Write a PostgreSQL query to find the top 2 highest-paid employees in each department, properly handling salary ties, and explain why you chose that ranking function.

- **Haiku Scores:** Total **85.00/100** — Acc 9.0, Comp 9.0, Prac 7.5, Ex/Code 9.0, Depth 8.5, Prod 7.0, Speak 8.5, Struct 9.0, Len 9.5
- **Luna Scores:** Total **81.25/100** — Acc 9.0, Comp 7.5, Prac 7.5, Ex/Code 9.5, Depth 7.5, Prod 7.0, Speak 9.0, Struct 9.0, Len 6.5
- **Why Haiku Performed Better:** Haiku (blind A) and Luna (blind B) both correctly return the top two distinct salary tiers when salaries are non-null. Haiku (blind A) offers more interview depth by contrasting ROW_NUMBER and explaining the outer filter, and its spoken length is closer to the target. Luna (blind B) is more concise and makes the practical choice to order tied rows by employee ID without changing their ranks, but its explanation is thin; neither answer discusses nullable salaries or the potential benefit of a matching index.

**Haiku Answer (Full):**

> To find the top two highest-paid employees per department with salary ties handled properly, we would use DENSE_RANK, not ROW_NUMBER, because ROW_NUMBER would arbitrarily cut off employees who share the same salary.
> 
> We partition by department and order by salary descending, so everyone tied at a given salary gets the same rank.
> 
> Then we filter to ranks one and two in an outer query, since window functions cannot be used directly in a WHERE clause.
> 
> I chose DENSE_RANK because it keeps every employee tied for the top two salary values, and it does not leave gaps in the ranking like RANK would.
> 
> ```postgresql
> SELECT department_id, employee_id, employee_name, salary
> FROM (
>     SELECT department_id,
>            employee_id,
>            employee_name,
>            salary,
>            DENSE_RANK() OVER (
>                PARTITION BY department_id
>                ORDER BY salary DESC
>            ) AS salary_rank
>     FROM employees
> ) ranked
> WHERE salary_rank <= 2
> ORDER BY department_id, salary DESC;
> ```

**Luna Answer (Full):**

> In PostgreSQL, I would use `DENSE_RANK` to include every employee tied within the top two distinct salary levels in each department.  
> I partition by department and order salaries from highest to lowest, then keep ranks one and two; unlike `RANK`, `DENSE_RANK` does not skip a rank after a tie.  
> ```postgresql
> WITH ranked_employees AS (
>     SELECT
>         employee_id,
>         department_id,
>         salary,
>         DENSE_RANK() OVER (
>             PARTITION BY department_id
>             ORDER BY salary DESC
>         ) AS salary_rank
>     FROM employees
> )
> SELECT employee_id, department_id, salary
> FROM ranked_employees
> WHERE salary_rank <= 2
> ORDER BY department_id, salary DESC, employee_id;
> ```

## E. Common Performance Issues

- **Both models excellent (>= 88/100):** 3 questions — Q051(L:93.8/H:89.8), Q053(L:92.1/H:88.4), Q089(L:92.2/H:91.2)
- **Both models below senior bar (< 78/100):** 17 questions — Q008(L:56/H:55.3), Q010(L:76.5/H:69.3), Q012(L:77.6/H:52.3), Q014(L:71.2/H:69.2), Q016(L:66.3/H:63.5), Q017(L:75.3/H:74.3), Q020(L:74.6/H:68.4), Q030(L:77.3/H:68.5), Q036(L:63.8/H:67), Q037(L:76.3/H:62.3), Q044(L:68.8/H:51.5), Q061(L:74.4/H:67.5), Q062(L:66.6/H:64.6), Q084(L:77.1/H:66), Q092(L:62/H:60.8), Q094(L:61/H:75.2), Q098(L:69/H:68)
- **Both models missing important technical details (completeness <= 7.5):** 16 questions — Q008(Python), Q012(Django), Q014(Django), Q020(FastAPI), Q024(Java), Q037(C# / .NET), Q038(C# / .NET), Q040(C# / .NET), Q046(ASP.NET Core), Q061(Go), Q062(Go), Q075(SQL and Databases), Q090(Celery), Q092(Kafka), Q097(Security and Performance), Q098(Security and Performance)
- **Length / verbosity issues (over target or length score <= 7.0):** Luna **1** (Q072:49w) | Haiku **48** (Q001:262w, Q002:248w, Q003:222w, Q006:245w, Q009:343w, Q010:254w, Q011:219w, Q012:235w, Q013:228w, Q014:256w)
- **Material technical errors / incorrect code:**
  - **Luna** `Q008` (Python): Catching Exception retries non-transient failures, including programming errors, contrary to the stated selective retry policy.; With max_attempts set to zero or a negative integer, the wrapper silently returns None without calling the wrapped function.
  - **Luna** `Q013` (Django): The staged approach does not make every deploy reversible: dropping the old column discards its stored data, and rolling back to application code that expects the column is unsafe without first restoring the schema and repopulating the data.
  - **Luna** `Q016` (Django): The claim that persistent Django connections undermine PgBouncer pooling misstates transaction-mode behavior: an idle client connection does not pin a PostgreSQL backend after the transaction ends. CONN_MAX_AGE=0 is a configuration choice, not a requirement for backend multiplexing.
  - **Luna** `Q036` (Spring Boot): The custom filter calls verifier.verify without handling token rejection. If the verifier throws for an expired or invalid token, the exception escapes before the downstream ExceptionTranslationFilter can handle it, so the request can produce a server error rather than a bearer 401.
  - **Luna** `Q044` (ASP.NET Core): Parameterless AddAuthentication() registers no handler or default challenge scheme in this example. An unauthenticated request to the RequireAuthorization() endpoint therefore throws when authorization attempts to challenge.
  - **Luna** `Q057` (PHP): The assignment `peakWorkerMemoryMb = 160;` is invalid PHP because the variable lacks a `$` prefix. The example fails to parse.
  - **Luna** `Q092` (Kafka): Calling parameterless commitSync() after each record commits positions advanced by poll(), not just the offset after the completed record. A crash after the first commit can skip unprocessed records from the same poll, including records from other partitions.
  - **Luna** `Q094` (Backend Architecture): Removing obsolete schema once old instances are gone can still break rollback if the old binary remains an eligible rollback target. Destructive cleanup must wait until that version is no longer needed for rollback.; The example labels a rollout safe based only on two schema-acceptance checks. Both can pass while concurrent writes produce data the other version cannot consume or while API and message contracts are incompatible.
  - **Luna** `Q098` (Security and Performance): For an approved HTTPS hostname, is_allowed_target returns True when resolved_ips is empty because all([]) is True, approving the target without validating any destination address.
  - **Haiku** `Q001` (Python): The switch interval is not a fixed time slice for the GIL holder. Under contention, a waiter can request a handoff after a timed wait, but the holder may run longer before checking and acting on that request.
  - **Haiku** `Q004` (Python): Default instance lookup finds the first matching class attribute in MRO order and then checks whether it is a data descriptor. It does not search past a subclass attribute to find a base-class data descriptor.; Declaring __slots__ does not necessarily remove the instance dictionary: a base class can supply one, and a subclass that does not declare slots can acquire one.; Slotted classes do not generally require explicit pickle handling; the standard pickler can serialize ordinary slot state when the class and its values are otherwise picklable.
  - **Haiku** `Q005` (Python): A normal generator return makes next() raise StopIteration, but a StopIteration that escapes the generator body is converted to RuntimeError in modern Python. The unguarded next(reader) on an empty file demonstrates this failure.
  - **Haiku** `Q008` (Python): Catching Exception indiscriminately retries permanent failures and programming errors rather than limiting retries to transient failures.; With max_attempts set to zero or a negative integer, the wrapper silently returns None without calling the wrapped function.; functools.wraps does not change the wrapper's traceback frame name; a traceback can still show wrapper.
  - **Haiku** `Q010` (Python): In async with, the statement awaits the awaitables returned by __aenter__ and __aexit__; the implicit await does not happen inside those methods, and they need not be declared as coroutine functions.
  - **Haiku** `Q012` (Django): On a duplicate idempotency key, the balance update can succeed before the ledger insert hits ON CONFLICT DO NOTHING, committing a second debit without a second ledger entry.; If the conditional update affects zero rows because funds are insufficient, the unconditional insert can still record a debit that never occurred.
  - **Haiku** `Q014` (Django): An exception left unhandled by process_exception does not necessarily become a 500. Django maps exceptions such as Http404 and PermissionDenied to 404 and 403 responses, respectively.
  - **Haiku** `Q016` (Django): Server-side binding is not the control for psycopg automatic statement preparation. Disabling binding is not a general fix for prepared-statement errors; use the driver's preparation setting or compatible PgBouncer configuration as appropriate.; Named prepared statements are not categorically incompatible with transaction pooling: supported PgBouncer versions can track protocol-level named statements when max_prepared_statements is enabled. SQL PREPARE is a separate case.; CONN_MAX_AGE=0 is presented as necessary to avoid retaining pooled connections, but persistent Django connections to PgBouncer do not reserve PostgreSQL backends between transactions.
  - **Haiku** `Q017` (Django): Answer B says bulk operations fire post_save. Django's bulk_create(), bulk_update(), and QuerySet.update() bypass model save() and do not send post_save.
  - **Haiku** `Q019` (FastAPI): The example presented as an async route never registers get_user with FastAPI, so the app will not serve it as an endpoint.
  - **Haiku** `Q020` (FastAPI): User and Order are neither defined nor imported, so the example fails with a NameError when the dependency or route executes.
  - **Haiku** `Q024` (Java): Volatile accesses do not have to go to main memory. The JMM specifies visibility and ordering, not a mandatory physical path that bypasses caches.
  - **Haiku** `Q026` (Java): Fail-fast modification-count checks do not require locking or copying the whole collection. They are best-effort checks that can detect even same-thread structural modifications during iteration.
  - **Haiku** `Q027` (Java): On remount, it is the virtual thread's suspended continuation frames that are restored onto the current carrier stack, not the carrier's own frames that are copied back.
  - **Haiku** `Q030` (Java): Claims deadlocks are explicit in thread dumps without limiting that guarantee to JVM-detectable lock cycles; a missing deadlock report does not rule out an application-level deadlock.; Treats a hot GC thread alone as sufficient to diagnose GC thrashing; normal collection can also use substantial CPU, so sustained GC cost and ineffective reclamation must be corroborated.
  - **Haiku** `Q034` (Spring Boot): OSIV keeps the persistence context open, but it does not mean each request holds a pooled JDBC connection for the whole request or beyond its service transaction. Checkout and release depend on database access, transaction boundaries, and connection handling; pool exhaustion is a possible outcome, not a necessary consequence.
  - **Haiku** `Q036` (Spring Boot): The shown configuration does not install a bearer authentication entry point. With no other entry point configured, Spring Security can use its default Http403ForbiddenEntryPoint and return 403 for a protected request without valid authentication, rather than the promised 401. Authenticated access denial is handled separately by an AccessDeniedHandler.
  - **Haiku** `Q037` (C# / .NET): Describes registering the continuation before saving the resume state. The generated code stores the resume state and awaiter before registering, because the continuation may run before registration returns.; Claims a Task allocation plus a separate state-machine box when boxing is needed. Synchronous completion can reuse a cached task, and modern .NET can use a single task-backed state-machine box on suspension.; Describes the generic ValueTask used in the example as wrapping only a result or Task, omitting IValueTaskSource<T>, the backing form central to the single-consumption hazard it discusses.; Says a ValueTask must be awaited exactly once or converted with AsTask. The general rule is at most one consumption, and a completed ValueTask can also be consumed once through GetResult.
  - **Haiku** `Q039` (C# / .NET): The prose instructs callers to use Span() on Memory<T>. The API is the .Span property; Span() does not compile. The code block uses the property correctly.
  - **Haiku** `Q040` (C# / .NET): Returning an EF Core query as IEnumerable<T> does not execute or fully materialize it. Later Enumerable operators can run client-side as rows are streamed; client-side Take may stop iteration early even though it does not add a SQL row limit.
  - **Haiku** `Q041` (C# / .NET): SafeHandle does not provide fallback finalization without cost: the owning wrapper can avoid being finalizable, but the SafeHandle itself still incurs finalization overhead if it reaches finalization undisposed.
  - **Haiku** `Q042` (C# / .NET): Using the GetOrAdd overload that accepts a precomputed value does not by itself deduplicate expensive work. If racing callers each compute a value before calling GetOrAdd, that work has already been duplicated.
  - **Haiku** `Q043` (ASP.NET Core): For direct constructor injection into a singleton, disabling scope validation causes the built-in container to resolve the scoped DbContext from the root scope, effectively promoting it to root lifetime. It is not a request-owned context that the singleton retains after request disposal.
  - **Haiku** `Q044` (ASP.NET Core): Authorization before routing does not generally cause endpoint authorization metadata to be silently ignored: endpoint execution can throw when authorization metadata is present and authorization middleware did not run with the endpoint selected.; Authentication after authorization does not imply that all requests are rejected: an authorization policy can authenticate its explicitly configured schemes, and not every request requires an authenticated user.; Setting X-Elapsed-Ms after awaiting downstream middleware can throw if the response has already started and its headers are read-only.
  - **Haiku** `Q046` (ASP.NET Core): A static HttpClient does not necessarily keep connections indefinitely or wait for them to break before resolving DNS again. New connections can resolve DNS after idle eviction or when a configured PooledConnectionLifetime expires.; The default two-minute HandlerLifetime does not guarantee that DNS changes are picked up within two minutes. Existing clients can keep using the old handler; expiration allows a subsequent CreateClient call to get a new handler.
  - **Haiku** `Q048` (ASP.NET Core): The historical default was that an unhandled ExecuteAsync exception could leave the worker stopped while the host continued running, often without a log. Logging the exception and initiating host shutdown by default was introduced in .NET 6.; The token passed to StopAsync represents the shutdown deadline, not the initial stop signal for the loop. BackgroundService cancels the separate ExecuteAsync stopping token when StopAsync begins.; ShutdownTimeout does not forcibly kill in-flight operations. It bounds the host's graceful wait; work that ignores cancellation may still be running when that wait ends.
  - **Haiku** `Q056` (Node.js): Transferable ArrayBuffers move ownership and detach the sender's buffer; message ports carry messages. Neither provides concurrent access to shared memory, which is what SharedArrayBuffer enables.
  - **Haiku** `Q058` (PHP): Low idle CPU means the CPU is busy; it does not establish that PHP workers are waiting on downstream I/O.; Moving sessions to Redis does not inherently resolve session serialization. Redis-backed session locking depends on the handler and configuration; disabling locking can expose concurrent session writes to races.
  - **Haiku** `Q059` (PHP): The strict-types explanation conflates argument and return enforcement: scalar argument coercion is governed by the calling file, while scalar return coercion is governed by the file defining the function. Declaring strict types in the callee does not prevent a weak caller from passing a coercible scalar.
  - **Haiku** `Q061` (Go): It presents P handoff as immediate for every blocking syscall. On the ordinary syscall-entry path, the P enters syscall state and may later be retaken by sysmon; immediate handoff is used on the explicitly blocking entry path.
  - **Haiku** `Q062` (Go): Go select does not guarantee that the first case to become ready wins. If multiple cases can proceed when selection is made, Go chooses among them pseudo-randomly, so cancellation does not have priority over a ready send.
  - **Haiku** `Q063` (Go): A full slice expression limits capacity and prevents a subsequent nonempty append from overwriting the parent's elements, but the capped subslice still references the original allocation and does not fix memory retention.
  - **Haiku** `Q066` (C / C++): Returning an eligible by-value parameter with std::move does not disable the implicit move; it explicitly requests rvalue treatment, and parameters are not eligible for NRVO. An ordinary member returned by name is not implicitly moved in the first place.; Moving a resource-owning object does not generally guarantee that the source becomes empty or that no bytes are copied. For example, moving a small-string-optimized std::string can copy inline characters rather than hand over a heap buffer.
  - **Haiku** `Q067` (C / C++): The unqualified claim that sanitizers catch these bugs at the exact access even without reproduction overstates their guarantees. A run that does not exercise the invalid access or expose the relevant conflicting accesses can produce no report.
  - **Haiku** `Q068` (SQL and Databases): The claim that efficient use requires a leading-prefix filter is too absolute: PostgreSQL 18 can use B-tree skip scan to search on later columns when the omitted leading columns have sufficiently few distinct values.
  - **Haiku** `Q069` (SQL and Databases): The stated visibility rule incorrectly implies a transaction cannot see its own prior uncommitted writes and does not account for its own prior deletes; PostgreSQL uses current-transaction and command-ID rules for these cases.; A long-running transaction does not necessarily retain a snapshot or pin xmin at transaction start. Under READ COMMITTED, statement snapshots are normally released after each statement, and an idle transaction need not retain a snapshot.; It is false that everything written after the pinned horizon cannot be vacuumed. The horizon limits removal of tuple versions that are not yet globally removable; VACUUM can still reclaim eligible older dead tuples and perform other maintenance.
  - **Haiku** `Q070` (SQL and Databases): The claim that Serializable is required to prevent write skew is incorrect: a correctly designed locking protocol that serializes the invariant check and update can also prevent it.; The SQL reads a count but unconditionally takes Alice off call. It can therefore leave zero doctors on call even in a serial execution; Serializable cannot enforce a rule the transaction never checks.
  - **Haiku** `Q073` (SQL and Databases): A deep OFFSET does not necessarily sort the skipped rows. PostgreSQL can use an index that supplies the requested order and skip through the ordered results without a separate sort.
  - **Haiku** `Q074` (SQL and Databases): A deadlock rollback undoes database changes in the victim transaction, but does not undo external side effects. The victim's application work is not automatically safe to rerun.
  - **Haiku** `Q075` (SQL and Databases): HikariCP caps connections per pool, not per service across replicas or across the database. Multiple application instances or pools can still collectively overwhelm PostgreSQL, so the claim that the database never sees the flood is not valid.
  - **Haiku** `Q078` (OOP and Design Patterns): A Java subclass does not inherit every method and field of its parent; private members, for example, are not inherited.; Testing a leaf class does not require separately constructing or mocking its ancestors. Creating the leaf runs superclass initialization on the same object; setup becomes harder when that initialization brings dependencies or side effects.
  - **Haiku** `Q080` (OOP and Design Patterns): Answer B incorrectly presents state-owned successor construction as the norm and limits State factories to configuration-driven transitions or numerous state classes. The context can own transitions, and a factory can select or restore a state independently of how transitions are defined.
  - **Haiku** `Q081` (OOP and Design Patterns): Claims constructor injection guarantees that missing registrations fail at startup. With the built-in .NET container, this depends on validation settings and coverage or on eager resolution; otherwise failures can occur on first resolution.; Claims the object graph is built once at the composition root. Centralized registration does not imply one-time construction: ASP.NET Core generally resolves services on demand, with instance reuse governed by lifetime.
  - **Haiku** `Q082` (OOP and Design Patterns): The transaction advice implies that adding an explicit Unit of Work can make changes across services commit or roll back together. A wrapper alone cannot provide cross-service atomicity; that requires an actual distributed transaction mechanism, or a workflow with different consistency guarantees.
  - **Haiku** `Q083` (REST APIs): The example stores and retrieves payment records by the client-supplied key alone. Two accounts using the same key and request body can cause one account to receive the other's stored payment response instead of creating its own payment.
  - **Haiku** `Q084` (REST APIs): The write handler checks the current ETag and mutates shared state separately. Two writers can both pass the check before either write becomes visible, defeating lost-update protection.
  - **Haiku** `Q088` (Redis): Keeping separate RDB snapshots alongside enabled AOF does not by itself speed up normal Redis restarts. Redis uses AOF for recovery when both modes are enabled; restoring a separate RDB backup is a different recovery path.
  - **Haiku** `Q090` (Celery): Late acknowledgment alone does not ensure redelivery after a worker-child crash or kill: Celery normally acknowledges on pool-child loss unless task_reject_on_worker_lost is enabled.
  - **Haiku** `Q091` (RabbitMQ): Holding a delivery until it is acknowledged enables redelivery after consumer failure; it does not itself make the message durable across broker restarts. Restart survival requires appropriate durable topology and persistent messages.
  - **Haiku** `Q092` (Kafka): The DLT send is asynchronous and its result is ignored. The source offset can be committed even if the DLT write later fails, losing the failed record.; In the context of database writes or downstream calls, the exactly-once prescription implies that an ordinary Kafka transaction can atomically include those external effects and the Kafka offset commit. Kafka transactions do not enlist arbitrary external systems.
  - **Haiku** `Q093` (Backend Architecture): Putting INCR and EXPIRE in one network round trip does not by itself make the operations atomic or make a separate admission check atomic.; The Python example reads and checks both counters before executing the pipeline. Concurrent callers can pass the check against the same counts and all admit requests, even if the pipeline executes as a transaction.
  - **Haiku** `Q094` (Backend Architecture): A rolling rollback is not guaranteed to take as long as the original rollout. It can be much shorter if the rollout is halted early and only a small fraction of instances need to be reverted.
  - **Haiku** `Q096` (Backend Architecture): Rejecting redirects to private or link-local addresses does not prevent SSRF: the initial configured URL can itself resolve to a prohibited address, and HTTPS does not make that destination safe.
  - **Haiku** `Q097` (Security and Performance): Separate lookup, mark-used, and insert operations let concurrent requests both accept the same refresh token and issue replacements; a failure after marking it used can also leave the session without a replacement.; The shown flow checks only existence and prior use before issuing credentials; it has no explicit expiration or family-revocation guard, and no store contract establishes that those checks happen elsewhere.
  - **Haiku** `Q098` (Security and Performance): The blanket claim that the server still processes the request under CORS is false for browser requests that require and fail preflight: the browser does not send the actual request.
  - **Haiku** `Q100` (Security and Performance): Presents a versioned Redis key as a sufficient alternative to reading the source for exact account balances. Versioned keys distinguish versions but do not tell a reader which version is current without an authoritative freshness check or equivalent coordination.
- **Speakability advantage (>= 1.0 pt gap on speakability):** Luna sounded noticeably more natural on **46** questions (Q001, Q002, Q003, Q005, Q006, Q008, Q009, Q010); Haiku sounded noticeably more natural on **0** questions (none).
- **Flagged for manual verification (61 questions):** Q001[haiku-material-error]; Q004[haiku-material-error]; Q005[haiku-material-error]; Q008[luna-material-error,haiku-material-error]; Q010[haiku-material-error]; Q012[haiku-material-error]; Q013[luna-material-error]; Q014[haiku-accuracy-override-applied,haiku-material-error]; Q016[luna-material-error,haiku-material-error,haiku-fabrication-check]; Q017[haiku-material-error]; Q019[haiku-material-error]; Q020[haiku-material-error]; Q024[haiku-material-error]; Q026[haiku-material-error]; Q027[haiku-material-error]

## F. Overall Strengths and Weaknesses

### Luna (`gpt-6-luna`)
- **Highest-scoring criteria:** Appropriate answer length (9.3), Structure and clarity (9.0)
- **Lowest-scoring criteria:** Examples and code quality (7.1), Internal working & technical depth (7.6)
- **Criteria where Luna outperforms Haiku (>= +0.15):** Technical accuracy (+2.08), Production-level understanding (+0.19), Speakability & natural communication (+0.87), Structure and clarity (+0.44), Appropriate answer length (+2.28)
- **Operational profile:** avg latency 3871ms (TTFT 2051ms), avg 417 output tokens, 99/100 within spoken length target.

### Haiku (`claude-haiku-5-5`)
- **Highest-scoring criteria:** Structure and clarity (8.6), Answer completeness (8.1)
- **Lowest-scoring criteria:** Technical accuracy (6.7), Appropriate answer length (7.0)
- **Criteria where Haiku outperforms Luna (>= +0.15):** Answer completeness (+0.15), Examples and code quality (+0.27), Internal working & technical depth (+0.20)
- **Operational profile:** avg latency 3350ms (TTFT 596ms), avg 550 output tokens, 62/100 within spoken length target.

## G. Token Usage, Latency, Reliability, and Cost Comparison

| Metric | Luna (`gpt-6-luna`) | Haiku (`claude-haiku-5-5`) |
|---|---:|---:|
| Average input tokens / question | 2,243 | 3,679 |
| Average output tokens / question | 417 | 550 |
| Average total tokens / question | 2,659 | 4,229 |
| Total input tokens (100 Qs) | 224,269 | 367,931 |
| Total output tokens (100 Qs) | 41,659 | 54,980 |
| Total tokens (100 Qs) | 265,928 | 422,911 |
| Average TTFT (ms) | 2051 | 596 |
| Average total latency (ms) | 3871 | 3350 |
| p50 / p95 latency (ms) | 3808 / 5779 | 3375 / 4294 |
| API errors (unresolved) | 0 | 0 |
| Total retries needed | 0 | 0 |
| Total estimated API cost | Unavailable (pricing not configured) | Unavailable (pricing not configured) |
| Estimated cost per 100 questions | Unavailable (pricing not configured) | Unavailable (pricing not configured) |
| Quality score per $1 (per 100 Qs) | Unavailable (pricing not configured) | Unavailable (pricing not configured) |

*Pricing note: Model unit pricing is not configured in this repository or `.env`, so currency costs are marked unavailable rather than guessed. To compute exact USD costs on the same saved results, set `LUNA_INPUT_USD_PER_1M`, `LUNA_OUTPUT_USD_PER_1M`, `HAIKU_INPUT_USD_PER_1M`, and `HAIKU_OUTPUT_USD_PER_1M` and re-run `report`.*

## H. Final Production Recommendation (Evidence-Based)

1. **Best overall technical interview answers:** **Luna** (81.52 vs 75.45, +6.07) — statistically and practically meaningful difference (paired *t* = 7.32, Cohen's *d* = 0.73).
2. **Better technical accuracy (20%):** **Luna** (8.78 vs 6.71, +2.08) (material errors: Luna 9, Haiku 56).
3. **Better practical engineering experience (15%):** Virtually tied (Luna 7.73 vs Haiku 7.65, diff +0.08).
4. **Better real-world examples:** Evaluated jointly with code quality — **Haiku** (7.42 vs 7.14, +0.27), and production understanding — **Luna** (7.65 vs 7.46, +0.19).
5. **Better code examples:** Across code-required/helpful questions (83 Qs with code), Luna avg code/example score = 7.00 vs Haiku = 7.27.
6. **Explains internal working more effectively (10%):** **Haiku** (7.82 vs 7.63, +0.20).
7. **More natural and speakable answers (10%):** **Luna** (8.90 vs 8.03, +0.87).
8. **Best balance between answer quality and length (5%):** **Luna** (9.29 vs 7.01, +2.28) (Luna within target 99/100, avg 152 words; Haiku within target 62/100, avg 242 words).
9. **Better for senior-level complex questions (internal working, production issues, architecture — 59 Qs):** **Luna** (80.70 vs 74.73, +5.97).
10. **Better quality relative to API cost:** Currency pricing is not configured in the repo; comparing token consumption instead, Luna used 265,928 total tokens (417 avg output tokens/Q) vs Haiku's 422,911 total tokens (550 avg output tokens/Q).
11. **Recommended default for Technical Screening in Crackjob:** **Luna (`gpt-6-luna`)** is recommended as the default Technical Screening model (81.52 vs 75.45, 80 wins vs 20, t=7.32, d=0.73).

## I. Per-Question Summary Table (All 100 Questions)

| ID | Sub-Category | Type | Luna | Haiku | Diff | Winner | Conf | L Words | H Words | L ms | H ms | Flags |
|---|---|---|---:|---:|---:|---|---|---:|---:|---:|---:|---|
| Q001 | Python | `internal_working` | 81.0 | 77.5 | +3.5 | Luna | high | 128 | 262 | 3224 | 3115 | haiku-material-error |
| Q002 | Python | `internal_working` | 88.8 | 79.3 | +9.5 | Luna | high | 145 | 248 | 3457 | 3519 | - |
| Q003 | Python | `production_issue` | 87.0 | 79.7 | +7.3 | Luna | high | 128 | 222 | 6592 | 3626 | - |
| Q004 | Python | `internal_working` | 88.0 | 73.2 | +14.8 | Luna | high | 182 | 290 | 4589 | 3713 | haiku-material-error |
| Q005 | Python | `conceptual` | 81.3 | 70.3 | +10.9 | Luna | high | 96 | 190 | 3808 | 3123 | haiku-material-error |
| Q006 | Python | `simple_technical` | 87.8 | 88.8 | -1.1 | Haiku | high | 92 | 245 | 2962 | 2890 | - |
| Q007 | Python | `scenario_based` | 89.3 | 79.3 | +10.0 | Luna | high | 140 | 195 | 2324 | 2327 | - |
| Q008 | Python | `conceptual` | 56.0 | 55.3 | +0.8 | Luna | high | 83 | 175 | 3146 | 2763 | luna-material-error, haiku-material-error |
| Q009 | Python | `production_issue` | 86.3 | 84.2 | +2.1 | Luna | high | 167 | 343 | 4763 | 4005 | - |
| Q010 | Python | `conceptual` | 76.5 | 69.3 | +7.3 | Luna | high | 121 | 254 | 3570 | 3145 | haiku-material-error |
| Q011 | Django | `production_issue` | 83.9 | 80.6 | +3.3 | Luna | high | 149 | 219 | 3299 | 3523 | - |
| Q012 | Django | `scenario_based` | 77.6 | 52.3 | +25.4 | Luna | high | 130 | 235 | 3819 | 4271 | haiku-material-error |
| Q013 | Django | `production_issue` | 75.8 | 86.3 | -10.6 | Haiku | high | 154 | 228 | 2826 | 2789 | luna-material-error |
| Q014 | Django | `internal_working` | 71.2 | 69.2 | +2.0 | Luna | high | 138 | 256 | 4302 | 3445 | haiku-accuracy-override-applied, haiku-material-error |
| Q015 | Django | `conceptual` | 81.0 | 82.3 | -1.4 | Haiku | high | 142 | 165 | 2602 | 2439 | - |
| Q016 | Django | `production_issue` | 66.3 | 63.5 | +2.8 | Luna | high | 120 | 212 | 5286 | 3110 | luna-material-error, haiku-material-error, haiku-fabrication-check |
| Q017 | Django | `scenario_based` | 75.3 | 74.3 | +1.0 | Luna | high | 130 | 195 | 2906 | 2612 | haiku-material-error |
| Q018 | Django | `scenario_based` | 85.7 | 81.5 | +4.2 | Luna | high | 170 | 276 | 3248 | 3027 | - |
| Q019 | FastAPI | `internal_working` | 84.0 | 71.8 | +12.3 | Luna | high | 134 | 177 | 3819 | 2594 | haiku-material-error |
| Q020 | FastAPI | `internal_working` | 74.5 | 68.3 | +6.2 | Luna | high | 109 | 182 | 4828 | 2734 | haiku-material-error |
| Q021 | FastAPI | `conceptual` | 86.8 | 85.3 | +1.4 | Luna | high | 152 | 275 | 3702 | 3393 | - |
| Q022 | FastAPI | `scenario_based` | 83.9 | 80.9 | +3.0 | Luna | high | 199 | 243 | 4484 | 4238 | - |
| Q023 | FastAPI | `production_issue` | 83.3 | 81.5 | +1.8 | Luna | high | 148 | 186 | 3323 | 3676 | - |
| Q024 | Java | `internal_working` | 79.0 | 71.3 | +7.8 | Luna | high | 184 | 319 | 4079 | 4092 | haiku-material-error |
| Q025 | Java | `production_issue` | 81.1 | 75.5 | +5.6 | Luna | high | 180 | 307 | 4917 | 5035 | - |
| Q026 | Java | `internal_working` | 81.8 | 70.0 | +11.8 | Luna | high | 142 | 278 | 3551 | 3696 | haiku-material-error |
| Q027 | Java | `scenario_based` | 78.7 | 73.1 | +5.5 | Luna | high | 184 | 280 | 4422 | 3613 | haiku-material-error |
| Q028 | Java | `scenario_based` | 81.9 | 83.5 | -1.6 | Haiku | high | 157 | 286 | 4279 | 3732 | - |
| Q029 | Java | `simple_technical` | 85.5 | 83.6 | +1.9 | Luna | high | 114 | 213 | 3707 | 3170 | - |
| Q030 | Java | `production_issue` | 77.3 | 68.5 | +8.8 | Luna | high | 167 | 253 | 4852 | 3121 | haiku-material-error |
| Q031 | Java | `internal_working` | 89.0 | 86.3 | +2.8 | Luna | high | 184 | 305 | 3815 | 3718 | - |
| Q032 | Spring Boot | `internal_working` | 79.0 | 77.6 | +1.4 | Luna | high | 134 | 199 | 3168 | 2790 | - |
| Q033 | Spring Boot | `conceptual` | 89.7 | 86.3 | +3.4 | Luna | high | 134 | 198 | 1858 | 2487 | - |
| Q034 | Spring Boot | `production_issue` | 84.5 | 75.1 | +9.3 | Luna | high | 104 | 143 | 1901 | 2580 | haiku-material-error |
| Q035 | Spring Boot | `internal_working` | 81.9 | 78.2 | +3.7 | Luna | high | 174 | 293 | 3623 | 3823 | - |
| Q036 | Spring Boot | `architecture` | 63.8 | 67.0 | -3.3 | Haiku | high | 130 | 243 | 4469 | 3637 | luna-material-error, haiku-material-error |
| Q037 | C# / .NET | `internal_working` | 76.3 | 62.3 | +14.0 | Luna | high | 172 | 311 | 4572 | 3966 | haiku-material-error |
| Q038 | C# / .NET | `internal_working` | 79.5 | 73.7 | +5.9 | Luna | high | 137 | 201 | 5118 | 2994 | - |
| Q039 | C# / .NET | `conceptual` | 82.8 | 76.3 | +6.5 | Luna | high | 142 | 287 | 4196 | 3685 | haiku-material-error |
| Q040 | C# / .NET | `production_issue` | 82.0 | 67.0 | +15.0 | Luna | high | 166 | 228 | 3733 | 2908 | haiku-material-error |
| Q041 | C# / .NET | `conceptual` | 85.7 | 77.0 | +8.7 | Luna | high | 152 | 228 | 3114 | 3656 | haiku-material-error |
| Q042 | C# / .NET | `scenario_based` | 80.8 | 71.5 | +9.3 | Luna | high | 134 | 210 | 4672 | 4307 | haiku-material-error |
| Q043 | ASP.NET Core | `production_issue` | 82.8 | 69.8 | +13.0 | Luna | high | 115 | 198 | 4506 | 3005 | haiku-material-error |
| Q044 | ASP.NET Core | `internal_working` | 68.8 | 51.5 | +17.3 | Luna | high | 130 | 247 | 4215 | 3767 | luna-material-error, haiku-material-error |
| Q045 | ASP.NET Core | `production_issue` | 87.0 | 88.8 | -1.8 | Haiku | high | 166 | 226 | 5099 | 3408 | - |
| Q046 | ASP.NET Core | `production_issue` | 83.0 | 62.5 | +20.5 | Luna | high | 113 | 182 | 3853 | 2816 | haiku-material-error |
| Q047 | ASP.NET Core | `scenario_based` | 85.6 | 81.0 | +4.7 | Luna | high | 210 | 282 | 2755 | 3818 | - |
| Q048 | ASP.NET Core | `scenario_based` | 87.8 | 59.8 | +28.0 | Luna | high | 159 | 237 | 3139 | 3059 | haiku-material-error |
| Q049 | JavaScript | `internal_working` | 77.6 | 87.4 | -9.8 | Haiku | high | 157 | 244 | 3955 | 3923 | - |
| Q050 | JavaScript | `internal_working` | 86.6 | 84.1 | +2.5 | Luna | high | 101 | 194 | 4331 | 2917 | - |
| Q051 | TypeScript | `conceptual` | 93.8 | 89.8 | +4.0 | Luna | high | 117 | 170 | 3515 | 2999 | - |
| Q052 | TypeScript | `simple_technical` | 86.5 | 92.3 | -5.8 | Haiku | high | 151 | 226 | 4015 | 3274 | - |
| Q053 | TypeScript | `conceptual` | 92.0 | 88.3 | +3.7 | Luna | high | 155 | 205 | 3474 | 2814 | - |
| Q054 | Node.js | `internal_working` | 79.5 | 84.5 | -5.0 | Haiku | high | 185 | 254 | 4180 | 4211 | - |
| Q055 | Node.js | `production_issue` | 82.7 | 77.6 | +5.1 | Luna | high | 117 | 241 | 3543 | 4145 | - |
| Q056 | Node.js | `scenario_based` | 83.3 | 74.8 | +8.5 | Luna | high | 150 | 261 | 2102 | 3334 | haiku-material-error, haiku-fabrication-check |
| Q057 | PHP | `internal_working` | 67.0 | 79.9 | -12.8 | Haiku | high | 143 | 255 | 3712 | 3631 | luna-material-error |
| Q058 | PHP | `production_issue` | 83.5 | 59.0 | +24.5 | Luna | high | 191 | 341 | 3641 | 3758 | haiku-material-error |
| Q059 | PHP | `conceptual` | 84.2 | 74.8 | +9.4 | Luna | high | 152 | 234 | 2760 | 3241 | haiku-material-error |
| Q060 | PHP | `scenario_based` | 83.8 | 85.1 | -1.3 | Haiku | high | 140 | 199 | 3896 | 3542 | - |
| Q061 | Go | `internal_working` | 74.3 | 67.5 | +6.8 | Luna | high | 184 | 323 | 3588 | 3490 | haiku-material-error |
| Q062 | Go | `production_issue` | 66.6 | 64.6 | +2.0 | Luna | high | 125 | 251 | 3930 | 2982 | haiku-accuracy-override-applied, haiku-material-error |
| Q063 | Go | `internal_working` | 88.7 | 69.3 | +19.4 | Luna | high | 153 | 265 | 3754 | 3594 | haiku-material-error |
| Q064 | Go | `simple_technical` | 87.8 | 90.0 | -2.3 | Haiku | high | 139 | 141 | 4617 | 3066 | - |
| Q065 | C / C++ | `internal_working` | 86.8 | 85.9 | +0.9 | Luna | high | 207 | 353 | 3203 | 3857 | - |
| Q066 | C / C++ | `conceptual` | 85.7 | 65.6 | +20.1 | Luna | high | 207 | 204 | 3784 | 2894 | haiku-material-error |
| Q067 | C / C++ | `production_issue` | 90.0 | 73.8 | +16.1 | Luna | high | 209 | 260 | 4085 | 3611 | haiku-material-error |
| Q068 | SQL and Databases | `internal_working` | 84.0 | 77.5 | +6.5 | Luna | high | 155 | 183 | 2435 | 2953 | haiku-material-error |
| Q069 | SQL and Databases | `internal_working` | 80.3 | 70.1 | +10.2 | Luna | high | 138 | 241 | 2723 | 2980 | haiku-material-error |
| Q070 | SQL and Databases | `internal_working` | 85.8 | 73.2 | +12.6 | Luna | high | 168 | 232 | 2785 | 3026 | haiku-material-error |
| Q071 | SQL and Databases | `production_issue` | 85.9 | 78.8 | +7.0 | Luna | high | 162 | 235 | 4674 | 3375 | haiku-code-check-fail-vs-high-score |
| Q072 | SQL and Databases | `conceptual` | 81.3 | 85.0 | -3.8 | Haiku | high | 49 | 102 | 3122 | 1945 | - |
| Q073 | SQL and Databases | `scenario_based` | 79.8 | 79.3 | +0.6 | Luna | high | 128 | 185 | 2708 | 2323 | haiku-material-error |
| Q074 | SQL and Databases | `production_issue` | 90.5 | 79.2 | +11.3 | Luna | high | 195 | 193 | 2862 | 2518 | haiku-code-check-fail-vs-high-score, haiku-material-error |
| Q075 | SQL and Databases | `scenario_based` | 82.8 | 73.0 | +9.8 | Luna | high | 136 | 161 | 2017 | 2191 | haiku-material-error |
| Q076 | SQL and Databases | `architecture` | 81.8 | 84.0 | -2.1 | Haiku | high | 142 | 263 | 3015 | 3526 | haiku-code-check-fail-vs-high-score |
| Q077 | SQL and Databases | `conceptual` | 82.3 | 83.3 | -1.0 | Haiku | high | 98 | 124 | 2800 | 1931 | luna-code-check-fail-vs-high-score, haiku-code-check-fail-vs-high-score |
| Q078 | OOP and Design Patterns | `conceptual` | 84.6 | 68.0 | +16.6 | Luna | high | 149 | 252 | 3552 | 4364 | haiku-material-error |
| Q079 | OOP and Design Patterns | `conceptual` | 88.8 | 85.0 | +3.9 | Luna | high | 165 | 238 | 2580 | 3228 | - |
| Q080 | OOP and Design Patterns | `scenario_based` | 86.5 | 72.7 | +13.9 | Luna | high | 158 | 286 | 3876 | 3932 | haiku-material-error |
| Q081 | OOP and Design Patterns | `simple_technical` | 85.5 | 66.9 | +18.6 | Luna | high | 94 | 194 | 3498 | 3563 | haiku-material-error |
| Q082 | OOP and Design Patterns | `scenario_based` | 80.2 | 73.1 | +7.0 | Luna | high | 183 | 284 | 3931 | 3168 | haiku-material-error |
| Q083 | REST APIs | `scenario_based` | 79.2 | 61.8 | +17.4 | Luna | high | 120 | 169 | 4226 | 2477 | haiku-material-error |
| Q084 | REST APIs | `conceptual` | 77.1 | 66.0 | +11.1 | Luna | high | 138 | 265 | 4417 | 3617 | haiku-material-error |
| Q085 | Microservices | `architecture` | 85.6 | 89.0 | -3.4 | Haiku | high | 243 | 297 | 3957 | 3442 | - |
| Q086 | Microservices | `production_issue` | 85.5 | 80.3 | +5.3 | Luna | high | 214 | 289 | 2942 | 3082 | - |
| Q087 | Microservices | `scenario_based` | 77.2 | 82.2 | -5.0 | Haiku | high | 184 | 325 | 5133 | 4294 | - |
| Q088 | Redis | `production_issue` | 84.9 | 78.2 | +6.7 | Luna | high | 189 | 213 | 3706 | 2776 | haiku-material-error |
| Q089 | Redis | `internal_working` | 92.2 | 91.2 | +1.0 | Luna | high | 225 | 287 | 5106 | 4126 | - |
| Q090 | Celery | `production_issue` | 78.4 | 65.7 | +12.7 | Luna | high | 125 | 282 | 4750 | 3234 | haiku-material-error |
| Q091 | RabbitMQ | `internal_working` | 86.5 | 71.7 | +14.8 | Luna | high | 137 | 300 | 3070 | 4061 | haiku-material-error |
| Q092 | Kafka | `internal_working` | 62.0 | 60.8 | +1.3 | Luna | high | 185 | 226 | 8562 | 3052 | luna-material-error, haiku-material-error |
| Q093 | Backend Architecture | `architecture` | 83.3 | 58.0 | +25.3 | Luna | high | 196 | 404 | 7308 | 4560 | haiku-material-error |
| Q094 | Backend Architecture | `architecture` | 61.0 | 75.2 | -14.2 | Haiku | high | 169 | 254 | 3276 | 3950 | luna-material-error, haiku-material-error |
| Q095 | Backend Architecture | `architecture` | 79.3 | 87.2 | -7.9 | Haiku | high | 194 | 336 | 3952 | 4156 | - |
| Q096 | Backend Architecture | `architecture` | 85.3 | 79.7 | +5.7 | Luna | high | 231 | 292 | 4181 | 3561 | haiku-material-error |
| Q097 | Security and Performance | `architecture` | 79.7 | 62.2 | +17.5 | Luna | high | 170 | 252 | 5139 | 3742 | haiku-material-error |
| Q098 | Security and Performance | `scenario_based` | 69.0 | 68.0 | +1.0 | Luna | high | 120 | 214 | 4547 | 3273 | luna-material-error, haiku-material-error |
| Q099 | Security and Performance | `production_issue` | 79.8 | 83.8 | -4.0 | Haiku | high | 141 | 254 | 5779 | 3010 | - |
| Q100 | Security and Performance | `architecture` | 79.8 | 70.3 | +9.6 | Luna | high | 213 | 300 | 5919 | 3316 | haiku-material-error |

## J. How to Re-Run This Benchmark

All benchmark code is isolated under `website/benchmarks/luna-vs-haiku/` and does not modify production code, prompts, or routing.

```powershell
cd website
# 1. Check API key readiness & model configuration (free)
npx --yes tsx benchmarks/luna-vs-haiku/cli.ts check

# 2. Verify dataset distribution (100 Qs) & production prompt routing (free)
npx --yes tsx benchmarks/luna-vs-haiku/cli.ts dry --run v1

# 3. Run all 100 questions on Luna and Haiku (200 calls, resumable)
npx --yes tsx benchmarks/luna-vs-haiku/cli.ts run --run v1 --concurrency 4

# 4. Run blind independent evaluation on all completed pairs (resumable)
npx --yes tsx benchmarks/luna-vs-haiku/cli.ts eval --run v1 --concurrency 4

# 5. Generate JSON, CSV, and Markdown report
npx --yes tsx benchmarks/luna-vs-haiku/cli.ts report --run v1

# Optional: compute exact USD costs by setting pricing env vars before 'report'
# $env:LUNA_INPUT_USD_PER_1M='...'; $env:LUNA_OUTPUT_USD_PER_1M='...'
# $env:HAIKU_INPUT_USD_PER_1M='...'; $env:HAIKU_OUTPUT_USD_PER_1M='...'
```
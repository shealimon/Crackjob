# Comprehensive Technical Interview Benchmark: Luna vs Haiku (2 Questions)

- **Run Name:** `smoke`
- **Generated:** 2026-11-27T04:55:58.102Z
- **Answer Generation Models:** Luna (`gpt-6-luna`) vs Haiku (`claude-haiku-5-5`) — strictly ONLY these two models generated interview answers.
- **Independent Blind Evaluator:** `gpt-6.2-sol` (evaluation only; received anonymized `Answer A` / `Answer B` in a deterministic 50/50 balanced blind order, combined with deterministic length, syntax, and fabrication checks).
- **Target Seniority:** Senior Backend Engineer (10 years / `senior` band).
- **Prompt Fairness & Production Compatibility:** Both models received byte-for-byte identical Crackjob production system prompts (`selectSolveSystemPrompt` + `COMMON_CORE` + `roundPromptFor` + `responseModeBlock`), identical user prompts (`assembleSolveUserText` including `technical_screening` / `sql_database` mandatory rules, dynamic `THIS-TURN ANSWER LENGTH`, `DIRECT-ANSWER ILLUSTRATIVE EXAMPLE`, language & PostgreSQL settings), and identical output token ceiling (`2400`). Divergent per-model prompt adapters (`MODEL_ADAPTERS.luna` vs `MODEL_ADAPTERS.haiku`) and Haiku's production `modelOutputTokenBudget` cap were neutralized so neither model was advantaged or truncated artificially. Provider-mandatory API flags matched production (`reasoning_effort: "low"` for Luna technical tasks; `thinking: { type: "disabled" }` for Haiku; provider-default temperature for both).
- **Execution Completeness:** **2/2** paired questions completed and evaluated (**2** Luna ok, **2** Haiku ok, **0** incomplete).

## A. Overall Performance

| Metric | Luna (`gpt-6-luna`) | Haiku (`claude-haiku-5-5`) | Delta (Luna - Haiku) |
|---|---:|---:|---:|
| Questions tested (paired complete) | 2 | 2 | 0 |
| **Average overall score (0–100)** | **80.40** | **77.63** | **+2.78** |
| Technical accuracy (20%, 0–10) | 9.15 | 6.25 | +2.90 |
| Answer completeness (15%, 0–10) | 8.05 | 8.80 | -0.75 |
| Practical real-world experience (15%, 0–10) | 7.00 | 7.45 | -0.45 |
| Examples and code quality (10%, 0–10) | 8.30 | 8.75 | -0.45 |
| Internal working & technical depth (10%, 0–10) | 6.95 | 8.00 | -1.05 |
| Production-level understanding (10%, 0–10) | 7.10 | 7.25 | -0.15 |
| Speakability & natural communication (10%, 0–10) | 8.65 | 8.50 | +0.15 |
| Structure and clarity (5%, 0–10) | 9.05 | 9.00 | +0.05 |
| Appropriate answer length (5%, 0–10) | 8.00 | 7.50 | +0.50 |
| Average latency (ms) | 3411 | 2503 | 909 |
| Median / p95 latency (ms) | 3453 / 3453 | 2768 / 2768 | - |
| Average TTFT (ms) | 2265 | 567 | 1699 |
| Total token usage (in + out) | 5,236 | 8,187 | -2,951 |
| Total API cost | Unavailable (pricing not configured) | Unavailable (pricing not configured) | - |
| **Overall wins (Ties: 0)** | **1** | **1** | **+0** |

**Statistical summary (paired Luna − Haiku across 2 questions):** mean difference = **+2.78** points (SD = 10.29), paired *t* = **0.38**, Cohen's *d* = **0.27**.
- Spoken length: Luna avg **104** spoken words (1/2 within target; 0 over; 1 under) vs Haiku avg **186** spoken words (1/2 within target; 1 over; 0 under).
- Material technical errors flagged: Luna **0** questions vs Haiku **1** questions.
- Fabricated personal experience flagged: Luna **0** vs Haiku **0**.

## B. Language-wise and Category-wise Comparison

### By Fine-Grained Technology / Sub-Category (Section 10 Coverage)

*Note: Categories with fewer than 3 questions are marked `Insufficient sample (n<3)` rather than forcing a technology-specific winner.*

| Technology / Category | Qs | Luna Avg | Haiku Avg | Diff (L−H) | Winner | Luna Key Strengths | Haiku Key Strengths |
|---|---:|---:|---:|---:|---|---|---|
| Python | 1 | 80.15 | 70.10 | +10.05 | Insufficient sample (n<3) | Appropriate answer length (9.5), Technical accuracy (9.0) | Structure and clarity (8.8), Answer completeness (8.5) |
| SQL and Databases | 1 | 80.65 | 85.15 | -4.50 | Insufficient sample (n<3) | Technical accuracy (9.3), Structure and clarity (9.1) | Appropriate answer length (9.5), Structure and clarity (9.2) |

### By Top-Level Category (Section 3 Distribution — 100 Questions)

| Top-Level Category | Qs | Luna Avg | Haiku Avg | Diff (L−H) | Luna Wins | Haiku Wins | Ties | Winner | Key Weaknesses (Luna vs Haiku) |
|---|---:|---:|---:|---:|---:|---:|---:|---|---|
| Python | 1 | 80.15 | 70.10 | +10.05 | 1 | 0 | 0 | Insufficient sample (n<3) | L: Internal working & technical depth (6.4), Practical real-world experience (7.2) \| H: Technical accuracy (3.5), Appropriate answer length (5.5) |
| SQL and Database Concepts | 1 | 80.65 | 85.15 | -4.50 | 0 | 1 | 0 | Insufficient sample (n<3) | L: Appropriate answer length (6.5), Production-level understanding (6.5) \| H: Production-level understanding (6.7), Practical real-world experience (7.1) |

### By Question Complexity Type (Section 6 Adaptive Length)

| Question Type | Qs | Luna Avg | Haiku Avg | Diff (L−H) | Luna Avg Words | Haiku Avg Words | Luna Len Score | Haiku Len Score |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `internal_working` | 1 | 80.15 | 70.10 | +10.05 | 143 | 241 | 9.50 | 5.50 |
| `conceptual` | 1 | 80.65 | 85.15 | -4.50 | 65 | 130 | 6.50 | 9.50 |

## C. Best 10 Luna Answers (Largest Luna Margin Over Haiku)

### 1. Q001 (Python / CPython Runtime) — Margin: Luna +10.05

**Question:** How does CPython's Global Interpreter Lock work internally, and why does it hurt CPU-bound threads while still letting I/O-bound multithreading scale?

- **Luna Scores:** Total **80.15/100** — Acc 9.0, Comp 7.6, Prac 7.2, Ex/Code 7.8, Depth 6.4, Prod 7.7, Speak 8.8, Struct 9.0, Len 9.5
- **Haiku Scores:** Total **70.10/100** — Acc 3.5, Comp 8.5, Prac 7.8, Ex/Code 8.5, Depth 7.2, Prod 7.8, Speak 8.0, Struct 8.8, Len 5.5
- **Why Luna Performed Better:** Luna (blind B) is stronger overall: it scopes the GIL more accurately and explains CPU serialization and I/O overlap in a natural answer that fits the spoken-length target. Haiku (blind A) offers more depth on reference counting, more concrete examples, and a broader set of CPU-parallelism options, but its process-wide claim and fixed-cadence framing are misleading, and it runs long. Luna (blind B)'s main gap for a senior internals question is that it names the handoff without explaining how a waiting thread requests it.
- **Haiku Material Technical Errors:** The one-thread restriction is not universally process-wide: a process can host multiple interpreters configured with their own GILs, allowing Python bytecode to run concurrently across those interpreters.; The default five-millisecond switch interval is not a periodic release timer. Under contention, a waiting thread can request a drop after a timed wait, and the holder responds at an interpreter check; GIL-holding native code can delay the handoff.

**Luna Answer (Full):**

> In standard CPython, the GIL allows only one thread at a time to execute Python bytecode within an interpreter, protecting shared interpreter state from concurrent access.
> 
> Internally, threads coordinate through a lock and handoff mechanism, with the interpreter periodically allowing another waiting thread to acquire the GIL.
> 
> For CPU-bound work, threads spend time competing for that same lock, so they do not run Python bytecode in parallel across cores, and contention can add overhead.
> 
> I/O-bound threads can still scale because CPython releases the GIL around many blocking operations, such as waiting for a network response or file operation.
> 
> While one thread is blocked, another can acquire the GIL and run Python code, so their waiting periods overlap.
> 
> Some C extensions also release the GIL while doing native work, but CPU-bound Python code typically needs processes or GIL-releasing native code to use multiple cores.

**Haiku Answer (Full):**

> The Global Interpreter Lock is a mutex inside CPython, and it means only one thread at a time can execute Python bytecode in a process. We need it mainly because CPython's memory management uses reference counting, and every object keeps a count of how many references point to it. If two threads changed those counts at the same moment, we could corrupt memory or leak or free objects too early. Rather than lock every object separately, CPython uses one global lock around the interpreter.
> 
> Each thread that wants to run Python code must hold the GIL. CPython releases it periodically, by default about every five milliseconds, so other threads get a turn. The release happens around blocking operations too, such as socket reads, file reads, and time.sleep, which is why those release it explicitly.
> 
> For CPU-bound work, this hurts because the threads are only swapping turns, so we get no real parallel speedup on multiple cores. The swapping also adds overhead from the handoffs between threads.
> 
> For I/O-bound work, it scales well because a thread spends most of its time waiting on the operating system. While it waits, it releases the GIL, and another thread runs Python code. The waits overlap, so throughput improves even though the Python execution itself is serialized.
> 
> When we need true CPU parallelism, we use multiprocessing or a native extension that releases the GIL, or we move to a free-threaded build of CPython in newer versions.

### 2. Q072 (SQL and Databases / PostgreSQL Window Functions) — Margin: Luna -4.50

**Question:** Write a PostgreSQL query to find the top 2 highest-paid employees in each department, properly handling salary ties, and explain why you chose that ranking function.

- **Luna Scores:** Total **80.65/100** — Acc 9.3, Comp 8.5, Prac 6.8, Ex/Code 8.8, Depth 7.5, Prod 6.5, Speak 8.5, Struct 9.1, Len 6.5
- **Haiku Scores:** Total **85.15/100** — Acc 9.0, Comp 9.1, Prac 7.1, Ex/Code 9.0, Depth 8.8, Prod 6.7, Speak 9.0, Struct 9.2, Len 9.5
- **Why Luna Performed Better:** Both queries correctly return the two highest distinct salary tiers per department when salaries are non-null. B phrases the ROW_NUMBER distinction more precisely, but A better explains how RANK can lose the second tier and why the window result is filtered in an outer query. A is the stronger spoken interview answer and fits the time target; neither discusses null handling or the potential benefit of a matching index.

**Luna Answer (Full):**

> In PostgreSQL, I would use `DENSE_RANK` so employees with equal salaries receive the same rank, and each department includes its two highest distinct salary levels.  
> Unlike `ROW_NUMBER`, it does not arbitrarily separate employees with tied salaries, and unlike `RANK`, it does not skip the next rank after a tie.  
> The CTE ranks employees within each department, and the outer query keeps ranks one and two.
> 
> ```postgresql
> WITH ranked_employees AS (
>     SELECT
>         employee_id,
>         employee_name,
>         department_id,
>         salary,
>         DENSE_RANK() OVER (
>             PARTITION BY department_id
>             ORDER BY salary DESC
>         ) AS salary_rank
>     FROM employees
> )
> SELECT employee_id, employee_name, department_id, salary
> FROM ranked_employees
> WHERE salary_rank <= 2
> ORDER BY department_id, salary DESC;
> ```

**Haiku Answer (Full):**

> I would use DENSE_RANK here, because it handles ties the way this question needs. We partition by department and order by salary descending, so tied salaries share a rank and nobody gets skipped. Then we keep ranks one and two.
> 
> I chose DENSE_RANK over ROW_NUMBER because ROW_NUMBER would arbitrarily cut one of two employees who earn the same salary. RANK would also give tied people the same rank, but it leaves gaps afterward, so a tie at the top could push the second place past two. DENSE_RANK keeps the second tier intact.
> 
> In PostgreSQL the query uses a CTE with a window function, then filters on the rank.
> 
> ```postgresql
> WITH ranked AS (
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
> SELECT employee_id, department_id, salary, salary_rank
> FROM ranked
> WHERE salary_rank <= 2
> ORDER BY department_id, salary_rank;
> ```
> 
> The window function runs after the WHERE clause, which is why we wrap it in a CTE before filtering on the rank.

## D. Best 10 Haiku Answers (Largest Haiku Margin Over Luna)

### 1. Q072 (SQL and Databases / PostgreSQL Window Functions) — Margin: Haiku +4.50

**Question:** Write a PostgreSQL query to find the top 2 highest-paid employees in each department, properly handling salary ties, and explain why you chose that ranking function.

- **Haiku Scores:** Total **85.15/100** — Acc 9.0, Comp 9.1, Prac 7.1, Ex/Code 9.0, Depth 8.8, Prod 6.7, Speak 9.0, Struct 9.2, Len 9.5
- **Luna Scores:** Total **80.65/100** — Acc 9.3, Comp 8.5, Prac 6.8, Ex/Code 8.8, Depth 7.5, Prod 6.5, Speak 8.5, Struct 9.1, Len 6.5
- **Why Haiku Performed Better:** Both queries correctly return the two highest distinct salary tiers per department when salaries are non-null. B phrases the ROW_NUMBER distinction more precisely, but A better explains how RANK can lose the second tier and why the window result is filtered in an outer query. A is the stronger spoken interview answer and fits the time target; neither discusses null handling or the potential benefit of a matching index.

**Haiku Answer (Full):**

> I would use DENSE_RANK here, because it handles ties the way this question needs. We partition by department and order by salary descending, so tied salaries share a rank and nobody gets skipped. Then we keep ranks one and two.
> 
> I chose DENSE_RANK over ROW_NUMBER because ROW_NUMBER would arbitrarily cut one of two employees who earn the same salary. RANK would also give tied people the same rank, but it leaves gaps afterward, so a tie at the top could push the second place past two. DENSE_RANK keeps the second tier intact.
> 
> In PostgreSQL the query uses a CTE with a window function, then filters on the rank.
> 
> ```postgresql
> WITH ranked AS (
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
> SELECT employee_id, department_id, salary, salary_rank
> FROM ranked
> WHERE salary_rank <= 2
> ORDER BY department_id, salary_rank;
> ```
> 
> The window function runs after the WHERE clause, which is why we wrap it in a CTE before filtering on the rank.

**Luna Answer (Full):**

> In PostgreSQL, I would use `DENSE_RANK` so employees with equal salaries receive the same rank, and each department includes its two highest distinct salary levels.  
> Unlike `ROW_NUMBER`, it does not arbitrarily separate employees with tied salaries, and unlike `RANK`, it does not skip the next rank after a tie.  
> The CTE ranks employees within each department, and the outer query keeps ranks one and two.
> 
> ```postgresql
> WITH ranked_employees AS (
>     SELECT
>         employee_id,
>         employee_name,
>         department_id,
>         salary,
>         DENSE_RANK() OVER (
>             PARTITION BY department_id
>             ORDER BY salary DESC
>         ) AS salary_rank
>     FROM employees
> )
> SELECT employee_id, employee_name, department_id, salary
> FROM ranked_employees
> WHERE salary_rank <= 2
> ORDER BY department_id, salary DESC;
> ```

### 2. Q001 (Python / CPython Runtime) — Margin: Haiku -10.05

**Question:** How does CPython's Global Interpreter Lock work internally, and why does it hurt CPU-bound threads while still letting I/O-bound multithreading scale?

- **Haiku Scores:** Total **70.10/100** — Acc 3.5, Comp 8.5, Prac 7.8, Ex/Code 8.5, Depth 7.2, Prod 7.8, Speak 8.0, Struct 8.8, Len 5.5
- **Luna Scores:** Total **80.15/100** — Acc 9.0, Comp 7.6, Prac 7.2, Ex/Code 7.8, Depth 6.4, Prod 7.7, Speak 8.8, Struct 9.0, Len 9.5
- **Why Haiku Performed Better:** Luna (blind B) is stronger overall: it scopes the GIL more accurately and explains CPU serialization and I/O overlap in a natural answer that fits the spoken-length target. Haiku (blind A) offers more depth on reference counting, more concrete examples, and a broader set of CPU-parallelism options, but its process-wide claim and fixed-cadence framing are misleading, and it runs long. Luna (blind B)'s main gap for a senior internals question is that it names the handoff without explaining how a waiting thread requests it.

**Haiku Answer (Full):**

> The Global Interpreter Lock is a mutex inside CPython, and it means only one thread at a time can execute Python bytecode in a process. We need it mainly because CPython's memory management uses reference counting, and every object keeps a count of how many references point to it. If two threads changed those counts at the same moment, we could corrupt memory or leak or free objects too early. Rather than lock every object separately, CPython uses one global lock around the interpreter.
> 
> Each thread that wants to run Python code must hold the GIL. CPython releases it periodically, by default about every five milliseconds, so other threads get a turn. The release happens around blocking operations too, such as socket reads, file reads, and time.sleep, which is why those release it explicitly.
> 
> For CPU-bound work, this hurts because the threads are only swapping turns, so we get no real parallel speedup on multiple cores. The swapping also adds overhead from the handoffs between threads.
> 
> For I/O-bound work, it scales well because a thread spends most of its time waiting on the operating system. While it waits, it releases the GIL, and another thread runs Python code. The waits overlap, so throughput improves even though the Python execution itself is serialized.
> 
> When we need true CPU parallelism, we use multiprocessing or a native extension that releases the GIL, or we move to a free-threaded build of CPython in newer versions.

**Luna Answer (Full):**

> In standard CPython, the GIL allows only one thread at a time to execute Python bytecode within an interpreter, protecting shared interpreter state from concurrent access.
> 
> Internally, threads coordinate through a lock and handoff mechanism, with the interpreter periodically allowing another waiting thread to acquire the GIL.
> 
> For CPU-bound work, threads spend time competing for that same lock, so they do not run Python bytecode in parallel across cores, and contention can add overhead.
> 
> I/O-bound threads can still scale because CPython releases the GIL around many blocking operations, such as waiting for a network response or file operation.
> 
> While one thread is blocked, another can acquire the GIL and run Python code, so their waiting periods overlap.
> 
> Some C extensions also release the GIL while doing native work, but CPU-bound Python code typically needs processes or GIL-releasing native code to use multiple cores.

## E. Common Performance Issues

- **Both models excellent (>= 88/100):** 0 questions — None
- **Both models below senior bar (< 78/100):** 0 questions — None
- **Both models missing important technical details (completeness <= 7.5):** 0 questions — None
- **Length / verbosity issues (over target or length score <= 7.0):** Luna **1** (Q072:65w) | Haiku **1** (Q001:241w)
- **Material technical errors / incorrect code:**
  - **Haiku** `Q001` (Python): The one-thread restriction is not universally process-wide: a process can host multiple interpreters configured with their own GILs, allowing Python bytecode to run concurrently across those interpreters.; The default five-millisecond switch interval is not a periodic release timer. Under contention, a waiting thread can request a drop after a timed wait, and the holder responds at an interpreter check; GIL-holding native code can delay the handoff.
- **Speakability advantage (>= 1.0 pt gap on speakability):** Luna sounded noticeably more natural on **0** questions (none); Haiku sounded noticeably more natural on **0** questions (none).
- **Flagged for manual verification (1 questions):** Q001[haiku-material-error]

## F. Overall Strengths and Weaknesses

### Luna (`gpt-6-luna`)
- **Highest-scoring criteria:** Technical accuracy (9.2), Structure and clarity (9.1)
- **Lowest-scoring criteria:** Internal working & technical depth (7.0), Practical real-world experience (7.0)
- **Criteria where Luna outperforms Haiku (>= +0.15):** Technical accuracy (+2.90), Speakability & natural communication (+0.15), Appropriate answer length (+0.50)
- **Operational profile:** avg latency 3411ms (TTFT 2265ms), avg 377 output tokens, 1/2 within spoken length target.

### Haiku (`claude-haiku-5-5`)
- **Highest-scoring criteria:** Structure and clarity (9.0), Answer completeness (8.8)
- **Lowest-scoring criteria:** Technical accuracy (6.3), Production-level understanding (7.3)
- **Criteria where Haiku outperforms Luna (>= +0.15):** Answer completeness (+0.75), Practical real-world experience (+0.45), Examples and code quality (+0.45), Internal working & technical depth (+1.05), Production-level understanding (+0.15)
- **Operational profile:** avg latency 2503ms (TTFT 567ms), avg 427 output tokens, 1/2 within spoken length target.

## G. Token Usage, Latency, Reliability, and Cost Comparison

| Metric | Luna (`gpt-6-luna`) | Haiku (`claude-haiku-5-5`) |
|---|---:|---:|
| Average input tokens / question | 2,241 | 3,667 |
| Average output tokens / question | 377 | 427 |
| Average total tokens / question | 2,618 | 4,094 |
| Total input tokens (2 Qs) | 4,482 | 7,334 |
| Total output tokens (2 Qs) | 754 | 853 |
| Total tokens (2 Qs) | 5,236 | 8,187 |
| Average TTFT (ms) | 2265 | 567 |
| Average total latency (ms) | 3411 | 2503 |
| p50 / p95 latency (ms) | 3453 / 3453 | 2768 / 2768 |
| API errors (unresolved) | 0 | 0 |
| Total retries needed | 0 | 0 |
| Total estimated API cost | Unavailable (pricing not configured) | Unavailable (pricing not configured) |
| Estimated cost per 100 questions | Unavailable (pricing not configured) | Unavailable (pricing not configured) |
| Quality score per $1 (per 100 Qs) | Unavailable (pricing not configured) | Unavailable (pricing not configured) |

*Pricing note: Model unit pricing is not configured in this repository or `.env`, so currency costs are marked unavailable rather than guessed. To compute exact USD costs on the same saved results, set `LUNA_INPUT_USD_PER_1M`, `LUNA_OUTPUT_USD_PER_1M`, `HAIKU_INPUT_USD_PER_1M`, and `HAIKU_OUTPUT_USD_PER_1M` and re-run `report`.*

## H. Final Production Recommendation (Evidence-Based)

1. **Best overall technical interview answers:** **Luna** (80.40 vs 77.63, +2.78) — narrow difference; inspect latency and per-category strengths alongside overall score (paired *t* = 0.38, Cohen's *d* = 0.27).
2. **Better technical accuracy (20%):** **Luna** (9.15 vs 6.25, +2.90) (material errors: Luna 0, Haiku 1).
3. **Better practical engineering experience (15%):** **Haiku** (7.45 vs 7.00, +0.45).
4. **Better real-world examples:** Evaluated jointly with code quality — **Haiku** (8.75 vs 8.30, +0.45), and production understanding — **Haiku** (7.25 vs 7.10, +0.15).
5. **Better code examples:** Across code-required/helpful questions (1 Qs with code), Luna avg code/example score = 8.80 vs Haiku = 9.00.
6. **Explains internal working more effectively (10%):** **Haiku** (8.00 vs 6.95, +1.05).
7. **More natural and speakable answers (10%):** **Luna** (8.65 vs 8.50, +0.15).
8. **Best balance between answer quality and length (5%):** **Luna** (8.00 vs 7.50, +0.50) (Luna within target 1/2, avg 104 words; Haiku within target 1/2, avg 186 words).
9. **Better for senior-level complex questions (internal working, production issues, architecture — 1 Qs):** **Luna** (80.15 vs 70.10, +10.05).
10. **Better quality relative to API cost:** Currency pricing is not configured in the repo; comparing token consumption instead, Luna used 5,236 total tokens (377 avg output tokens/Q) vs Haiku's 8,187 total tokens (427 avg output tokens/Q).
11. **Recommended default for Technical Screening in Crackjob:** **Luna (`gpt-6-luna`)** is recommended as the default Technical Screening model (80.40 vs 77.63, 1 wins vs 1, t=0.38, d=0.27).

## I. Per-Question Summary Table (All 100 Questions)

| ID | Sub-Category | Type | Luna | Haiku | Diff | Winner | Conf | L Words | H Words | L ms | H ms | Flags |
|---|---|---|---:|---:|---:|---|---|---:|---:|---:|---:|---|
| Q001 | Python | `internal_working` | 80.2 | 70.1 | +10.1 | Luna | high | 143 | 241 | 3453 | 2768 | haiku-material-error |
| Q072 | SQL and Databases | `conceptual` | 80.7 | 85.2 | -4.5 | Haiku | high | 65 | 130 | 3369 | 2237 | - |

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
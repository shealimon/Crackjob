/**
 * Universal 25-question SQL & Database interview benchmark dataset
 * across 4 categories and all 3 supported SQL dialects.
 */

export type SqlBenchmarkCategory =
  | "fundamentals"
  | "query_writing"
  | "advanced_sql"
  | "concepts_performance";

export type SqlDialect = "PostgreSQL" | "Microsoft SQL Server" | "MySQL";

export const SQL_DIALECTS: readonly SqlDialect[] = [
  "PostgreSQL",
  "Microsoft SQL Server",
  "MySQL",
] as const;

export const SQL_CATEGORY_LABEL: Record<SqlBenchmarkCategory, string> = {
  fundamentals: "A. SQL Fundamentals",
  query_writing: "B. SQL Query Writing",
  advanced_sql: "C. Advanced SQL",
  concepts_performance: "D. Database Concepts & Performance",
};

export type SqlBenchmarkQuestion = {
  id: string;
  number: number;
  category: SqlBenchmarkCategory;
  shortLabel: string;
  question: string;
  /** True when the question explicitly asks to write/retrieve/find/calculate SQL query results. */
  expectsSqlQuery: boolean;
  /** True when an illustrative SQL example is helpful (e.g. "Explain with examples"). */
  sqlExampleHelpful: boolean;
  /** Key concepts & edge cases the answer should address (for judge grounding, not shown to candidate model). */
  rubricNotes: string;
  /** Validation case ID in sql-validator.ts when executable SQL query verification applies. */
  validationCaseId?: string;
};

export const SQL_BENCHMARK_QUESTIONS: readonly SqlBenchmarkQuestion[] = [
  // A. SQL Fundamentals
  {
    id: "SQL-01",
    number: 1,
    category: "fundamentals",
    shortLabel: "WHERE vs HAVING",
    question: "What is the difference between WHERE and HAVING?",
    expectsSqlQuery: false,
    sqlExampleHelpful: false,
    rubricNotes:
      "WHERE filters individual rows before GROUP BY/aggregation and cannot reference aggregate functions; HAVING filters grouped rows after aggregation and can use aggregates like COUNT/SUM/AVG. Filtering early with WHERE improves performance.",
  },
  {
    id: "SQL-02",
    number: 2,
    category: "fundamentals",
    shortLabel: "JOIN types",
    question:
      "Explain the difference between INNER JOIN, LEFT JOIN, RIGHT JOIN and FULL OUTER JOIN.",
    expectsSqlQuery: false,
    sqlExampleHelpful: false,
    rubricNotes:
      "INNER returns only matching rows; LEFT returns all left rows plus matched right (NULLs if unmatched); RIGHT returns all right rows plus matched left; FULL OUTER returns all rows from both with NULLs where unmatched. Dialect note: MySQL does not natively support FULL OUTER JOIN (emulated via LEFT JOIN UNION RIGHT JOIN).",
  },
  {
    id: "SQL-03",
    number: 3,
    category: "fundamentals",
    shortLabel: "UNION vs UNION ALL",
    question: "What is the difference between UNION and UNION ALL?",
    expectsSqlQuery: false,
    sqlExampleHelpful: false,
    rubricNotes:
      "UNION combines result sets and removes duplicate rows (requires deduplication/sort/hash, slower); UNION ALL keeps all rows including duplicates (faster). Both require matching column counts and compatible data types. Prefer UNION ALL when duplicates are impossible or acceptable.",
  },
  {
    id: "SQL-04",
    number: 4,
    category: "fundamentals",
    shortLabel: "DELETE vs TRUNCATE vs DROP",
    question: "What is the difference between DELETE, TRUNCATE and DROP?",
    expectsSqlQuery: false,
    sqlExampleHelpful: false,
    rubricNotes:
      "DELETE (DML) removes selected rows with WHERE, fires row triggers, logs per row, rollbackable; TRUNCATE (DDL) removes all rows quickly, usually resets identity/auto-increment depending on engine, cannot filter with WHERE, restricted by FK references; DROP (DDL) removes the table structure, data, indexes, and constraints completely. Dialect note: PostgreSQL and SQL Server support transactional TRUNCATE/DDL rollback; MySQL auto-commits DDL (TRUNCATE/DROP).",
  },
  {
    id: "SQL-05",
    number: 5,
    category: "fundamentals",
    shortLabel: "PRIMARY KEY vs UNIQUE KEY",
    question: "What is the difference between PRIMARY KEY and UNIQUE KEY?",
    expectsSqlQuery: false,
    sqlExampleHelpful: false,
    rubricNotes:
      "PRIMARY KEY uniquely identifies each row, disallows NULLs, and a table can have only one (can be composite). UNIQUE enforces uniqueness, allows multiple per table, and NULL handling differs by dialect: PostgreSQL & MySQL allow multiple NULLs by default (PG15+ has NULLS NOT DISTINCT), whereas SQL Server allows only a single NULL in a standard UNIQUE constraint (unless using a filtered unique index).",
  },

  // B. SQL Query Writing
  {
    id: "SQL-06",
    number: 6,
    category: "query_writing",
    shortLabel: "Second-highest salary",
    question: "Find the second-highest salary from an Employee table.",
    expectsSqlQuery: true,
    sqlExampleHelpful: true,
    validationCaseId: "second_highest_salary",
    rubricNotes:
      "Must handle duplicate/tied top salaries (use DISTINCT or DENSE_RANK(), NOT raw ROW_NUMBER() or OFFSET 1 without DISTINCT). Must handle fewer than 2 distinct salaries (returns NULL or empty gracefully). Dialect-specific syntax: LIMIT/OFFSET (PG/MySQL) vs OFFSET FETCH / TOP (SQL Server) or portable DENSE_RANK() / MAX(salary) WHERE salary < (SELECT MAX(salary)).",
  },
  {
    id: "SQL-07",
    number: 7,
    category: "query_writing",
    shortLabel: "Find duplicate records",
    question: "Find duplicate records in a table.",
    expectsSqlQuery: true,
    sqlExampleHelpful: true,
    validationCaseId: "find_duplicates",
    rubricNotes:
      "GROUP BY the duplicate-defining column(s) with HAVING COUNT(*) > 1, or ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ...) > 1 if full rows/IDs are needed. State schema assumption (e.g., duplicate email). Note NULL grouping behavior (GROUP BY groups NULLs together).",
  },
  {
    id: "SQL-08",
    number: 8,
    category: "query_writing",
    shortLabel: "Above dept avg salary",
    question: "Find employees who earn more than their department's average salary.",
    expectsSqlQuery: true,
    sqlExampleHelpful: true,
    validationCaseId: "above_dept_avg_salary",
    rubricNotes:
      "Use AVG(salary) OVER (PARTITION BY department_id) in a CTE/subquery (single scan, avoids correlated subquery), or join against grouped department averages, or correlated subquery. Handle NULL department_id/salary carefully.",
  },
  {
    id: "SQL-09",
    number: 9,
    category: "query_writing",
    shortLabel: "Highest-paid per dept",
    question: "Find the highest-paid employee in each department.",
    expectsSqlQuery: true,
    sqlExampleHelpful: true,
    validationCaseId: "highest_paid_per_dept",
    rubricNotes:
      "Use DENSE_RANK() or RANK() OVER (PARTITION BY department_id ORDER BY salary DESC) = 1 to handle ties cleanly (mention ROW_NUMBER() if strictly one arbitrary/tie-broken row is wanted). Handle NULL salaries (e.g., NULLS LAST in PG or filtering salary IS NOT NULL).",
  },
  {
    id: "SQL-10",
    number: 10,
    category: "query_writing",
    shortLabel: "Employees without dept",
    question: "Find employees who do not have a matching department record.",
    expectsSqlQuery: true,
    sqlExampleHelpful: true,
    validationCaseId: "employees_without_dept",
    rubricNotes:
      "LEFT JOIN departments d ON e.department_id = d.id WHERE d.id IS NULL (or NOT EXISTS). Warn against NOT IN when departments.id could contain NULLs. Also catches employees with NULL department_id.",
  },
  {
    id: "SQL-11",
    number: 11,
    category: "query_writing",
    shortLabel: "Top 3 salaries per dept",
    question: "Find the top three highest salaries in each department.",
    expectsSqlQuery: true,
    sqlExampleHelpful: true,
    validationCaseId: "top_3_salaries_per_dept",
    rubricNotes:
      "Use DENSE_RANK() OVER (PARTITION BY department_id ORDER BY salary DESC) <= 3 for top 3 distinct salary levels (including ties). Clarify difference vs ROW_NUMBER() <= 3 (top 3 employees). Handle departments with fewer than 3 employees and NULL salaries.",
  },
  {
    id: "SQL-12",
    number: 12,
    category: "query_writing",
    shortLabel: "Joined in last 30 days",
    question: "Retrieve employees who joined in the last 30 days.",
    expectsSqlQuery: true,
    sqlExampleHelpful: true,
    validationCaseId: "joined_last_30_days",
    rubricNotes:
      "CRITICAL DIALECT TEST: PostgreSQL: hire_date >= CURRENT_DATE - INTERVAL '30 days' (or NOW() - INTERVAL '30 days'); MS SQL Server: hire_date >= DATEADD(DAY, -30, CAST(GETDATE() AS DATE)) (or GETDATE()); MySQL: hire_date >= CURDATE() - INTERVAL 30 DAY (or DATE_SUB(CURDATE(), INTERVAL 30 DAY)). Keep predicate sargable (no function wrapped on hire_date column). Note inclusive boundary and optional future-date guard.",
  },
  {
    id: "SQL-13",
    number: 13,
    category: "query_writing",
    shortLabel: "Customers > 5 orders",
    question: "Find customers who have placed more than five orders.",
    expectsSqlQuery: true,
    sqlExampleHelpful: true,
    validationCaseId: "customers_more_than_5_orders",
    rubricNotes:
      "GROUP BY customer_id (and customer name if joining customers) with HAVING COUNT(*) > 5 (or COUNT(o.order_id) > 5). Strictly greater than 5 (> 5, not >= 5). Mention index on orders(customer_id).",
  },
  {
    id: "SQL-14",
    number: 14,
    category: "query_writing",
    shortLabel: "Consecutive records/dates",
    question: "Find consecutive records or dates based on a given condition.",
    expectsSqlQuery: true,
    sqlExampleHelpful: true,
    validationCaseId: "consecutive_records",
    rubricNotes:
      "Classic gaps-and-islands pattern (e.g., date - ROW_NUMBER() * interval, or LAG/LEAD for fixed N consecutive rows). Must deduplicate duplicate dates per entity first if applicable. Dialect-correct date arithmetic: PG (event_date - (ROW_NUMBER() ...)::int or * INTERVAL '1 day'), SQL Server (DATEADD(DAY, -ROW_NUMBER()..., event_date)), MySQL (DATE_SUB(event_date, INTERVAL ROW_NUMBER()... DAY)).",
  },
  {
    id: "SQL-15",
    number: 15,
    category: "query_writing",
    shortLabel: "Running totals",
    question: "Calculate running totals and cumulative sums.",
    expectsSqlQuery: true,
    sqlExampleHelpful: true,
    validationCaseId: "running_totals",
    rubricNotes:
      "Use SUM(amount) OVER (PARTITION BY ... ORDER BY order_date, id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW). Explain the critical edge case: default RANGE frame lumps tied ORDER BY values together unless ROWS frame or a unique tie-breaker column is used; handle NULL amounts with COALESCE if needed.",
  },

  // C. Advanced SQL
  {
    id: "SQL-16",
    number: 16,
    category: "advanced_sql",
    shortLabel: "ROW_NUMBER vs RANK vs DENSE_RANK",
    question: "Explain ROW_NUMBER(), RANK() and DENSE_RANK().",
    expectsSqlQuery: false,
    sqlExampleHelpful: true,
    rubricNotes:
      "All assign sequential numbers within PARTITION BY ordered by ORDER BY. On ties (e.g., 100, 100, 90): ROW_NUMBER gives 1,2,3 (unique, arbitrary without tie-breaker); RANK gives 1,1,3 (skips numbers after ties); DENSE_RANK gives 1,1,2 (no gaps). Explain when to choose each (e.g. deduplication/pagination vs top-N distinct tiers).",
  },
  {
    id: "SQL-17",
    number: 17,
    category: "advanced_sql",
    shortLabel: "CTEs vs subqueries",
    question: "What are CTEs? How are they different from subqueries?",
    expectsSqlQuery: false,
    sqlExampleHelpful: false,
    rubricNotes:
      "CTEs (WITH clause) define named temporary result sets scoped to a single statement; improve readability, can be referenced multiple times, and support recursion. Subqueries are nested inline. Performance nuance: modern optimizers (PostgreSQL 12+ unless MATERIALIZED, SQL Server, MySQL 8+) generally inline non-recursive CTEs like subqueries — do not falsely claim CTEs are always faster or always materialized.",
  },
  {
    id: "SQL-18",
    number: 18,
    category: "advanced_sql",
    shortLabel: "Window functions",
    question: "What are window functions? Explain with examples.",
    expectsSqlQuery: false,
    sqlExampleHelpful: true,
    validationCaseId: "window_functions_example",
    rubricNotes:
      "Compute values across a set of rows related to the current row using OVER (PARTITION BY ... ORDER BY ...) without collapsing rows like GROUP BY. Examples: ranking (ROW_NUMBER/DENSE_RANK), running totals (SUM OVER), row comparisons (LAG/LEAD). Evaluates after WHERE/GROUP BY/HAVING and before ORDER BY/LIMIT.",
  },
  {
    id: "SQL-19",
    number: 19,
    category: "advanced_sql",
    shortLabel: "Recursive CTE",
    question: "What is a recursive CTE and when would you use it?",
    expectsSqlQuery: false,
    sqlExampleHelpful: true,
    validationCaseId: "recursive_cte_example",
    rubricNotes:
      "A CTE that references itself using an anchor (base) member combined via UNION ALL (or UNION) with a recursive member until no new rows are returned. Used for hierarchies (org charts, category trees, BOM), graph traversal, or generating date/number series. Guard against infinite cycles (cycle detection / depth limit / MAXRECURSION in SQL Server). Dialect syntax: WITH RECURSIVE in PostgreSQL & MySQL; WITH (no RECURSIVE keyword!) in MS SQL Server.",
  },
  {
    id: "SQL-20",
    number: 20,
    category: "advanced_sql",
    shortLabel: "Optimize joins & subqueries",
    question: "How would you optimize a query containing multiple joins and subqueries?",
    expectsSqlQuery: false,
    sqlExampleHelpful: false,
    rubricNotes:
      "Inspect actual execution plan first (EXPLAIN ANALYZE in PG/MySQL 8, SET STATISTICS IO/TIME or Actual Execution Plan in SQL Server). Filter early before joins, rewrite correlated subqueries to JOINs/EXISTS/window functions, avoid SELECT *, ensure join/filter columns have aligned selective indexes and sargable predicates, check stale statistics and join order/cardinality estimates, and note index write trade-offs.",
  },

  // D. Database Concepts and Performance
  {
    id: "SQL-21",
    number: 21,
    category: "concepts_performance",
    shortLabel: "Clustered vs non-clustered indexes",
    question: "What are clustered and non-clustered indexes?",
    expectsSqlQuery: false,
    sqlExampleHelpful: false,
    rubricNotes:
      "Clustered index defines physical storage order of table rows (at most one per table, great for range scans); non-clustered index is a separate B-tree storing index keys plus a pointer (row locator/clustered key/TID) requiring lookups unless covering. Critical dialect accuracy: SQL Server & MySQL InnoDB use clustered indexes natively (InnoDB clusters on PK); PostgreSQL stores tables as heaps (no automatic clustered index; CLUSTER is a one-time rewrite, not continuously maintained).",
  },
  {
    id: "SQL-22",
    number: 22,
    category: "concepts_performance",
    shortLabel: "Database normalization",
    question: "What is database normalization? Explain 1NF, 2NF and 3NF.",
    expectsSqlQuery: false,
    sqlExampleHelpful: false,
    rubricNotes:
      "Structuring tables to reduce redundancy and prevent insert/update/delete anomalies. 1NF: atomic values, no repeating groups; 2NF: in 1NF and no partial dependency on part of a composite key; 3NF: in 2NF and no transitive dependency of non-key attributes on other non-key attributes. Mention trade-off: more joins on reads; controlled denormalization when read patterns justify it.",
  },
  {
    id: "SQL-23",
    number: 23,
    category: "concepts_performance",
    shortLabel: "ACID properties",
    question: "Explain ACID properties.",
    expectsSqlQuery: false,
    sqlExampleHelpful: false,
    rubricNotes:
      "Atomicity (all-or-nothing commit/rollback), Consistency (transitions database from one valid state to another preserving constraints/invariants), Isolation (concurrent transactions do not interfere improperly), Durability (committed changes survive crashes via WAL/transaction log).",
  },
  {
    id: "SQL-24",
    number: 24,
    category: "concepts_performance",
    shortLabel: "Transactions & isolation levels",
    question: "What are database transactions and isolation levels?",
    expectsSqlQuery: false,
    sqlExampleHelpful: false,
    rubricNotes:
      "Transaction groups operations into one atomic unit of work. Standard SQL isolation levels: Read Uncommitted (dirty reads), Read Committed (prevents dirty reads), Repeatable Read (prevents non-repeatable reads), Serializable (prevents phantoms/anomalies). Dialect defaults/nuances: PostgreSQL default is Read Committed (treats Read Uncommitted as Read Committed, MVCC snapshot for Repeatable Read, SSI for Serializable); SQL Server default is Read Committed (locking or RCSI); MySQL InnoDB default is Repeatable Read (MVCC + gap locks).",
  },
  {
    id: "SQL-25",
    number: 25,
    category: "concepts_performance",
    shortLabel: "Troubleshoot slow SQL query",
    question: "How would you troubleshoot a slow SQL query in production?",
    expectsSqlQuery: false,
    sqlExampleHelpful: false,
    rubricNotes:
      "Systematic production approach: capture the slow query & metrics (pg_stat_statements / Query Store & DMVs / slow query log & performance_schema), inspect actual execution plan (EXPLAIN (ANALYZE, BUFFERS) / Actual Execution Plan + STATISTICS IO / EXPLAIN ANALYZE), check row-estimate vs actual mismatches (stale stats), missing/unusable indexes or non-sargable predicates, lock/blocking contention, I/O/spills/tempdb, parameter sniffing or bloat, test fix safely before rolling out (e.g., CREATE INDEX CONCURRENTLY in PG / ONLINE in SQL Server).",
  },
] as const;

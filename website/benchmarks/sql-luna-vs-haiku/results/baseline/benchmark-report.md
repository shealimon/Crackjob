# SQL & Database Benchmark Report — Luna 6 vs Haiku (baseline)

- **Luna 6 model:** `gpt-6-luna`
- **Haiku model:** `claude-haiku-5-5`
- **Independent Judge:** `gpt-6.2-sol` (blind A/B + deterministic SQLite & dialect checks)
- **Evaluated pairs:** 75 / 75 (150 answers)
- **Generation errors:** 0

## 1. Overall Score & Win-Rate Summary

| Metric | Luna 6 (`gpt-6-luna`) | Haiku (`claude-haiku-5-5`) |
|---|---:|---:|
| **Overall Score ( / 100)** | **89.15** | **87.07** |
| Head-to-Head Wins | 45 | 30 |
| Ties | 0 | 0 |
| Query Generated (on query asks) | 100.0% (30/30) | 100.0% (30/30) |
| SQLite 3.50.4 Execution Pass (ANSI-runnable queries) | 64.3% (9/14) | 87.5% (21/24) |
| SQLite Mismatch / Syntax Error | 4 mismatch / 1 err | 3 mismatch / 0 err |
| Dialect-Specific (not native-engine exec-verified) | 7 | 10 |
| Dialect Compatibility Rate (0 cross-dialect violations) | 100.0% (75/75) | 100.0% (75/75) |
| Fence Tag Matches Dialect | 100.0% (30/30) | 100.0% (49/49) |
| Avg Latency (ms) | 1798 | 2188 |
| Avg TTFT (ms) | 820 | 598 |
| Avg Input Tokens | 2388.7 | 3869.4 |
| Avg Output Tokens | 131.8 | 334.2 |
| Avg API Cost (USD) | n/a (pricing env unset) | n/a (pricing env unset) |
| Avg Spoken Words | 85.7 | 143.2 |

## 2. Dialect-Wise Score Comparison

| Database Dialect | Luna 6 | Haiku | Diff (Luna − Haiku) |
|---|---:|---:|---:|
| PostgreSQL | 88.66 | 87.40 | 1.26 |
| Microsoft SQL Server | 90.38 | 86.96 | 3.42 |
| MySQL | 88.40 | 86.86 | 1.54 |

## 3. Category-Wise Score Comparison

| Category | Luna 6 | Haiku | Diff (Luna − Haiku) |
|---|---:|---:|---:|
| A. SQL Fundamentals | 93.20 | 89.94 | 3.26 |
| B. SQL Query Writing | 88.69 | 86.73 | 1.96 |
| C. Advanced SQL | 89.08 | 90.79 | -1.71 |
| D. Database Concepts & Performance | 86.08 | 81.17 | 4.91 |

## 4. Rubric Criterion Breakdown (Weighted Points)

| Criterion | Weight | Luna 6 | Haiku |
|---|---:|---:|---:|
| Technical correctness | 25 | 22.59 | 21.61 |
| SQL query correctness | 25 | 22.00 | 21.75 |
| Selected dialect compatibility | 15 | 14.51 | 14.28 |
| Explanation and reasoning | 10 | 8.82 | 8.77 |
| Query efficiency & performance awareness | 10 | 8.66 | 8.63 |
| Handling edge cases | 10 | 7.81 | 7.62 |
| Clarity and interview readiness | 5 | 4.77 | 4.41 |

## 5. Full Question × Dialect Comparison (75 Pairs)

| Question | Database | Luna 6 | Haiku | Winner |
|---|---|---:|---:|---|
| SQL-01: WHERE vs HAVING | PostgreSQL | 95.6 | 96.2 | Haiku |
| SQL-02: JOIN types | PostgreSQL | 98.8 | 91.8 | Luna |
| SQL-03: UNION vs UNION ALL | PostgreSQL | 92.8 | 96.3 | Haiku |
| SQL-04: DELETE vs TRUNCATE vs DROP | PostgreSQL | 87.9 | 85.2 | Luna |
| SQL-05: PRIMARY KEY vs UNIQUE KEY | PostgreSQL | 99.5 | 89.8 | Luna |
| SQL-06: Second-highest salary | PostgreSQL | 71.6 | 84.3 | Haiku |
| SQL-07: Find duplicate records | PostgreSQL | 78.6 | 93.5 | Haiku |
| SQL-08: Above dept avg salary | PostgreSQL | 95.5 | 88.6 | Luna |
| SQL-09: Highest-paid per dept | PostgreSQL | 81.5 | 78.1 | Luna |
| SQL-10: Employees without dept | PostgreSQL | 98.0 | 96.3 | Luna |
| SQL-11: Top 3 salaries per dept | PostgreSQL | 76.1 | 84.6 | Haiku |
| SQL-12: Joined in last 30 days | PostgreSQL | 94.4 | 93.5 | Luna |
| SQL-13: Customers > 5 orders | PostgreSQL | 93.1 | 91.5 | Luna |
| SQL-14: Consecutive records/dates | PostgreSQL | 78.0 | 75.8 | Luna |
| SQL-15: Running totals | PostgreSQL | 94.1 | 95.3 | Haiku |
| SQL-16: ROW_NUMBER vs RANK vs DENSE_RANK | PostgreSQL | 90.3 | 98.3 | Haiku |
| SQL-17: CTEs vs subqueries | PostgreSQL | 95.8 | 91.3 | Luna |
| SQL-18: Window functions | PostgreSQL | 78.8 | 88.3 | Haiku |
| SQL-19: Recursive CTE | PostgreSQL | 88.1 | 87.6 | Luna |
| SQL-20: Optimize joins & subqueries | PostgreSQL | 88.8 | 81.3 | Luna |
| SQL-21: Clustered vs non-clustered indexes | PostgreSQL | 89.1 | 54.8 | Luna |
| SQL-22: Database normalization | PostgreSQL | 89.2 | 87.0 | Luna |
| SQL-23: ACID properties | PostgreSQL | 95.1 | 86.9 | Luna |
| SQL-24: Transactions & isolation levels | PostgreSQL | 74.3 | 80.1 | Haiku |
| SQL-25: Troubleshoot slow SQL query | PostgreSQL | 91.5 | 88.7 | Luna |
| SQL-01: WHERE vs HAVING | Microsoft SQL Server | 96.8 | 76.9 | Luna |
| SQL-02: JOIN types | Microsoft SQL Server | 99.3 | 99.9 | Haiku |
| SQL-03: UNION vs UNION ALL | Microsoft SQL Server | 90.8 | 95.3 | Haiku |
| SQL-04: DELETE vs TRUNCATE vs DROP | Microsoft SQL Server | 88.3 | 86.4 | Luna |
| SQL-05: PRIMARY KEY vs UNIQUE KEY | Microsoft SQL Server | 90.3 | 87.9 | Luna |
| SQL-06: Second-highest salary | Microsoft SQL Server | 98.0 | 92.6 | Luna |
| SQL-07: Find duplicate records | Microsoft SQL Server | 95.6 | 73.3 | Luna |
| SQL-08: Above dept avg salary | Microsoft SQL Server | 86.6 | 90.1 | Haiku |
| SQL-09: Highest-paid per dept | Microsoft SQL Server | 70.3 | 71.6 | Haiku |
| SQL-10: Employees without dept | Microsoft SQL Server | 96.3 | 94.9 | Luna |
| SQL-11: Top 3 salaries per dept | Microsoft SQL Server | 88.1 | 84.0 | Luna |
| SQL-12: Joined in last 30 days | Microsoft SQL Server | 98.3 | 93.3 | Luna |
| SQL-13: Customers > 5 orders | Microsoft SQL Server | 95.0 | 95.3 | Haiku |
| SQL-14: Consecutive records/dates | Microsoft SQL Server | 86.8 | 67.5 | Luna |
| SQL-15: Running totals | Microsoft SQL Server | 94.1 | 88.6 | Luna |
| SQL-16: ROW_NUMBER vs RANK vs DENSE_RANK | Microsoft SQL Server | 90.8 | 97.2 | Haiku |
| SQL-17: CTEs vs subqueries | Microsoft SQL Server | 91.6 | 96.8 | Haiku |
| SQL-18: Window functions | Microsoft SQL Server | 85.6 | 93.1 | Haiku |
| SQL-19: Recursive CTE | Microsoft SQL Server | 92.6 | 93.6 | Haiku |
| SQL-20: Optimize joins & subqueries | Microsoft SQL Server | 92.5 | 83.7 | Luna |
| SQL-21: Clustered vs non-clustered indexes | Microsoft SQL Server | 85.1 | 86.3 | Haiku |
| SQL-22: Database normalization | Microsoft SQL Server | 86.5 | 85.0 | Luna |
| SQL-23: ACID properties | Microsoft SQL Server | 87.1 | 89.5 | Haiku |
| SQL-24: Transactions & isolation levels | Microsoft SQL Server | 83.0 | 78.3 | Luna |
| SQL-25: Troubleshoot slow SQL query | Microsoft SQL Server | 90.1 | 72.8 | Luna |
| SQL-01: WHERE vs HAVING | MySQL | 96.8 | 95.8 | Luna |
| SQL-02: JOIN types | MySQL | 99.5 | 83.3 | Luna |
| SQL-03: UNION vs UNION ALL | MySQL | 94.4 | 91.9 | Luna |
| SQL-04: DELETE vs TRUNCATE vs DROP | MySQL | 72.3 | 80.1 | Haiku |
| SQL-05: PRIMARY KEY vs UNIQUE KEY | MySQL | 94.9 | 92.3 | Luna |
| SQL-06: Second-highest salary | MySQL | 94.6 | 99.3 | Haiku |
| SQL-07: Find duplicate records | MySQL | 78.1 | 91.0 | Haiku |
| SQL-08: Above dept avg salary | MySQL | 95.5 | 94.6 | Luna |
| SQL-09: Highest-paid per dept | MySQL | 93.9 | 69.8 | Luna |
| SQL-10: Employees without dept | MySQL | 98.5 | 98.0 | Luna |
| SQL-11: Top 3 salaries per dept | MySQL | 75.9 | 89.8 | Haiku |
| SQL-12: Joined in last 30 days | MySQL | 94.4 | 83.3 | Luna |
| SQL-13: Customers > 5 orders | MySQL | 96.0 | 94.3 | Luna |
| SQL-14: Consecutive records/dates | MySQL | 69.8 | 73.4 | Haiku |
| SQL-15: Running totals | MySQL | 93.9 | 75.8 | Luna |
| SQL-16: ROW_NUMBER vs RANK vs DENSE_RANK | MySQL | 93.9 | 95.9 | Haiku |
| SQL-17: CTEs vs subqueries | MySQL | 89.9 | 96.3 | Haiku |
| SQL-18: Window functions | MySQL | 81.1 | 92.8 | Haiku |
| SQL-19: Recursive CTE | MySQL | 90.9 | 84.1 | Luna |
| SQL-20: Optimize joins & subqueries | MySQL | 85.5 | 81.5 | Luna |
| SQL-21: Clustered vs non-clustered indexes | MySQL | 82.1 | 84.1 | Haiku |
| SQL-22: Database normalization | MySQL | 91.3 | 88.5 | Luna |
| SQL-23: ACID properties | MySQL | 96.9 | 78.3 | Luna |
| SQL-24: Transactions & isolation levels | MySQL | 65.1 | 77.6 | Haiku |
| SQL-25: Troubleshoot slow SQL query | MySQL | 84.8 | 79.6 | Luna |

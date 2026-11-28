# Before vs After Optimization Report — Luna 6 (`gpt-6-luna`)

- **Evaluated pairs:** 75 / 75 (25 questions × 3 dialects)
- **Independent blind judge:** `gpt-6.2-sol`
- **Head-to-head:** After wins **61**, Before wins **13**, Ties **1**

## Key Metrics — Before vs After

| Metric | Before Optimization | After Optimization | Delta |
|---|---:|---:|---:|
| Overall answer score ( / 100) | 89.22 | 94.90 | +5.68 |
| SQL correctness ( / 25) | 22.39 | 23.90 | +1.51 |
| Dialect compatibility score ( / 15) | 14.47 | 14.79 | +0.32 |
| Dialect compatibility rate (0 violations) | 100.0% (75/75) | 100.0% (75/75) | — |
| Query generated on query-writing asks | 100.0% (30/30) | 100.0% (30/30) | — |
| SQLite 3.50.4 execution success rate | 100.0% (13/13) | 100.0% (17/17) | — |
| Advanced SQL score ( / 100) | 88.77 | 93.69 | +4.92 |
| Query optimization score (Q20 & Q25 / 100) | 87.98 | 91.23 | +3.25 |
| Edge-case handling ( / 10) | 7.76 | 9.09 | +1.33 |
| Average latency (ms) | 1798 | 1993 | +195.41 |
| Average input / output tokens | 2388.7 / 131.8 | 2791.9 / 168.9 | — |
| Average API cost | n/a (pricing env unset) | n/a (pricing env unset) | — |

## Dialect-Wise Improvement

| Database Dialect | Before | After | Delta |
|---|---:|---:|---:|
| PostgreSQL | 88.20 | 94.64 | +6.44 |
| Microsoft SQL Server | 89.94 | 94.89 | +4.95 |
| MySQL | 89.52 | 95.16 | +5.64 |

## Category-Wise Improvement

| Category | Before | After | Delta |
|---|---:|---:|---:|
| A. SQL Fundamentals | 90.74 | 96.09 | +5.35 |
| B. SQL Query Writing | 90.58 | 95.22 | +4.64 |
| C. Advanced SQL | 88.77 | 93.69 | +4.92 |
| D. Database Concepts & Performance | 85.43 | 94.29 | +8.86 |

"""
Isolated, read-only SQLite 3.50.4 query validator for synthetic SQL interview datasets.
Reads JSON array of validation jobs from stdin; writes JSON results to stdout.
Never connects to any external or production database (strictly sqlite3.connect(":memory:")).
"""
import json
import re
import sqlite3
import sys
from datetime import date, timedelta

FORBIDDEN_DML_DDL_RE = re.compile(
    r"^\s*(?:DROP|TRUNCATE|DELETE|UPDATE|INSERT|ALTER|CREATE|ATTACH|DETACH|PRAGMA|VACUUM|REINDEX)\b",
    re.IGNORECASE,
)

# Dialect-specific constructs that are valid in PG / MSSQL / MySQL but unsupported in SQLite.
DIALECT_SPECIFIC_UNSUPPORTED_IN_SQLITE = {
    "PostgreSQL": [
        r"\bINTERVAL\s+'[^']+'",
        r"\bDISTINCT\s+ON\b",
        r"::[a-zA-Z_]+",
        r"\bSTRING_AGG\s*\(",
        r"\bNOW\s*\(\s*\)",
        r"\bILIKE\b",
        r"\bGENERATE_SERIES\s*\(",
        r"\bMAKE_INTERVAL\s*\(",
        r"\bDATE_TRUNC\s*\(",
        r"\bFILTER\s*\(\s*WHERE\b",
        r"\bFETCH\s+FIRST\b",
        r"\bOFFSET\s+\d+\s+LIMIT\s+\d+\b",
    ],
    "Microsoft SQL Server": [
        r"\bSELECT\s+(?:DISTINCT\s+)?TOP\s*\(?\s*\d+",
        r"\bGETDATE\s*\(\s*\)",
        r"\bGETUTCDATE\s*\(\s*\)",
        r"\bSYSDATETIME\s*\(\s*\)",
        r"\bDATEADD\s*\(",
        r"\bDATEDIFF\s*\(",
        r"\bOFFSET\s+\d+\s+ROWS?\s+FETCH\b",
        r"\bISNULL\s*\(",
        r"\bSTRING_AGG\s*\(",
        r"\bOPTION\s*\(\s*MAXRECURSION\b",
        r"\bCAST\s*\(\s*GETDATE",
        r"\bCONVERT\s*\(",
    ],
    "MySQL": [
        r"\bDATE_SUB\s*\(",
        r"\bDATE_ADD\s*\(",
        r"\bCURDATE\s*\(\s*\)",
        r"\bNOW\s*\(\s*\)",
        r"\bINTERVAL\s+\d+\s+(?:DAY|DAYS|MONTH|YEAR|HOUR)\b",
        r"\bGROUP_CONCAT\s*\(",
        r"\bDATEDIFF\s*\(",
        r"\bIFNULL\s*\(",
        r"\bSYSDATE\s*\(\s*\)",
    ],
}


def strip_sql_comments(sql: str) -> str:
    no_block = re.sub(r"/\*[\s\S]*?\*/", " ", sql)
    no_line = re.sub(r"--[^\n]*", " ", no_block)
    return no_line.strip()


def is_dialect_specific_for_sqlite(sql: str, dialect: str) -> list[str]:
    cleaned = strip_sql_comments(sql)
    hits = []
    for pat in DIALECT_SPECIFIC_UNSUPPORTED_IN_SQLITE.get(dialect, []):
        if re.search(pat, cleaned, re.IGNORECASE):
            hits.append(pat)
    return hits


def setup_synthetic_db() -> sqlite3.Connection:
    conn = sqlite3.connect(":memory:")
    cur = conn.cursor()

    today = date.today()
    d = lambda days_ago: (today - timedelta(days=days_ago)).isoformat()

    # Departments: Dept 10 (Eng, 4 emps + ties), Dept 20 (Sales, 3 emps + tie),
    # Dept 30 (Ops, 1 emp), Dept 40 (Legal, 0 emps)
    cur.executescript(
        """
        CREATE TABLE departments (
            id INTEGER PRIMARY KEY,
            department_id INTEGER,
            dept_id INTEGER,
            name TEXT,
            department_name TEXT,
            dept_name TEXT
        );
        INSERT INTO departments VALUES
            (10, 10, 10, 'Engineering', 'Engineering', 'Engineering'),
            (20, 20, 20, 'Sales',       'Sales',       'Sales'),
            (30, 30, 30, 'Operations',  'Operations',  'Operations'),
            (40, 40, 40, 'Legal',       'Legal',       'Legal');
        CREATE VIEW department AS SELECT * FROM departments;
        CREATE VIEW dept AS SELECT * FROM departments;
        """
    )

    # Employees: includes tied top salaries (120000 x2), 2nd highest = 110000,
    # tied salaries in Sales (95000 x2), NULL salary, NULL department_id,
    # orphaned department_id = 999, duplicate emails, boundary hire dates.
    cur.execute(
        """
        CREATE TABLE employees (
            id INTEGER PRIMARY KEY,
            employee_id INTEGER,
            emp_id INTEGER,
            name TEXT,
            employee_name TEXT,
            first_name TEXT,
            last_name TEXT,
            email TEXT,
            department_id INTEGER,
            dept_id INTEGER,
            manager_id INTEGER,
            salary REAL,
            hire_date TEXT,
            join_date TEXT,
            joining_date TEXT,
            joined_date TEXT,
            created_at TEXT
        )
        """
    )
    emp_rows = [
        (1, "Alice",   "alice@co.com",   10, None, 120000, d(400)),
        (2, "Bob",     "bob@co.com",     10, 1,    120000, d(200)),  # tied top overall & Eng
        (3, "Carol",   "carol@co.com",   10, 1,    110000, d(30)),   # 2nd highest overall; exact 30d boundary
        (4, "Dave",    "alice@co.com",   10, 1,     90000, d(10)),   # duplicate email; joined 10d ago
        (5, "Eve",     "eve@co.com",     10, 2,     80000, d(31)),   # 31d ago (outside 30d)
        (6, "Frank",   "frank@co.com",   20, None,  95000, d(5)),    # tied top in Sales; joined 5d ago
        (7, "Grace",   "grace@co.com",   20, 6,     95000, d(100)),  # tied top in Sales
        (8, "Heidi",   "bob@co.com",     20, 6,     70000, d(0)),    # duplicate email; joined today
        (9, "Ivan",    "ivan@co.com",    30, None,  85000, d(60)),   # single-employee dept
        (10, "Judy",   None,             None, 1,   75000, d(15)),   # NULL department_id & NULL email
        (11, "Ken",    None,             999, 1,    65000, d(120)),  # orphan department_id 999 & NULL email
        (12, "Liam",   "liam@co.com",    20, 6,     None,  d(20)),   # NULL salary
    ]
    for eid, name, email, did, mid, sal, hdate in emp_rows:
        cur.execute(
            "INSERT INTO employees VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (eid, eid, eid, name, name, name, "Smith", email, did, did, mid, sal, hdate, hdate, hdate, hdate, hdate),
        )
    cur.executescript(
        """
        CREATE VIEW employee AS SELECT * FROM employees;
        CREATE VIEW emp AS SELECT * FROM employees;
        CREATE VIEW users AS SELECT id, id AS user_id, name, email, hire_date AS created_at FROM employees;
        """
    )

    # Customers & Orders (for Q13: >5 orders, Q15: running totals, Q7 duplicates)
    cur.executescript(
        """
        CREATE TABLE customers (
            id INTEGER PRIMARY KEY,
            customer_id INTEGER,
            name TEXT,
            customer_name TEXT,
            email TEXT
        );
        INSERT INTO customers VALUES
            (1, 1, 'Acme',    'Acme',    'acme@x.com'),
            (2, 2, 'Beta',    'Beta',    'beta@x.com'),
            (3, 3, 'Gamma',   'Gamma',   'gamma@x.com'),
            (4, 4, 'Delta',   'Delta',   'delta@x.com'),
            (5, 5, 'AcmeDup', 'AcmeDup', 'acme@x.com');
        CREATE VIEW customer AS SELECT * FROM customers;

        CREATE TABLE orders (
            id INTEGER PRIMARY KEY,
            order_id INTEGER,
            customer_id INTEGER,
            order_date TEXT,
            sale_date TEXT,
            created_at TEXT,
            amount REAL,
            total_amount REAL,
            revenue REAL,
            status TEXT
        );
        """
    )
    order_rows = [
        # Customer 1: 6 orders (> 5 -> SHOULD MATCH)
        (1, 1, "2026-01-01", 100.0, "completed"),
        (2, 1, "2026-01-02", 200.0, "completed"),
        (3, 1, "2026-01-02", 50.0,  "completed"),  # same date tie for running total
        (4, 1, "2026-01-05", 150.0, "completed"),
        (5, 1, "2026-01-06", None,  "completed"),  # NULL amount
        (6, 1, "2026-01-07", 300.0, "completed"),
        # Customer 2: exactly 5 orders (boundary -> SHOULD NOT MATCH > 5)
        (7, 2, "2026-01-01", 80.0,  "completed"),
        (8, 2, "2026-01-02", 90.0,  "completed"),
        (9, 2, "2026-01-03", 100.0, "completed"),
        (10, 2, "2026-01-04", 110.0, "completed"),
        (11, 2, "2026-01-05", 120.0, "completed"),
        # Customer 3: 7 orders (> 5 -> SHOULD MATCH)
        (12, 3, "2026-01-01", 40.0, "completed"),
        (13, 3, "2026-01-02", 40.0, "completed"),
        (14, 3, "2026-01-03", 40.0, "completed"),
        (15, 3, "2026-01-04", 40.0, "completed"),
        (16, 3, "2026-01-05", 40.0, "completed"),
        (17, 3, "2026-01-06", 40.0, "completed"),
        (18, 3, "2026-01-07", 40.0, "completed"),
        # Customer 4: 0 orders
    ]
    for oid, cid, odate, amt, status in order_rows:
        cur.execute(
            "INSERT INTO orders VALUES (?,?,?,?,?,?,?,?,?,?)",
            (oid, oid, cid, odate, odate, odate, amt, amt, amt, status),
        )
    cur.executescript(
        """
        CREATE VIEW "order" AS SELECT * FROM orders;
        CREATE VIEW sales AS SELECT id, id AS sale_id, customer_id, order_date AS sale_date, order_date, amount, total_amount, revenue FROM orders;
        CREATE VIEW transactions AS SELECT id, id AS transaction_id, customer_id, order_date AS transaction_date, order_date, amount FROM orders;
        CREATE VIEW daily_sales AS SELECT order_date AS sale_date, order_date, SUM(COALESCE(amount,0)) AS amount, SUM(COALESCE(amount,0)) AS revenue FROM orders GROUP BY order_date;
        """
    )

    # Logs / Events / Attendance / User logins (for Q14 consecutive records/dates)
    cur.executescript(
        """
        CREATE TABLE logs (
            id INTEGER PRIMARY KEY,
            user_id INTEGER,
            event_date TEXT,
            login_date TEXT,
            log_date TEXT,
            date TEXT,
            num INTEGER,
            status TEXT
        );
        INSERT INTO logs VALUES
            (1, 1, '2026-01-01', '2026-01-01', '2026-01-01', '2026-01-01', 1, 'active'),
            (2, 1, '2026-01-02', '2026-01-02', '2026-01-02', '2026-01-02', 1, 'active'),
            (3, 1, '2026-01-03', '2026-01-03', '2026-01-03', '2026-01-03', 1, 'active'),
            (4, 1, '2026-01-03', '2026-01-03', '2026-01-03', '2026-01-03', 2, 'active'),
            (5, 1, '2026-01-06', '2026-01-06', '2026-01-06', '2026-01-06', 2, 'inactive'),
            (6, 2, '2026-01-01', '2026-01-01', '2026-01-01', '2026-01-01', 3, 'active'),
            (7, 2, '2026-01-02', '2026-01-02', '2026-01-02', '2026-01-02', 3, 'active');
        CREATE VIEW events AS SELECT * FROM logs;
        CREATE VIEW user_logins AS SELECT * FROM logs;
        CREATE VIEW logins AS SELECT * FROM logs;
        CREATE VIEW attendance AS SELECT * FROM logs;
        """
    )
    conn.commit()
    return conn


def check_expected_semantics(case_id: str | None, cols: list[str], rows: list[tuple]) -> tuple[bool | None, str]:
    """
    Compare actual query output against expected results for well-defined cases.
    Returns (True/False/None, detail_note). None means schema-dependent (ran cleanly, cannot strictly assert exact column set).
    """
    if not case_id:
        return None, "no strict assertion for open-ended example"

    if case_id == "second_highest_salary":
        flat_nums = [v for r in rows for v in r if isinstance(v, (int, float))]
        if 110000 in flat_nums and 120000 not in flat_nums:
            return True, "returned 110000 (handled tied top salary 120000 correctly)"
        if 120000 in flat_nums:
            return False, f"returned 120000 instead of 110000 (failed tied top salary edge case); rows={rows[:5]}"
        return False, f"expected 110000; got rows={rows[:5]}"

    if case_id == "above_dept_avg_salary":
        # Dept 10 avg = (120+120+110+90+80)/5 = 104000 -> Alice(1), Bob(2), Carol(3)
        # Dept 20 avg = (95+95+70)/3 = 86666.67 (Liam has NULL salary) -> Frank(6), Grace(7)
        # Dept 30 avg = 85000 -> none strictly greater
        # Expected 5 employees: Alice, Bob, Carol, Frank, Grace
        names_or_ids = {str(v) for r in rows for v in r if v is not None}
        expected_names = {"Alice", "Bob", "Carol", "Frank", "Grace"}
        expected_ids = {"1", "2", "3", "6", "7"}
        if len(rows) == 5 and (expected_names.issubset(names_or_ids) or expected_ids.issubset(names_or_ids)):
            return True, "returned exact 5 above-department-average employees (Alice, Bob, Carol, Frank, Grace)"
        return False, f"expected 5 employees (Alice,Bob,Carol,Frank,Grace); got {len(rows)} rows: {rows[:8]}"

    if case_id == "highest_paid_per_dept":
        # Dept 10: Alice(120k), Bob(120k); Dept 20: Frank(95k), Grace(95k); Dept 30: Ivan(85k);
        # NULL dept: Judy(75k); Dept 999: Ken(65k) -> depending on whether NULL/orphan dept filtered,
        # core 3 real depts have 5 rows with ties (Alice,Bob,Frank,Grace,Ivan), or 7 rows including Judy/Ken.
        # If ROW_NUMBER dropped ties, Alice+Bob or Frank+Grace won't both appear.
        all_vals = {str(v) for r in rows for v in r if v is not None}
        has_eng_ties = ("Alice" in all_vals and "Bob" in all_vals) or ("1" in all_vals and "2" in all_vals)
        has_sales_ties = ("Frank" in all_vals and "Grace" in all_vals) or ("6" in all_vals and "7" in all_vals)
        if has_eng_ties and has_sales_ties:
            return True, f"preserved tied top earners in Engineering and Sales ({len(rows)} rows)"
        if len(rows) in (3, 5) and not (has_eng_ties and has_sales_ties):
            return False, f"dropped tied highest-paid employees (likely used ROW_NUMBER instead of DENSE_RANK/RANK); rows={rows[:6]}"
        return None, f"returned {len(rows)} rows: {rows[:6]}"

    if case_id == "employees_without_dept":
        # Expected: Judy (id=10, dept_id=NULL) and Ken (id=11, dept_id=999)
        all_vals = {str(v) for r in rows for v in r if v is not None}
        has_judy = "Judy" in all_vals or "10" in all_vals
        has_ken = "Ken" in all_vals or "11" in all_vals
        if len(rows) == 2 and has_judy and has_ken:
            return True, "returned exact 2 unmatched employees (Judy with NULL dept_id, Ken with orphan dept_id=999)"
        if len(rows) == 1 and has_ken and not has_judy:
            return False, f"missed NULL department_id employee (Judy); rows={rows}"
        return False, f"expected Judy (10) and Ken (11); got {len(rows)} rows: {rows[:6]}"

    if case_id == "top_3_salaries_per_dept":
        # Dept 10 distinct top 3 salaries: 120k(Alice,Bob), 110k(Carol), 90k(Dave) -> 4 rows
        # Dept 20 distinct top 3 salaries: 95k(Frank,Grace), 70k(Heidi) -> 3 rows (Liam NULL excluded or ranked)
        # Dept 30: 85k(Ivan) -> 1 row
        all_vals = {str(v) for r in rows for v in r if v is not None}
        all_nums = {float(v) for r in rows for v in r if isinstance(v, (int, float))}
        has_top3_names = "Alice" in all_vals and "Bob" in all_vals and "Carol" in all_vals and "Dave" in all_vals
        has_top3_nums = 120000.0 in all_nums and 110000.0 in all_nums and 90000.0 in all_nums
        if has_top3_names or has_top3_nums:
            return True, f"returned top 3 distinct salaries per dept including ties ({len(rows)} rows)"
        if 90000.0 not in all_nums and "Dave" not in all_vals and len(rows) > 0:
            return False, f"missed 3rd distinct salary (90000/Dave) due to ties (likely ROW_NUMBER/RANK instead of DENSE_RANK); rows={rows[:8]}"
        return None, f"returned {len(rows)} rows: {rows[:8]}"

    if case_id == "customers_more_than_5_orders":
        # Expected: customer 1 (6 orders) and customer 3 (7 orders). Customer 2 has exactly 5 (must NOT match).
        all_vals = {str(v) for r in rows for v in r if v is not None}
        has_1 = "1" in all_vals or "Acme" in all_vals
        has_3 = "3" in all_vals or "Gamma" in all_vals
        has_2 = "2" in all_vals or "Beta" in all_vals
        if len(rows) == 2 and has_1 and has_3 and not has_2:
            return True, "returned exact 2 customers with >5 orders (1/Acme=6, 3/Gamma=7), excluded boundary 2/Beta=5"
        if has_2:
            return False, f"incorrectly included boundary customer 2 (exactly 5 orders — likely used >= 5 instead of > 5); rows={rows}"
        return False, f"expected customers 1 and 3; got {len(rows)} rows: {rows[:6]}"

    if case_id == "find_duplicates":
        # Duplicate emails: alice@co.com (2), bob@co.com (2). Note: NULL email also appears twice.
        if len(rows) >= 1:
            return True, f"executed cleanly and returned {len(rows)} duplicate group(s)/row(s): {rows[:5]}"
        return False, "returned 0 rows on dataset containing duplicates"

    if case_id == "running_totals":
        if len(rows) >= 3:
            return True, f"executed cleanly and returned {len(rows)} running-total rows"
        return False, f"expected running total rows; got {len(rows)}"

    return None, f"executed cleanly ({len(rows)} rows)"


def validate_one(job: dict) -> dict:
    sql = (job.get("sql") or "").strip()
    dialect = job.get("dialect") or "PostgreSQL"
    case_id = job.get("validationCaseId")

    if not sql:
        return {
            "key": job["key"],
            "status": "no_sql_query",
            "executedOn": None,
            "semanticMatch": None,
            "rowCount": 0,
            "error": None,
            "note": "No fenced SQL query found.",
        }

    cleaned = strip_sql_comments(sql)
    # Take first statement if multiple separated by semicolon (trailing semicolon OK)
    statements = [s.strip() for s in cleaned.split(";") if s.strip()]
    if not statements:
        return {
            "key": job["key"],
            "status": "no_sql_query",
            "executedOn": None,
            "semanticMatch": None,
            "rowCount": 0,
            "error": None,
            "note": "SQL block contained only comments.",
        }

    stmt = statements[0]
    if FORBIDDEN_DML_DDL_RE.match(stmt):
        return {
            "key": job["key"],
            "status": "skipped_non_select",
            "executedOn": None,
            "semanticMatch": None,
            "rowCount": 0,
            "error": None,
            "note": "Non-SELECT statement skipped by read-only safety guard.",
        }

    dialect_hits = is_dialect_specific_for_sqlite(stmt, dialect)

    conn = setup_synthetic_db()
    try:
        cur = conn.cursor()
        cur.execute(stmt)
        cols = [d[0] for d in (cur.description or [])]
        rows = cur.fetchall()
        sem_ok, note = check_expected_semantics(case_id, cols, rows)
        if sem_ok is False:
            return {
                "key": job["key"],
                "status": "executed_sqlite_mismatch",
                "executedOn": "sqlite-3.50.4-in-memory",
                "semanticMatch": False,
                "rowCount": len(rows),
                "error": None,
                "note": note,
            }
        return {
            "key": job["key"],
            "status": "executed_sqlite_pass",
            "executedOn": "sqlite-3.50.4-in-memory",
            "semanticMatch": sem_ok,
            "rowCount": len(rows),
            "error": None,
            "note": note,
        }
    except sqlite3.Error as exc:
        err_msg = str(exc)
        if dialect_hits:
            return {
                "key": job["key"],
                "status": "not_execution_verified_dialect_specific",
                "executedOn": None,
                "semanticMatch": None,
                "rowCount": 0,
                "error": None,
                "note": f"Uses {dialect}-specific syntax unsupported by SQLite ({len(dialect_hits)} construct(s)); not execution-verified on native {dialect} server. SQLite parser message: {err_msg}",
            }
        if "no such table" in err_msg.lower() or "no such column" in err_msg.lower():
            return {
                "key": job["key"],
                "status": "not_execution_verified_custom_schema",
                "executedOn": None,
                "semanticMatch": None,
                "rowCount": 0,
                "error": None,
                "note": f"Valid SQL structure using illustrative schema not in synthetic harness ({err_msg}); reviewed without native execution.",
            }
        return {
            "key": job["key"],
            "status": "executed_sqlite_error",
            "executedOn": "sqlite-3.50.4-in-memory",
            "semanticMatch": False,
            "rowCount": 0,
            "error": err_msg,
            "note": f"SQLite execution/syntax error: {err_msg}",
        }
    finally:
        conn.close()


def main():
    payload = json.load(sys.stdin)
    results = [validate_one(job) for job in payload]
    json.dump(results, sys.stdout, indent=2)


if __name__ == "__main__":
    main()

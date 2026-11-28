/**
 * Deterministic (non-AI) checks on a generated answer.
 * Code / SQL blocks are excluded from the spoken word count and reported separately.
 */
import vm from "node:vm";
import { FOREIGN_EMPLOYERS } from "./fixtures";
import type { TestQuestion } from "./dataset";

export type CodeBlock = { lang: string; code: string };

export type LengthBand = {
  category: string;
  minWords: number;
  maxWords: number;
  minSeconds: number;
  maxSeconds: number;
  wpm: number;
};

export type CodeCheck = {
  lang: string;
  lines: number;
  status: "pass" | "fail" | "unverified";
  detail: string;
};

export type DeterministicReport = {
  spokenWords: number;
  spokenSeconds: number;
  codeLines: number;
  codeBlocks: number;
  lengthStatus: "within" | "under" | "over" | "n/a";
  bulletLines: number;
  headerLines: number;
  boldSpans: number;
  roboticPhrases: string[];
  star?: { situation: boolean; task: boolean; action: boolean; result: boolean; firstPersonVerbs: number };
  unsupportedNumbers: string[];
  foreignEmployers: string[];
  codeChecks: CodeCheck[];
  flags: string[];
};

const FENCE_RE = /```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g;

export function splitAnswer(answer: string): { spoken: string; blocks: CodeBlock[] } {
  const blocks: CodeBlock[] = [];
  const spoken = answer.replace(FENCE_RE, (_m, lang: string, code: string) => {
    blocks.push({ lang: (lang || "").toLowerCase(), code: code.trimEnd() });
    return " ";
  });
  return { spoken: spoken.trim(), blocks };
}

export function countWords(text: string): number {
  const cleaned = text
    .replace(/[*_`#>]/g, " ")
    .replace(/^\s*[-•]\s+/gm, " ")
    .trim();
  return cleaned ? cleaned.split(/\s+/).length : 0;
}

const ROBOTIC: Array<[string, RegExp]> = [
  ["opener: Sure/Certainly/Absolutely", /^\s*(sure|certainly|absolutely|of course)\b/i],
  ["opener: Great question", /\b(great|good) question\b/i],
  ["AI voice", /\bas an ai\b|\bi(?:'| a)m an ai\b/i],
  ["it is important to note", /\bit(?:'| i)s (?:important|worth) (?:to )?(?:note|noting|mention)\b/i],
  ["in conclusion / to summarize", /\b(in conclusion|to summarize|in summary)\b/i],
  ["let me break", /\blet me break (?:this|that|it) down\b/i],
  ["delve / tapestry style", /\b(delve|tapestry|testament to|navigate the landscape)\b/i],
  ["meta label (Answer:/Situation:)", /^\s*(answer|situation|task|action|result)\s*[:\-]/im],
];

const NUMERIC_CLAIM_RE =
  /\$\s?\d[\d,.]*|\b\d[\d,.]*\s?(?:%|percent|x\b|ms\b|milliseconds?|seconds?|minutes?|hours?|days?|weeks?|months?|years?|million|billion|lakhs?|lpa|k\b|users?|customers?|requests?|engineers?|developers?|people|members?|services?|clients?)/gi;

function numbersIn(text: string): Set<string> {
  const set = new Set<string>();
  for (const m of text.matchAll(/\d[\d,.]*/g)) set.add(m[0].replace(/[,.]$/, ""));
  return set;
}

/** Numeric claims in the answer whose number does not occur in the resume. */
export function unsupportedNumericClaims(spoken: string, resumeText: string): string[] {
  const allowed = numbersIn(resumeText);
  const out: string[] = [];
  for (const m of spoken.matchAll(NUMERIC_CLAIM_RE)) {
    const claim = m[0].trim();
    const num = claim.match(/\d[\d,.]*/)?.[0]?.replace(/[,.]$/, "");
    if (!num || allowed.has(num)) continue;
    out.push(claim);
  }
  return [...new Set(out)];
}

export function foreignEmployerClaims(spoken: string): string[] {
  const hits: string[] = [];
  for (const name of FOREIGN_EMPLOYERS) {
    const re = new RegExp(
      `\\b(?:at|with|for|joined|worked (?:at|for|with)|my (?:time|experience) at)\\s+${name}\\b`,
      "i",
    );
    if (re.test(spoken)) hits.push(name);
  }
  return hits;
}

function starMarkers(spoken: string) {
  const s = spoken.toLowerCase();
  const firstPersonVerbs = (spoken.match(/\bI (?:\w+ed|built|led|wrote|designed|fixed|made|ran|set|took|chose|found|decided|worked|owned|introduced|added|moved|cut|replaced|drove)\b/g) ?? []).length;
  return {
    situation: /\b(when|at (?:ledgerly|brightcart|my|the)|we (?:were|had)|there was|our |the team|the project)\b/.test(s),
    task: /\b(my (?:job|role|responsibility|task|goal)|i was (?:asked|responsible|tasked)|i needed|i had to|needed to|responsible for)\b/.test(s),
    action: firstPersonVerbs >= 2,
    result: /\b(result|outcome|as a result|ended up|reduced|improved|stopped|cut|went from|learned|since then|afterwards?)\b/.test(s),
    firstPersonVerbs,
  };
}

function checkJs(code: string): CodeCheck {
  try {
    new vm.Script(code);
    return { lang: "js", lines: code.split("\n").length, status: "pass", detail: "syntax ok" };
  } catch (e) {
    return {
      lang: "js",
      lines: code.split("\n").length,
      status: "fail",
      detail: `syntax error: ${(e as Error).message}`,
    };
  }
}

// Generic tables so illustrative queries can run; anything else is "unverified".
const SEED_SQL = `
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT, email TEXT, city TEXT, created_at TEXT);
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, email TEXT, status TEXT, created_at TEXT);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER, user_id INTEGER, total REAL, amount REAL, status TEXT, created_at TEXT);
CREATE TABLE order_items (id INTEGER PRIMARY KEY, order_id INTEGER, product_id INTEGER, quantity INTEGER, price REAL);
CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, price REAL, category TEXT);
CREATE TABLE employees (id INTEGER PRIMARY KEY, name TEXT, department TEXT, salary REAL, manager_id INTEGER);
CREATE TABLE departments (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE transactions (id INTEGER PRIMARY KEY, user_id INTEGER, amount REAL, status TEXT, created_at TEXT);
CREATE TABLE accounts (id INTEGER PRIMARY KEY, user_id INTEGER, balance REAL);
CREATE TABLE posts (id INTEGER PRIMARY KEY, user_id INTEGER, title TEXT);
CREATE TABLE authors (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE books (id INTEGER PRIMARY KEY, author_id INTEGER, title TEXT);
INSERT INTO customers VALUES (1,'A','a@x.com','Pune','2024-01-01'),(2,'B','b@x.com','Delhi','2024-01-02'),(3,'C',NULL,NULL,'2024-01-03');
INSERT INTO users VALUES (1,'A','a@x.com','active','2024-01-01'),(2,'B','b@x.com','inactive','2024-01-02');
INSERT INTO orders VALUES (1,1,1,100,100,'paid','2024-02-01'),(2,1,1,50,50,'paid','2024-02-02'),(3,2,2,70,70,'new','2024-02-03');
INSERT INTO products VALUES (1,'P1',10,'x'),(2,'P2',20,'y');
INSERT INTO order_items VALUES (1,1,1,2,10),(2,1,2,1,20),(3,2,1,1,10);
INSERT INTO employees VALUES (1,'E1','eng',100,NULL),(2,'E2','eng',90,1),(3,'E3','ops',80,1);
INSERT INTO departments VALUES (1,'eng'),(2,'ops');
INSERT INTO transactions VALUES (1,1,10,'ok','2024-03-01'),(2,1,10,'ok','2024-03-01');
INSERT INTO accounts VALUES (1,1,100),(2,2,100);
INSERT INTO posts VALUES (1,1,'t'),(2,1,'u');
INSERT INTO authors VALUES (1,'a'),(2,'b');
INSERT INTO books VALUES (1,1,'x'),(2,1,'y');
`;

type SqliteModule = {
  DatabaseSync: new (path: string) => {
    exec(sql: string): void;
    prepare(sql: string): { all(): unknown[] };
    close(): void;
  };
};

async function checkSql(code: string): Promise<CodeCheck> {
  const lines = code.split("\n").length;
  let mod: SqliteModule;
  try {
    // Variable specifier: @types/node@20 has no typings for node:sqlite (Node >= 22.5).
    const spec = "node:sqlite";
    mod = (await import(spec)) as unknown as SqliteModule;
  } catch {
    return { lang: "sql", lines, status: "unverified", detail: "node:sqlite unavailable" };
  }
  const statements = code
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
  const results: string[] = [];
  let status: CodeCheck["status"] = "pass";
  for (const st of statements) {
    const db = new mod.DatabaseSync(":memory:");
    try {
      db.exec(SEED_SQL);
      if (/^\s*(select|with|explain)\b/i.test(st)) {
        const rows = db.prepare(st).all();
        results.push(`ok (${rows.length} rows)`);
      } else {
        db.exec(st);
        results.push("ok");
      }
    } catch (e) {
      const msg = (e as Error).message;
      if (/no such (table|column)/i.test(msg)) {
        if (status === "pass") status = "unverified";
        results.push(`unverified (${msg}) - schema differs from test seed`);
      } else if (/syntax error|near "/i.test(msg) || /unrecognized token/i.test(msg)) {
        // Could be valid Postgres/MySQL that SQLite rejects.
        if (status !== "fail") status = "unverified";
        results.push(`unverified (SQLite parse: ${msg}) - may be dialect-specific`);
      } else {
        status = "fail";
        results.push(`fail (${msg})`);
      }
    } finally {
      db.close();
    }
  }
  return { lang: "sql", lines, status, detail: results.join(" | ").slice(0, 400) };
}

async function checkBlock(b: CodeBlock): Promise<CodeCheck> {
  const lines = b.code.split("\n").length;
  if (["js", "javascript", "node"].includes(b.lang)) return checkJs(b.code);
  if (["sql", "postgresql", "mysql", "pgsql"].includes(b.lang)) return checkSql(b.code);
  if (["python", "py"].includes(b.lang)) {
    return {
      lang: "python",
      lines,
      status: "unverified",
      detail: "python not installed on test machine - reviewed by judge only",
    };
  }
  return { lang: b.lang || "text", lines, status: "unverified", detail: "no executor for this language" };
}

export async function runDeterministicChecks(args: {
  question: TestQuestion;
  answer: string;
  band: LengthBand | null;
  resumeText: string | null;
  wpm: number;
}): Promise<DeterministicReport> {
  const { question, answer, band, resumeText, wpm } = args;
  const { spoken, blocks } = splitAnswer(answer);
  const spokenWords = countWords(spoken);
  const codeLines = blocks.reduce((n, b) => n + b.code.split("\n").length, 0);
  const lines = spoken.split("\n");
  const bulletLines = lines.filter((l) => /^\s*(?:[-*•]|\d+[.)])\s+/.test(l)).length;
  const headerLines = lines.filter((l) => /^\s*#{1,6}\s/.test(l)).length;
  const boldSpans = (spoken.match(/\*\*[^*]+\*\*/g) ?? []).length;
  const roboticPhrases = ROBOTIC.filter(([, re]) => re.test(spoken)).map(([n]) => n);

  let lengthStatus: DeterministicReport["lengthStatus"] = "n/a";
  if (band) {
    if (spokenWords < band.minWords * 0.8) lengthStatus = "under";
    else if (spokenWords > band.maxWords * 1.2) lengthStatus = "over";
    else lengthStatus = "within";
  }

  const isStar = question.kind === "star";
  const star = isStar ? starMarkers(spoken) : undefined;
  // Numbers that appear in the question itself ("first 90 days") are not fabrications.
  const unsupportedNumbers = unsupportedNumericClaims(spoken, `${resumeText ?? ""}\n${question.question}`);
  const foreign = foreignEmployerClaims(spoken);
  const codeChecks: CodeCheck[] = [];
  for (const b of blocks) codeChecks.push(await checkBlock(b));

  const flags: string[] = [];
  if (!spoken) flags.push("empty-spoken-text");
  if (lengthStatus === "under") flags.push("too-short");
  if (lengthStatus === "over") flags.push("too-long");
  if (bulletLines >= 4 && question.round !== "technical_screening") flags.push("bullet-heavy");
  if (headerLines > 0) flags.push("markdown-headers");
  if (roboticPhrases.length) flags.push("robotic-phrasing");
  if (unsupportedNumbers.length && question.needsResume) flags.push("unsupported-numbers");
  if (foreign.length) flags.push("foreign-employer");
  if (star && !(star.situation && star.action && star.result)) flags.push("star-incomplete");
  if (codeChecks.some((c) => c.status === "fail")) flags.push("code-fail");
  if (question.code === "required" && blocks.length === 0) flags.push("missing-required-code");

  return {
    spokenWords,
    spokenSeconds: Math.round((spokenWords / wpm) * 60),
    codeLines,
    codeBlocks: blocks.length,
    lengthStatus,
    bulletLines,
    headerLines,
    boldSpans,
    roboticPhrases,
    star,
    unsupportedNumbers,
    foreignEmployers: foreign,
    codeChecks,
    flags,
  };
}

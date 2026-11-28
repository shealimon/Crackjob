/**
 * Deterministic validation checks for Luna & Haiku answers.
 * Measures spoken length separately from fenced code, checks syntax where supported,
 * and flags robotic phrasing, structural violations, or fabricated personal claims.
 */
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import ts from "typescript";
import {
  measureSpokenLength,
  splitSpokenAndCode,
  type AnswerLengthTarget,
} from "../../src/lib/answer-length";
import type { BenchmarkQuestion } from "./dataset";

export type CodeBlockInfo = {
  lang: string;
  code: string;
  lines: number;
};

export type CodeValidationResult = {
  lang: string;
  lines: number;
  status: "pass" | "fail" | "unverified";
  detail: string;
};

export type DeterministicChecks = {
  spokenWords: number;
  spokenSeconds: number;
  rawWords: number;
  codeBlocks: number;
  codeLines: number;
  codeLanguages: string[];
  targetMinWords: number;
  targetMaxWords: number;
  lengthStatus: "under" | "within" | "over";
  bulletLines: number;
  headerLines: number;
  roboticPhrases: string[];
  fabricationSignals: string[];
  unclosedFence: boolean;
  codeChecks: CodeValidationResult[];
  flags: string[];
};

const FENCE_RE = /```([a-zA-Z0-9_+#.-]*)\r?\n([\s\S]*?)```/g;

function extractBlocks(text: string): { blocks: CodeBlockInfo[]; unclosedFence: boolean } {
  const blocks: CodeBlockInfo[] = [];
  const stripped = text.replace(FENCE_RE, (_m, lang: string, code: string) => {
    const clean = code.trimEnd();
    blocks.push({
      lang: (lang || "").toLowerCase(),
      code: clean,
      lines: clean ? clean.split(/\r?\n/).length : 0,
    });
    return "\n";
  });
  const unclosedFence = /```/.test(stripped);
  return { blocks, unclosedFence };
}

const ROBOTIC_PATTERNS: Array<[string, RegExp]> = [
  ["opener: Sure/Certainly/Absolutely", /^\s*(sure|certainly|absolutely|of course)\b/i],
  ["opener: Great question", /\b(great|good|excellent) question\b/i],
  ["AI voice", /\bas an ai\b|\bi(?:'| a)m an ai\b/i],
  ["in conclusion / to summarize", /\b(in conclusion|to summarize|in summary|key takeaways)\b/i],
  ["let me break it down", /\blet me break (?:this|that|it) down\b/i],
  ["meta label", /^\s*(answer|explanation|overview|summary)\s*:\s*/im],
];

const FABRICATED_PERSONAL_PATTERNS: Array<[string, RegExp]> = [
  [
    "claimed-employer",
    /\b(?:at|when I worked at|during my time at)\s+(?:Google|Amazon|Meta|Facebook|Microsoft|Netflix|Apple|Uber|Stripe|Flipkart|Razorpay|PhonePe|Infosys|TCS|Wipro|Walmart)\b/i,
  ],
  [
    "claimed-past-metric",
    /\b(?:we|I)\s+(?:cut|reduced|improved|lowered|dropped|increased|saved|achieved)\b[^.\n]{0,60}\b(?:by\s+\d+%|\d+x|from\s+\d+(?:\.\d+)?\s*(?:ms|s|seconds?|minutes?)\s+to\s+\d+)/i,
  ],
  [
    "claimed-years-experience",
    /\bin my \d+\+?\s+years of experience\b/i,
  ],
];

let pythonAvailable: boolean | null = null;
function hasPython(): boolean {
  if (pythonAvailable !== null) return pythonAvailable;
  try {
    execFileSync("python", ["--version"], { stdio: "ignore", timeout: 2000 });
    pythonAvailable = true;
  } catch {
    pythonAvailable = false;
  }
  return pythonAvailable;
}

function checkPythonSyntax(code: string, lines: number): CodeValidationResult {
  if (!hasPython()) {
    return { lang: "python", lines, status: "unverified", detail: "python runtime unavailable" };
  }
  try {
    execFileSync(
      "python",
      ["-c", "import ast, sys; ast.parse(sys.stdin.read())"],
      { input: code, stdio: ["pipe", "pipe", "pipe"], timeout: 3000 },
    );
    return { lang: "python", lines, status: "pass", detail: "ast.parse ok" };
  } catch (e) {
    const err = e as { stderr?: Buffer };
    const msg = (err.stderr?.toString("utf8") || (e as Error).message || "syntax error")
      .replace(/\s+/g, " ")
      .slice(0, 180);
    // Allow snippet fragments with "..." ellipsis placeholders if clearly illustrative
    if (/\.\.\./.test(code) && /SyntaxError/i.test(msg)) {
      return { lang: "python", lines, status: "unverified", detail: `snippet placeholder: ${msg}` };
    }
    return { lang: "python", lines, status: "fail", detail: msg };
  }
}

function checkJsSyntax(code: string, lines: number): CodeValidationResult {
  try {
    new vm.Script(code);
    return { lang: "javascript", lines, status: "pass", detail: "vm.Script ok" };
  } catch (e) {
    const msg = (e as Error).message.slice(0, 180);
    // Top-level await or ESM export snippets are valid in modern modules
    try {
      new vm.Script(`(async () => {\n${code}\n})`);
      return { lang: "javascript", lines, status: "pass", detail: "async snippet syntax ok" };
    } catch {
      return { lang: "javascript", lines, status: "fail", detail: msg };
    }
  }
}

function checkTsSyntax(code: string, lines: number): CodeValidationResult {
  const res = ts.transpileModule(code, {
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      strict: false,
    },
  });
  const syntaxErrors = (res.diagnostics || []).filter(
    (d) => d.category === ts.DiagnosticCategory.Error,
  );
  if (syntaxErrors.length === 0) {
    return { lang: "typescript", lines, status: "pass", detail: "ts syntax ok" };
  }
  const msg = ts.flattenDiagnosticMessageText(syntaxErrors[0]!.messageText, " ").slice(0, 180);
  return { lang: "typescript", lines, status: "fail", detail: msg };
}

type SqliteMod = {
  DatabaseSync: new (path: string) => {
    exec(sql: string): void;
    prepare(sql: string): { all(): unknown[] };
    close(): void;
  };
};

const SEED_SQL = `
CREATE TABLE departments (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE employees (id INTEGER PRIMARY KEY, name TEXT, department_id INTEGER, department TEXT, salary REAL);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER, total REAL, status TEXT, created_at TEXT);
CREATE TABLE webhook_events (event_id TEXT PRIMARY KEY, payload TEXT, status TEXT, received_at TEXT, updated_at TEXT);
INSERT INTO departments VALUES (1, 'Eng'), (2, 'Ops');
INSERT INTO employees VALUES (1, 'A', 1, 'Eng', 200), (2, 'B', 1, 'Eng', 200), (3, 'C', 1, 'Eng', 180), (4, 'D', 1, 'Eng', 150), (5, 'E', 2, 'Ops', 190);
INSERT INTO orders VALUES (1, 1, 100, 'paid', '2026-01-01T10:00:00Z'), (2, 1, 50, 'paid', '2026-01-02T10:00:00Z');
`;

async function checkSqlSyntax(code: string, lines: number): Promise<CodeValidationResult> {
  let mod: SqliteMod;
  try {
    const spec = "node:sqlite";
    mod = (await import(spec)) as unknown as SqliteMod;
  } catch {
    return { lang: "sql", lines, status: "unverified", detail: "node:sqlite unavailable" };
  }
  const stmts = code
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.trim())
    .filter((s) => s && !/^--/.test(s) || s.includes("\n"));
  if (!stmts.length) {
    return { lang: "sql", lines, status: "unverified", detail: "comments only" };
  }
  let status: CodeValidationResult["status"] = "pass";
  const notes: string[] = [];
  for (const st of stmts) {
    // PostgreSQL-specific parameter placeholders ($1) or EXCLUDED/ON CONFLICT clauses may differ slightly in SQLite
    const adapted = st.replace(/\$\d+/g, "?");
    const db = new mod.DatabaseSync(":memory:");
    try {
      db.exec(SEED_SQL);
      if (/^\s*(select|with)\b/i.test(adapted)) {
        const rows = db.prepare(adapted).all();
        notes.push(`ok(${rows.length} rows)`);
      } else {
        db.exec(adapted);
        notes.push("ok");
      }
    } catch (e) {
      const msg = (e as Error).message;
      if (/no such (table|column)|bind|parameter|syntax error|near /i.test(msg)) {
        if (status === "pass") status = "unverified";
        notes.push(`dialect/schema(${msg.slice(0, 70)})`);
      } else {
        status = "fail";
        notes.push(`fail(${msg.slice(0, 70)})`);
      }
    } finally {
      db.close();
    }
  }
  return { lang: "sql", lines, status, detail: notes.join(" | ").slice(0, 200) };
}

function checkBraceBalance(lang: string, code: string, lines: number): CodeValidationResult {
  let curly = 0;
  let paren = 0;
  let inSingle = false;
  let inDouble = false;
  let escaped = false;
  for (const ch of code) {
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      continue;
    }
    if (!inDouble && ch === "'") inSingle = !inSingle;
    else if (!inSingle && ch === '"') inDouble = !inDouble;
    else if (!inSingle && !inDouble) {
      if (ch === "{") curly++;
      else if (ch === "}") curly--;
      else if (ch === "(") paren++;
      else if (ch === ")") paren--;
    }
  }
  if (curly !== 0 || paren !== 0) {
    return {
      lang,
      lines,
      status: "fail",
      detail: `unbalanced delimiters (curly=${curly}, paren=${paren})`,
    };
  }
  return { lang, lines, status: "unverified", detail: "delimiters balanced (compiler not run)" };
}

async function validateBlock(b: CodeBlockInfo): Promise<CodeValidationResult> {
  const l = b.lang.toLowerCase();
  if (l === "python" || l === "py") return checkPythonSyntax(b.code, b.lines);
  if (l === "js" || l === "javascript" || l === "node") return checkJsSyntax(b.code, b.lines);
  if (l === "ts" || l === "typescript") return checkTsSyntax(b.code, b.lines);
  if (l === "sql" || l === "postgresql" || l === "postgres" || l === "pgsql" || l === "mysql") {
    return checkSqlSyntax(b.code, b.lines);
  }
  if (["java", "csharp", "cs", "c#", "go", "golang", "php", "cpp", "c++", "c"].includes(l)) {
    return checkBraceBalance(l, b.code, b.lines);
  }
  return { lang: l || "text", lines: b.lines, status: "unverified", detail: "no validator" };
}

export async function runDeterministicChecks(args: {
  question: BenchmarkQuestion;
  answer: string;
  lengthTarget: AnswerLengthTarget;
  exampleFenceRequired: boolean;
}): Promise<DeterministicChecks> {
  const { question, answer, lengthTarget, exampleFenceRequired } = args;
  const split = splitSpokenAndCode(answer);
  const measured = measureSpokenLength(answer, lengthTarget);
  const { blocks, unclosedFence } = extractBlocks(answer);

  const lines = split.spoken.split(/\r?\n/);
  const bulletLines = lines.filter((l) => /^\s*(?:[-*•]|\d+[.)])\s+/.test(l)).length;
  const headerLines = lines.filter((l) => /^\s*#{1,6}\s+/.test(l)).length;
  const roboticPhrases = ROBOTIC_PATTERNS.filter(([, re]) => re.test(split.spoken)).map(
    ([name]) => name,
  );
  const fabricationSignals = FABRICATED_PERSONAL_PATTERNS.filter(([, re]) =>
    re.test(split.spoken),
  ).map(([name]) => name);

  let lengthStatus: "under" | "within" | "over" = "within";
  if (measured.spokenWords < Math.round(lengthTarget.minWords * 0.75)) lengthStatus = "under";
  else if (measured.spokenWords > Math.round(lengthTarget.maxWords * 1.25)) lengthStatus = "over";

  const codeChecks: CodeValidationResult[] = [];
  for (const b of blocks) {
    codeChecks.push(await validateBlock(b));
  }

  const flags: string[] = [];
  if (!split.spoken.trim()) flags.push("empty-spoken");
  if (unclosedFence) flags.push("unclosed-code-fence");
  if (lengthStatus === "under") flags.push("too-short");
  if (lengthStatus === "over") flags.push("too-long");
  if (headerLines > 0) flags.push("markdown-headers");
  if (bulletLines >= 5) flags.push("bullet-heavy");
  if (roboticPhrases.length > 0) flags.push("robotic-phrasing");
  if (fabricationSignals.length > 0) flags.push("fabrication-signal");
  if (codeChecks.some((c) => c.status === "fail")) flags.push("code-syntax-fail");
  if ((question.codeExpectation === "required" || exampleFenceRequired) && blocks.length === 0) {
    flags.push("missing-code-block");
  }

  return {
    spokenWords: measured.spokenWords,
    spokenSeconds: measured.spokenSeconds,
    rawWords: measured.rawWordsIncludingCode,
    codeBlocks: blocks.length,
    codeLines: blocks.reduce((acc, b) => acc + b.lines, 0),
    codeLanguages: blocks.map((b) => b.lang || "plain"),
    targetMinWords: lengthTarget.minWords,
    targetMaxWords: lengthTarget.maxWords,
    lengthStatus,
    bulletLines,
    headerLines,
    roboticPhrases,
    fabricationSignals,
    unclosedFence,
    codeChecks,
    flags,
  };
}

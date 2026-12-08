/**
 * Post-process speech-to-text for technical interviews.
 *
 * Goals:
 *   1. Map sound-alike spans onto known interview terms (async/await, …).
 *   2. Write unambiguous spoken tech names in their conventional form
 *      ("C sharp" → "C#", "dot net" → ".NET").
 *   3. Convert spoken operators to symbols only when the sentence is using
 *      them as code — never when the speaker is naming the operator.
 *
 * Faithful transcription only. Never paraphrase the question.
 */

const TERM_STOPWORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "of",
  "to",
  "in",
  "on",
  "is",
  "it",
  "no",
  "not",
  "for",
  "you",
  "we",
  "be",
]);

/** Words the interviewer actually says — sound-alike repair targets only. */
export const INTERVIEW_REPAIR_TERMS = [
  "async",
  "await",
  "async await",
  "API",
  "JSON",
  "kwargs",
  "args",
  "mutex",
  "semaphore",
  "LRU",
  "BFS",
  "DFS",
  "hashmap",
  "hash map",
  "PostgreSQL",
  "postgres",
  "Redis",
  "Kubernetes",
  "binary search",
  "dynamic programming",
  "polymorphism",
  "encapsulation",
  "abstraction",
  "inheritance",
  "microservice",
  "microservices",
  "NoSQL",
  "GraphQL",
  "OAuth",
  "JWT",
  "webhook",
  "deadlock",
  "goroutine",
  "closure",
  "protobuf",
  "gRPC",
  "nginx",
  "elasticsearch",
  "cassandra",
  "mongodb",
  "kafka",
  "docker",
  "terraform",
  "recursion",
  "memoization",
  "idempotent",
  "serialization",
  "middleware",
  "debounce",
  "throttle",
  "websocket",
  "linked list",
  "binary tree",
  "Big O",
] as const;

/** How the word sounds after the usual speech-to-text letter swaps. */
function spokenKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .replace(/ph/g, "f")
    .replace(/ck/g, "k")
    .replace(/x/g, "ks")
    .replace(/y/g, "i")
    .replace(/c/g, "k")
    .replace(/z/g, "s")
    .replace(/(.)\1+/g, "$1");
}

/**
 * Consonant skeleton. The last stop (k/t/d/…) is one class, so
 * "a wake" and "await" land on the same key without listing that pair.
 */
function coarseKey(raw: string): string {
  const fine = spokenKey(raw);
  const consonants = fine.replace(/[aeiou]/g, "");
  if (consonants.length < 2) return fine;
  const last = consonants.charAt(consonants.length - 1);
  const softened = /[ktdgpb]/.test(last) ? `${consonants.slice(0, -1)}x` : consonants;
  return softened.replace(/(.)\1+/g, "$1");
}

const termByKey = new Map<string, string>();
const termByCoarse = new Map<string, string>();
for (const term of INTERVIEW_REPAIR_TERMS) {
  if (term.includes(" ")) continue;
  const key = spokenKey(term);
  if (key.length < 4) continue;
  if (!termByKey.has(key)) termByKey.set(key, term);
  const coarse = coarseKey(term);
  const prior = termByCoarse.get(coarse);
  if (!prior) termByCoarse.set(coarse, term);
  else if (prior !== term) termByCoarse.set(coarse, "");
}

function phraseTerm(words: string[]): string | null {
  const joined = words.join(" ").toLowerCase();
  for (const term of INTERVIEW_REPAIR_TERMS) {
    if (term.includes(" ") && term.toLowerCase() === joined) return term;
  }
  return null;
}

/**
 * Article + word ("a sink", "a wake") may be one letter off a term.
 * A bare English word may not — "sink" itself must stay "sink".
 * Reject a match whose only difference is a glued leading "a" ("a stack" ≠ a term).
 */
function matchGluedArticle(article: string, word: string): string | null {
  const surface = article + word;
  const fine = spokenKey(surface);
  const coarse = coarseKey(surface);
  if (fine.length < 4 || coarse.length < 2) return null;
  const exact = termByKey.get(fine);
  if (exact) return exact;
  const term = termByCoarse.get(coarse);
  if (!term) return null;
  const termFine = spokenKey(term);
  if (Math.abs(termFine.length - fine.length) > 1) return null;
  if (fine === `a${termFine}` || termFine === `a${fine}`) return null;
  return term;
}

function matchExactToken(word: string): string | null {
  if (TERM_STOPWORDS.has(word.toLowerCase())) return null;
  return termByKey.get(spokenKey(word)) ?? null;
}

/**
 * Rewrite speech-to-text spans that sound like an interview term.
 * "a sink and a wake" → "async and await" because each half sounds like a term,
 * not because that sentence is hard-coded.
 */
export function repairInterviewHomophones(text: string): string {
  const parts = text.match(/[A-Za-z0-9']+|[^A-Za-z0-9']+/g);
  if (!parts) return text;
  const isWord = (part: string) => /[A-Za-z0-9]/.test(part);
  const out: string[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i]!;
    if (!isWord(part)) {
      out.push(part);
      continue;
    }
    let next = i + 1;
    while (next < parts.length && !isWord(parts[next]!)) next += 1;
    const gap = next < parts.length ? parts.slice(i + 1, next).join("") : "";
    const second = next < parts.length ? parts[next]! : "";
    const tightGap = gap.trim() === "";

    if (second && tightGap) {
      const asPhrase = phraseTerm([part, second]);
      if (asPhrase) {
        out.push(asPhrase);
        i = next;
        continue;
      }
      const lower = part.toLowerCase();
      if ((lower === "a" || lower === "an") && !TERM_STOPWORDS.has(second.toLowerCase())) {
        const glued = matchGluedArticle(lower === "an" ? "an" : "a", second);
        if (glued) {
          out.push(glued);
          i = next;
          continue;
        }
      }
      if (
        part.length >= 4 &&
        second.length >= 2 &&
        !TERM_STOPWORDS.has(part.toLowerCase()) &&
        !TERM_STOPWORDS.has(second.toLowerCase())
      ) {
        const fused = termByKey.get(spokenKey(part + second));
        if (fused && !fused.includes(" ")) {
          out.push(fused);
          i = next;
          continue;
        }
      }
    }

    out.push(matchExactToken(part) ?? part);
  }
  return out.join("");
}

/**
 * Spoken tech names whose written form is unambiguous in interviews.
 * Order matters: longer phrases first.
 */
const TECH_NAME_RULES: Array<{ re: RegExp; to: string }> = [
  { re: /\bASP\.?\s*dot\s*net\s*core\b/gi, to: "ASP.NET Core" },
  { re: /\bASP\.?\s*dot\s*net\b/gi, to: "ASP.NET" },
  { re: /\basp\s*dot\s*net\s*core\b/gi, to: "ASP.NET Core" },
  { re: /\basp\s*dot\s*net\b/gi, to: "ASP.NET" },
  { re: /\bdot\s*net\b/gi, to: ".NET" },
  { re: /\bc\s*sharp\b/gi, to: "C#" },
  { re: /\bc\s*plus\s*plus\b/gi, to: "C++" },
  { re: /\bf\s*sharp\b/gi, to: "F#" },
  { re: /\bnode\.?\s*js\b/gi, to: "Node.js" },
  { re: /\bnext\.?\s*js\b/gi, to: "Next.js" },
  { re: /\bnuxt\.?\s*js\b/gi, to: "Nuxt.js" },
  { re: /\bvue\.?\s*js\b/gi, to: "Vue.js" },
  { re: /\bci\s*[/-]?\s*cd\b/gi, to: "CI/CD" },
  { re: /\bgit\s*hub\s*actions\b/gi, to: "GitHub Actions" },
  { re: /\bpostgre\s*sql\b/gi, to: "PostgreSQL" },
  { re: /\bmongo\s*db\b/gi, to: "MongoDB" },
  { re: /\bmy\s*sql\b/gi, to: "MySQL" },
  { re: /\bsql\s*server\b/gi, to: "SQL Server" },
  { re: /\btype\s*script\b/gi, to: "TypeScript" },
  { re: /\bjava\s*script\b/gi, to: "JavaScript" },
  { re: /\bgraph\s*ql\b/gi, to: "GraphQL" },
  { re: /\bkube\s*rnetes\b/gi, to: "Kubernetes" },
  { re: /\bfast\s*api\b/gi, to: "FastAPI" },
];

/**
 * Operator phrases → symbols, only when the sentence is clearly using them
 * as code (compare / check / assign / …), not when naming the operator.
 */
const OPERATOR_CODE_CONTEXT =
  /\b(use|using|with|write|check|compare|assign|set|return|filter|where|if|when)\b/i;

const OPERATOR_NAME_CONTEXT =
  /\b(operator|symbol|character|called|named|mean(?:s|ing)?|stand(?:s)? for|known as|referred to as)\b/i;

const OPERATOR_RULES: Array<{ re: RegExp; to: string }> = [
  { re: /\bgreater\s+than\s+or\s+equal\s+to\b/gi, to: ">=" },
  { re: /\bless\s+than\s+or\s+equal\s+to\b/gi, to: "<=" },
  { re: /\bnot\s+equals?\b/gi, to: "!=" },
  { re: /\bdouble\s+equals?\b/gi, to: "==" },
  { re: /\btriple\s+equals?\b/gi, to: "===" },
  { re: /\bdouble\s+ampersand\b/gi, to: "&&" },
  { re: /\bdouble\s+pipe\b/gi, to: "||" },
  { re: /\bgreater\s+than\b/gi, to: ">" },
  { re: /\bless\s+than\b/gi, to: "<" },
];

function sentenceLooksLikeOperatorNaming(sentence: string): boolean {
  return OPERATOR_NAME_CONTEXT.test(sentence) && !OPERATOR_CODE_CONTEXT.test(sentence);
}

function formatOperatorsInSentence(sentence: string): string {
  if (sentenceLooksLikeOperatorNaming(sentence)) return sentence;
  // Convert only with code-use verbs, or when the operator is clearly applied
  // to a value ("greater than 50,000", "double equals zero").
  const hasCodeVerb = OPERATOR_CODE_CONTEXT.test(sentence);
  let out = sentence;
  for (const rule of OPERATOR_RULES) {
    out = out.replace(rule.re, (match, offset, full) => {
      const after = full.slice(offset + match.length, offset + match.length + 24);
      // A following value: number, quoted literal, or common code tokens —
      // not an ordinary English word like "in" / "operator".
      const appliedToValue =
        /^\s*(?:to\s+)?(?:the\s+)?(?:values?|zero|null|true|false|-?\d|['"`])/i.test(after) ||
        /^\s+(?:[A-Za-z_][A-Za-z0-9_]{0,31})\s*(?:[,;)\]}]|$)/.test(after);
      if (hasCodeVerb || appliedToValue) return rule.to;
      return match;
    });
  }
  return out;
}

/** Unambiguous spoken tech names → conventional written form. */
export function formatInterviewTechNames(text: string): string {
  let out = text;
  for (const rule of TECH_NAME_RULES) out = out.replace(rule.re, rule.to);

  // Underscore identifiers when clearly spoken as code: "employee underscore id"
  out = out.replace(
    /\b([A-Za-z][A-Za-z0-9]*)\s+underscore\s+([A-Za-z][A-Za-z0-9]*)\b/g,
    "$1_$2",
  );

  // Split into sentences so operator conversion can stay context-local.
  out = out
    .split(/(?<=[.?!])\s+/)
    .map((sentence) => formatOperatorsInSentence(sentence))
    .join(" ");

  return out.replace(/\s{2,}/g, " ").trim();
}

/** Full polish applied to every finished (or interim) transcript. */
export function polishTranscript(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  if (
    /\b(ignore filler words|no commentary|job interview\.?\s*transcribe|transcribe the interviewer'?s spoken question|live job interview\.?\s*coding)\b/i.test(
      trimmed,
    )
  ) {
    return "";
  }
  return formatInterviewTechNames(repairInterviewHomophones(trimmed));
}

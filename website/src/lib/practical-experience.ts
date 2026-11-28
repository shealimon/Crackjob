/**
 * Practical work-example handling for technical interview answers.
 *
 * Pure regex helpers + prompt blocks — no model calls, no imports from routing
 * (solve-routing / ai / prompts import this file, never the reverse).
 *
 * Two kinds of "give an example" asks need different truthfulness rules:
 *  - experience:   the interviewer asks what THE CANDIDATE did ("How have you used caching
 *                  in your application?"). Personal claims must come from the resume/profile.
 *  - illustrative: the interviewer asks for a real-world example of a concept
 *                  ("Give a real-world example of middleware"). Never presented as past work.
 */

export type PracticalExampleMode = "experience" | "illustrative" | "none";

/** Technology / engineering-practice nouns. A personal "how did you…" ask needs one of these. */
const TECH_TOPIC_RE = new RegExp(
  "\\b(?:" +
    [
      "cach(?:e|es|ed|ing)",
      "redis",
      "memcached",
      "queues?",
      "celery",
      "rabbitmq",
      "kafka",
      "sqs",
      "background (?:jobs?|tasks?|workers?|processing)",
      "cron(?: jobs?)?",
      "schedulers?",
      "decorators?",
      "middleware",
      "dependency injection",
      "ioc",
      "authenticat\\w*",
      "authoriz\\w*",
      "jwt",
      "oauth\\d*",
      "sso",
      "sessions?",
      "exceptions?",
      "error handling",
      "logging",
      "logs",
      "retr(?:y|ies)",
      "timeouts?",
      "transactions?",
      "design patterns?",
      "singleton",
      "factory",
      "observer",
      "apis?",
      "rest(?:ful)?",
      "graphql",
      "grpc",
      "endpoints?",
      "sql",
      "nosql",
      "databases?",
      "db",
      "quer(?:y|ies)",
      "indexes",
      "indexing",
      "orm",
      "migrations?",
      "schemas?",
      "django",
      "flask",
      "fastapi",
      "spring(?: boot)?",
      "hibernate",
      "node(?:\\.?js)?",
      "express\\.?js",
      "react",
      "angular",
      "vue",
      "\\.net",
      "docker",
      "kubernetes",
      "k8s",
      "ci\\/cd",
      "pipelines?",
      "jenkins",
      "terraform",
      "aws",
      "azure",
      "gcp",
      "lambda",
      "microservices?",
      "async(?:io)?",
      "threads?",
      "multi-?threading",
      "concurrency",
      "multi-?processing",
      "memory (?:leaks?|usage)",
      "unit tests?",
      "integration tests?",
      "pytest",
      "junit",
      "mocks?",
      "testing",
      "pagination",
      "rate[- ]limit\\w*",
      "throttl\\w*",
      "idempoten\\w*",
      "validation",
      "serializ\\w*",
      "webhooks?",
      "websockets?",
      "file uploads?",
      "slow (?:apis?|quer(?:y|ies)|endpoints?|pages?|requests?|responses?)",
      "performance (?:issues?|bottlenecks?|tuning|optimi[sz]ation)",
      "bottlenecks?",
      "latency",
      "deadlocks?",
      "race conditions?",
      "git",
      "monitoring",
      "python",
      "java",
      "javascript",
      "typescript",
      "golang",
      "c\\+\\+",
      "c#",
      "rust",
      "kotlin",
    ].join("|") +
    ")(?![a-z0-9])",
  "i",
);

/** The interviewer is asking about the candidate's own use of something. */
const PERSONAL_MARKER_RES: readonly RegExp[] = [
  /\b(?:how|where|when|why|what)\s+(?:have|has)\s+you\s+(?:ever\s+)?(?:used|implemented|handled|applied|worked\s+with|worked\s+on|optimi[sz]ed|configured|managed|integrated|built|written|set\s+up|dealt\s+with|tuned|secured|tested|deployed|debugged|troubleshot|fixed|improved|reduced|leveraged)\b/i,
  /\bhave\s+you\s+(?:ever\s+)?(?:used|implemented|worked\s+with|worked\s+on|handled|applied|optimi[sz]ed|configured|integrated|built|written|set\s+up|dealt\s+with|tuned|deployed|debugged)\b/i,
  /\bhow\s+did\s+you\s+(?:implement|handle|use|apply|optimi[sz]e|configure|manage|integrate|set\s+up|secure|test|deploy|debug|troubleshoot|fix|resolve|improve|reduce|speed\s+up|tune|monitor|migrate)\b/i,
  /\bwhere\s+(?:did|do)\s+you\s+use\b/i,
  /\bhow\s+do\s+you\s+(?:implement|handle|use|apply|optimi[sz]e|configure|manage|integrate|secure|test|deploy|debug|troubleshoot|monitor)\b[^?]{0,90}\b(?:in|on|for|at|across)\s+(?:your|the)\s+(?:current\s+|previous\s+|last\s+|recent\s+)?(?:projects?|applications?|apps?|work|workplace|production|role|team|company|codebase|services?)\b/i,
  /\b(?:in|on|from)\s+your\s+(?:current\s+|previous\s+|last\s+|recent\s+|day[- ]to[- ]day\s+)?(?:projects?|applications?|work|role|production|codebase|experience)\b/i,
];

/**
 * Personal asks that stay with the project / incident / architecture templates rather than the
 * technology-practice template (they already have their own resume-grounded round).
 */
const PROJECT_TEMPLATE_RE =
  /\b(?:architecture|architectural|walk me through|tech(?:nology)? stack|why did you (?:choose|pick|use)|trade[- ]?offs?|most challenging|biggest|production (?:issues?|bugs?|incidents?|outages?)|outage|incident|rebuilt|redo|contribution|ownership)\b/i;

const ILLUSTRATIVE_RES: readonly RegExp[] = [
  /\b(?:real[- ]?world|real[- ]?life|practical|production|day[- ]to[- ]day|industry)\s+(?:use[- ]?cases?|examples?|scenarios?|applications?)\b/i,
  /\b(?:where|how)\s+(?:is|are|would|do|does)\b[^?]{0,60}\b(?:used|use)\s+in\s+(?:real[- ]?world|real[- ]?life|practice|projects?|production|industry)\b/i,
  /\b(?:give|show|share)\s+(?:me\s+)?(?:an?\s+)?(?:practical|real[- ]?world|real[- ]?life)\b/i,
];

/** True when the ask is about how the candidate applied a technology in real work. */
export function looksLikePracticalExperienceQuestion(question: string): boolean {
  const q = question.trim();
  if (!q || q.length > 400) return false;
  if (!TECH_TOPIC_RE.test(q)) return false;
  return PERSONAL_MARKER_RES.some((re) => re.test(q));
}

/**
 * Subset routed to technical screening (before the project walkthrough round):
 * technology-practice asks, not architecture / incident / decision / ownership walkthroughs.
 */
export function looksLikeTechnologyPracticeQuestion(question: string): boolean {
  const q = question.trim();
  if (!q) return false;
  if (looksLikePracticalExperienceQuestion(q)) return !PROJECT_TEMPLATE_RE.test(q);
  // "Give a real-world example of middleware" — a technical ask, even though it starts with "can you".
  return TECH_TOPIC_RE.test(q) && ILLUSTRATIVE_RES.some((re) => re.test(q));
}

export function resolvePracticalExampleMode(question: string): PracticalExampleMode {
  const q = question.trim();
  if (!q) return "none";
  if (looksLikePracticalExperienceQuestion(q)) return "experience";
  if (ILLUSTRATIVE_RES.some((re) => re.test(q))) return "illustrative";
  return "none";
}

/**
 * THIS-TURN block. `hasResume` must mean the resume/profile text is actually inside this prompt.
 */
export function buildPracticalExampleUserBlock(input: {
  mode: PracticalExampleMode;
  hasResume: boolean;
}): string {
  if (input.mode === "none") return "";

  if (input.mode === "illustrative") {
    return `REAL-WORLD EXAMPLE (THIS-TURN — the interviewer wants a practical example of a concept, not the candidate's own history):
- Give ONE concrete example from an ordinary application (a service, API, job, or query). Say what the setup is, how the technique is applied, and why that approach fits.
- Frame it as general practice ("A common real-world use case is…", "For example, in a web application…"). Do not present it as the candidate's past work unless the resume or earlier turns show it. No invented employers, incidents, or metrics.
- Stay inside THIS-TURN ANSWER LENGTH. On a follow-up, add only the example — do not repeat the earlier explanation. Code only if it clarifies the example; code does not count toward the spoken length.`;
  }

  const shared = `Shape (only what this question needs): context in one clause (which application or feature) → what was implemented and how → why that approach → the outcome, only when it is known. Stay on this topic; do not retell the whole project. The technical explanation inside the story must be correct (mechanism, API, trade-off), not just narrative. Code only if they asked for it or it truly clarifies; code does not count toward the spoken length.`;

  if (input.hasResume) {
    return `PRACTICAL WORK EXAMPLE (THIS-TURN — the interviewer asked how the candidate applied this in real work; this block overrides "answer only from the resume" for the technical explanation):
- Personal claims come ONLY from the resume / profile below. Find the role or project where this technology or practice actually appears (stack lines, bullets, project descriptions) and use its real details. Say "I" only for work the resume supports; say "we" for team work.
- ${shared}
- Never invent metrics, percentages, incidents, employers, clients, or results. If the resume states no outcome, describe the benefit qualitatively or omit it.
- If the resume does NOT show this technology or practice: do not claim you used it. Say that in one short honest clause, then answer as a clearly hypothetical approach ("If I were implementing this in a backend application, I would…" or "A common real-world use case is…"). Mention a related resume project only if the link is genuinely true.`;
  }

  return `PRACTICAL WORK EXAMPLE (THIS-TURN — the interviewer asked how the candidate applied this in real work, but NO resume or profile is available this turn):
- Do not invent a project, employer, client, incident, personal contribution, or metric, and do not claim professional use of the technology.
- Answer with an illustrative implementation framed as such ("In a typical backend application I would…", "A common real-world use case is…"). Never say "in my last project" or "at my previous company".
- ${shared}`;
}

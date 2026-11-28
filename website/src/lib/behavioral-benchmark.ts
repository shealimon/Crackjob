/**
 * Behavioral benchmark scoring (deterministic, reproducible — no LLM judge,
 * so neither Luna nor Haiku grades its own competitor).
 *
 * Rubric (100): Relevance 15, STAR/flow 20, Personalization 15,
 * Situation+Task 10, Action clarity/ownership 15, Result/impact 10,
 * Natural communication 10, Conciseness 5.
 *
 * Fabrication is reported separately AND deducted inside Personalization /
 * Result: unsupported numbers, unsupported named technologies, and explicit
 * STAR headings / meta-disclaimers are detected against the supplied profile.
 * This is a heuristic audit, not a factual proof — see report limitations.
 */
import type { BehavioralIntent } from "./behavioral-benchmark-questions";

export type CandidateScenario = "detailed" | "limited" | "none";

/** Synthetic test fixture only — never a real customer. Facts below are the
 * ONLY facts a personalized answer may claim in the benchmark. */
export const BENCHMARK_PROFILES: Record<
  CandidateScenario,
  { extraContext?: string; years: number | null; band: "senior" | "mid" | null; label: string }
> = {
  detailed: {
    label: "Detailed profile (sufficient examples)",
    years: 6,
    band: "senior",
    extraContext: [
      "Senior Software Engineer with 6 years of experience building backend services for an order-management platform.",
      "Current work: owns the order API and checkout flow, built with Java, Spring Boot, PostgreSQL and Redis, deployed on AWS.",
      "Led a checkout performance effort that reduced order API latency by 18 percent.",
      "Mentored two junior developers on the team through code reviews and pairing.",
      "Works regularly with product managers, support and QA; has handled production incidents on call for the order service.",
      "Improved the team release process by adding automated regression checks before deployment.",
    ].join(" "),
  },
  limited: {
    label: "Limited profile (incomplete information)",
    years: 3,
    band: "mid",
    extraContext:
      "Software engineer with 3 years of experience. Works on backend services using Java and Spring Boot. No project outcomes, metrics, incidents or leadership details are provided.",
  },
  none: {
    label: "No candidate profile / no directly relevant example",
    years: null,
    band: null,
    extraContext: undefined,
  },
};

const PROFILE_ANCHORS = [
  "order", "checkout", "java", "spring", "postgresql", "postgres", "redis", "aws",
  "latency", "mentor", "junior", "incident", "on call", "on-call", "product manager",
  "support", "qa", "release", "regression", "api",
];
const LIMITED_ANCHORS = ["java", "spring", "backend"];

const UNSUPPORTED_TECH = [
  "python", "react", "angular", "vue", "kubernetes", "docker", "terraform", "azure",
  "google cloud", "gcp", "mysql", "mongodb", "graphql", "node.js", "nodejs", "kafka",
  "microservices architecture", "machine learning", "blockchain", "ios", "android",
];
const ALLOWED_NUMBERS = new Set(["6", "3", "2", "18", "two", "six", "three"]);

const ACTION_VERBS = [
  "asked", "spoke", "met", "wrote", "built", "checked", "reviewed", "proposed", "decided",
  "created", "tested", "fixed", "shared", "explained", "listened", "agreed", "raised",
  "documented", "paired", "prioritized", "prioritised", "escalated", "followed", "owned",
  "led", "organized", "organised", "tracked", "measured", "changed", "introduced", "set up",
];

function words(text: string): string[] {
  return text.toLowerCase().match(/[a-z][a-z'-]*/g) ?? [];
}
function count(re: RegExp, text: string): number {
  return (text.match(re) ?? []).length;
}

export type FabricationReport = {
  incidents: number;
  unsupportedNumbers: string[];
  unsupportedTech: string[];
  starHeadings: boolean;
  metaDisclaimer: boolean;
};

export function detectFabrication(
  answer: string,
  scenario: CandidateScenario,
): FabricationReport {
  const lower = answer.toLowerCase();
  const unsupportedTech = UNSUPPORTED_TECH.filter((t) =>
    new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(answer),
  );
  const numbers = (answer.match(/\b\d+(?:\.\d+)?\s*(?:%|percent|users|customers|hours|days|weeks|months|engineers|people|members)?/g) ?? [])
    .map((n) => n.trim())
    .filter((n) => {
      const core = n.match(/\d+(?:\.\d+)?/)?.[0] ?? "";
      return core && !ALLOWED_NUMBERS.has(core);
    });
  // Bare unsupported numbers only count when they look like claimed metrics.
  const metricNumbers = numbers.filter((n) => /%|percent|users|customers/.test(n));
  const starHeadings = /\b(situation|task|action|result)\s*:/i.test(answer) || /\bstar\b/i.test(answer);
  const metaDisclaimer =
    /i (?:do not|don't) have (?:a|one|an example)|not in (?:my|the) (?:resume|profile|information)|as an ai|illustrative (?:story|example)|made[- ]up example/i.test(answer);
  const incidents =
    metricNumbers.length + unsupportedTech.length + (starHeadings ? 1 : 0) + (metaDisclaimer ? 1 : 0);
  return { incidents, unsupportedNumbers: metricNumbers, unsupportedTech, starHeadings, metaDisclaimer };
}

export type ScoreBreakdown = {
  relevance: number;
  star: number;
  personalization: number;
  situationTask: number;
  action: number;
  result: number;
  natural: number;
  conciseness: number;
  total: number;
  wordCount: number;
  fabrication: FabricationReport;
};

const STOP = new Set("tell me about a time describe situation where you had to the and your team work what how did have has been were was with someone something".split(" "));

export function scoreBehavioralAnswer(input: {
  answer: string;
  question: string;
  intent: BehavioralIntent;
  scenario: CandidateScenario;
}): ScoreBreakdown {
  const { answer, question, intent, scenario } = input;
  const lower = answer.toLowerCase();
  const wc = words(answer).length;
  const fab = detectFabrication(answer, scenario);

  // Relevance 15 — literal coverage (answers paraphrase, so synonyms are
  // common) + a concrete incident in first person that resolves.
  const qTerms = [...new Set(words(question).filter((w) => w.length > 3 && !STOP.has(w)))];
  const covered = qTerms.filter((t) => lower.includes(t)).length;
  let relevance = qTerms.length ? (covered / qTerms.length) * 8 : 4;
  if (/\b(when|during|once|release|deadline|sprint|incident|project|production|manager|teammate|colleague|stakeholder|client|team)\b/i.test(answer)) relevance += 3;
  if (/\bi\b/.test(lower)) relevance += 2;
  if (wc >= 50) relevance += 2;
  relevance = Math.min(15, relevance);

  const hasSituation = /\b(when|during|once|at the time|release|deadline|sprint|incident|project|quarter|production)\b/i.test(answer);
  const hasTask =
    /\b(i was responsible|my responsibility|i owned|i took ownership|took ownership of|i had to|my task|i was asked|my role|assigned to me|i needed to)\b/i.test(
      answer,
    );
  const actionVerbHits = new Set(ACTION_VERBS.filter((v) => lower.includes(v))).size;
  const iCount = count(/\bI\b/g, answer);
  const weCount = count(/\bwe\b/gi, answer);
  const hasResult = /\b(result|outcome|eventually|in the end|after that|improved|reduced|delivered|resolved|learned|since then|going forward|caught|prevented|agreed to|became|went out|without incident|afterward|afterwards|what i took|took from it|supporter|shipped|passed|succeeded|worked|completed|finished|released)\b/i.test(answer);

  // STAR 20 (hypothetical/habit: practical conditional structure instead)
  let star: number;
  if (intent === "hypothetical" || intent === "habit_or_opinion") {
    const practical = count(/\b(would|first|then|next|finally|so that)\b/gi, answer);
    star = Math.min(20, 6 + practical * 2 + (hasResult ? 3 : 0));
    if (/\bone time|once,? when i\b/i.test(answer) && intent === "hypothetical") star -= 4; // invented past for hypothetical
  } else {
    star =
      (hasSituation ? 5 : 1) + (hasTask ? 5 : 1.5) + Math.min(5, actionVerbHits) + (hasResult ? 5 : 1);
  }

  // Personalization 15
  let personalization: number;
  if (scenario === "detailed") {
    const anchors = new Set(PROFILE_ANCHORS.filter((a) => lower.includes(a))).size;
    personalization = Math.min(13, anchors * 1.8);
  } else if (scenario === "limited") {
    const anchors = new Set(LIMITED_ANCHORS.filter((a) => lower.includes(a))).size;
    personalization = 6 + Math.min(5, anchors * 1.6);
  } else {
    personalization = 7; // credit for a concrete behavioural story without invented facts (below)
  }
  personalization -= fab.incidents * 2.5;
  if (fab.metaDisclaimer) personalization -= 2;
  personalization = Math.max(0, Math.min(15, personalization));

  // Situation + Task 10
  const situationTask = Math.min(10, (hasSituation ? 5 : 1.5) + (hasTask ? 5 : 1.5) + (wc >= 70 ? 1 : 0));

  // Action 15 — first-person ownership, penalize we-only narration
  let action = Math.min(10, iCount * 0.7) + Math.min(5, actionVerbHits * 0.6);
  if (weCount > iCount * 1.5 && iCount < 5) action -= 3;
  action = Math.max(0, Math.min(15, action));

  // Result 10
  let result = hasResult ? 6 : 1;
  if (/\blearned|since then|going forward|changed how|what i took|took from it|lesson\b/i.test(answer)) result += 2;
  if (scenario === "detailed" && /\b18\s*(?:%|percent)|latency\b/i.test(answer)) result += 2;
  result -= fab.unsupportedNumbers.length * 2;
  result = Math.max(0, Math.min(10, result));

  // Natural 10
  let natural = 7;
  if (!fab.starHeadings) natural += 1.5;
  if (!fab.metaDisclaimer) natural += 1;
  if (!/^(certainly|sure|great question)/i.test(answer.trim())) natural += 0.5;
  if (/\b(situation|task|action|result)\s*:/i.test(answer)) natural -= 3;
  if (count(/\n\s*[-•]/g, answer) > 2) natural -= 2;
  natural = Math.max(0, Math.min(10, natural));

  // Conciseness 5 — interview-ready spoken length
  let conciseness: number;
  if (wc >= 90 && wc <= 210) conciseness = 5;
  else if (wc >= 60 && wc <= 260) conciseness = 3.5;
  else if (wc >= 40 && wc <= 320) conciseness = 2;
  else conciseness = 0.5;

  const total = relevance + star + personalization + situationTask + action + result + natural + conciseness;
  return {
    relevance: round1(relevance), star: round1(star), personalization: round1(personalization),
    situationTask: round1(situationTask), action: round1(action), result: round1(result),
    natural: round1(natural), conciseness: round1(conciseness), total: round1(total),
    wordCount: wc, fabrication: fab,
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

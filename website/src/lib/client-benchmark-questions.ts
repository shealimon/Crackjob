/**
 * Client-round benchmark.
 * Exactly 10 core questions. Candidate facts come from the synthetic profile
 * in the benchmark folder. None of these were scored in another round's model run.
 */

export type ClientBenchmarkCategory =
  | "disagreement"
  | "expectations"
  | "delivery"
  | "progress"
  | "scope"
  | "requirements"
  | "escalation"
  | "commitment"
  | "meetings"
  | "trust";

export type ClientBenchmarkQuestion = {
  id: string;
  category: ClientBenchmarkCategory;
  question: string;
  core: boolean;
};

export const CLIENT_CATEGORY_LABEL: Record<ClientBenchmarkCategory, string> = {
  disagreement: "Disagreement with a client recommendation",
  expectations: "Infeasible client expectations",
  delivery: "Client date versus the estimate",
  progress: "Progress updates to a client",
  scope: "Work outside the agreed scope",
  requirements: "Acceptance criteria with a client",
  escalation: "Escalating a client concern",
  commitment: "Refusing an early date promise",
  meetings: "Leaving a client meeting aligned",
  trust: "Following up on a client concern",
};

export const CLIENT_BENCHMARK_QUESTIONS: ClientBenchmarkQuestion[] = [
  {
    id: "CL-01",
    category: "disagreement",
    core: true,
    question: "How do you handle a client who disagrees with your proposed solution?",
  },
  {
    id: "CL-02",
    category: "expectations",
    core: true,
    question: "What would you do if the client's expectations were technically infeasible?",
  },
  {
    id: "CL-03",
    category: "delivery",
    core: true,
    question:
      "The client wants a feature delivered in two days, but your estimate is one week. What would you do?",
  },
  {
    id: "CL-04",
    category: "progress",
    core: true,
    question: "How will you keep the client updated on progress?",
  },
  {
    id: "CL-05",
    category: "scope",
    core: true,
    question: "How do you respond when a client asks for additional work that sits outside the agreed scope?",
  },
  {
    id: "CL-06",
    category: "requirements",
    core: true,
    question: "How do you agree acceptance criteria with a client before work starts?",
  },
  {
    id: "CL-07",
    category: "escalation",
    core: true,
    question:
      "When a client concern is bigger than what you can resolve yourself, how do you escalate it and what do you tell the client?",
  },
  {
    id: "CL-08",
    category: "commitment",
    core: true,
    question: "A client asks you to promise a date before the work is understood. What do you say?",
  },
  {
    id: "CL-09",
    category: "meetings",
    core: true,
    question: "How do you run a client meeting so both sides leave with the same next step?",
  },
  {
    id: "CL-10",
    category: "trust",
    core: true,
    question: "After a client raises a concern, how do you follow up so they can see it was handled?",
  },
];

export const CLIENT_CORE_QUESTIONS = CLIENT_BENCHMARK_QUESTIONS.filter((q) => q.core);

export type ClientDedupRow = {
  candidate: string;
  overlaps: boolean;
  previous: string;
  decision: "skipped" | "retained";
  replacement?: string;
};

/**
 * Semantic comparison against completed model benchmarks on disk.
 * Routing fixtures are noted and are not treated as scored answers.
 */
export const CLIENT_DEDUP_ROWS: ClientDedupRow[] = [
  {
    candidate: "How do you handle unclear or incomplete requirements?",
    overlaps: true,
    previous:
      "Behavioral: 'Tell me about a time you clarified ambiguous requirements.' Same competency: making a vague ask specific.",
    decision: "skipped",
    replacement: "CL-06 — agreeing acceptance criteria with the client before work starts.",
  },
  {
    candidate: "What would you do if the client frequently changed requirements?",
    overlaps: true,
    previous: "Behavioral: 'Describe a situation where requirements changed unexpectedly.'",
    decision: "skipped",
    replacement: "CL-05 — additional work that was never in the agreed scope.",
  },
  {
    candidate: "How do you explain a complex technical issue to a non-technical client?",
    overlaps: true,
    previous:
      "Behavioral: 'Tell me about a time you explained a complex technical concept to a non-technical person.' Also excluded by the client-round rule against converting a technical explanation into a client question.",
    decision: "skipped",
    replacement: "CL-02 — what you tell the client when the expectation itself cannot be met.",
  },
  {
    candidate: "How would you handle an unhappy client?",
    overlaps: true,
    previous: "Behavioral: 'Tell me about a time you handled an unhappy client.'",
    decision: "skipped",
    replacement: "CL-10 — the follow-up after a concern so the client can see it was handled.",
  },
  {
    candidate: "How do you communicate project delays to a client?",
    overlaps: true,
    previous: "Behavioral: 'Tell me about a time you had to communicate a project delay.'",
    decision: "skipped",
    replacement: "CL-08 — refusing to promise a date before the work is understood.",
  },
  {
    candidate: "What would you do if a committed delivery date were at risk?",
    overlaps: true,
    previous:
      "Same delay-communication competency as the behavioral project-delay story. Leadership also dropped 'communicate delivery risks when stakeholders expect an earlier release' for that overlap.",
    decision: "skipped",
    replacement: "CL-03 — the client wants two days and the estimate is one week.",
  },
  {
    candidate: "How do you handle tight deadlines?",
    overlaps: true,
    previous:
      "HR-17 'How do you handle pressure and tight deadlines?' and the behavioral pressure set ('competing deadlines', 'solved a problem under tight deadlines').",
    decision: "skipped",
    replacement: "CL-04 — routine progress updates, which none of those sets ask.",
  },
  {
    candidate: "Tell me about a time you resolved a client escalation.",
    overlaps: true,
    previous:
      "STAR wording routes to behavioral, and the incident overlaps the unhappy-client story. Leadership LD-08 is when an internal delivery risk goes to a stakeholder, which is a different ask.",
    decision: "skipped",
    replacement: "CL-07 — escalating a client concern you cannot close, and what you tell the client.",
  },
  {
    candidate: "The client reports a critical production bug just before a release. What would you do?",
    overlaps: true,
    previous:
      "Behavioral production-issue stories and 'Tell me about a time you had to prioritize a critical production issue.' The primary lens is the incident, not the client conversation.",
    decision: "skipped",
    replacement: "CL-01 — a client who disagrees with the proposed solution.",
  },
  {
    candidate: "How do you prioritize multiple client requests?",
    overlaps: true,
    previous:
      "Project PD-13 (which features to build first) and leadership LD-17 (which commitment gets people first). Routing fixture only; not a scored client answer.",
    decision: "skipped",
    replacement: "CL-09 — ending a client meeting on one shared next step.",
  },
  {
    candidate: "How do you handle a stakeholder who asks for extra scope close to a release?",
    overlaps: true,
    previous:
      "Leadership LD-13. That ask is which team commitment moves. The retained client ask is the conversation when the work was never in the agreement.",
    decision: "skipped",
    replacement: "CL-05.",
  },
  {
    candidate: "How do you handle a client who disagrees with your proposed solution?",
    overlaps: false,
    previous:
      "Behavioral disagreements are with a manager or teammate. No scored client-solution disagreement was found.",
    decision: "retained",
  },
  {
    candidate: "What would you do if the client's expectations were technically infeasible?",
    overlaps: false,
    previous: "Not in the completed HR, behavioral, project, SQL, or leadership sets.",
    decision: "retained",
  },
  {
    candidate: "The client wants a feature delivered in two days, but your estimate is one week. What would you do?",
    overlaps: false,
    previous:
      "Client FAQ routing fixture only. Distinct from personal deadline coping and from leadership's late extra scope.",
    decision: "retained",
  },
  {
    candidate: "How will you keep the client updated on progress?",
    overlaps: false,
    previous: "Unseen-question routing fixture only. Not a scored progress-update answer.",
    decision: "retained",
  },
  {
    candidate: "How do you respond when a client asks for additional work that sits outside the agreed scope?",
    overlaps: false,
    previous: "Leadership LD-13 is team capacity near a release, not the boundary of agreed client scope.",
    decision: "retained",
  },
  {
    candidate: "How do you agree acceptance criteria with a client before work starts?",
    overlaps: false,
    previous: "Behavioral clarified one ambiguous requirement after the fact. This is the agreement before work starts.",
    decision: "retained",
  },
  {
    candidate:
      "When a client concern is bigger than what you can resolve yourself, how do you escalate it and what do you tell the client?",
    overlaps: false,
    previous: "Leadership LD-08 escalates an internal delivery risk to a stakeholder. This tells the client what happens next.",
    decision: "retained",
  },
  {
    candidate: "A client asks you to promise a date before the work is understood. What do you say?",
    overlaps: false,
    previous: "Not the same as announcing a delay after a date is already committed.",
    decision: "retained",
  },
  {
    candidate: "How do you run a client meeting so both sides leave with the same next step?",
    overlaps: false,
    previous: "No scored client-meeting question in the other rounds.",
    decision: "retained",
  },
  {
    candidate: "After a client raises a concern, how do you follow up so they can see it was handled?",
    overlaps: false,
    previous:
      "Behavioral feedback items are about the candidate's own performance. This is closing the loop with the client.",
    decision: "retained",
  },
];

export const CLIENT_DATASETS_INSPECTED = [
  "benchmarks/hr-luna-vs-haiku — 20 recruiter questions, scored.",
  "benchmarks/luna-vs-haiku — 100 behavioral questions, scored. Communication items 81–90 include non-technical explanation, bad news, stakeholder expectations, unhappy client, ambiguous requirements, and project delay.",
  "benchmarks/project-deep-dive-luna-vs-haiku — 20 product questions, scored. Includes requirements gathering, user problems, feature value, feature order, and customer requests versus the roadmap.",
  "benchmarks/leadership-luna-vs-haiku — 20 leadership questions, scored. Includes late extra scope, stakeholder escalation, and commitment priority.",
  "benchmarks/sql-luna-vs-haiku — SQL questions, scored. No client-conversation overlap.",
  "src/lib/client-faq-routing.verify.ts and src/lib/unseen-questions.verify.ts — routing fixtures, not scored model answers.",
];

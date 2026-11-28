/**
 * Product-focused project deep-dive benchmark.
 * Exactly 20 core questions. Follow-ups are separate and are not part of the 20.
 * Candidate facts come from the synthetic profile in the benchmark folder.
 */

export type ProjectBenchmarkCategory =
  | "vision"
  | "contribution"
  | "requirements"
  | "prioritization"
  | "outcomes";

export type ProjectBenchmarkQuestion = {
  id: string;
  category: ProjectBenchmarkCategory;
  question: string;
  /** False for follow-ups. Follow-ups are excluded from the 20-question average. */
  core: boolean;
  parentId?: string;
  replacedFrom?: string;
};

export const PROJECT_CATEGORY_LABEL: Record<ProjectBenchmarkCategory, string> = {
  vision: "Product understanding and vision",
  contribution: "Product contribution and ownership",
  requirements: "Product requirements and customer needs",
  prioritization: "Product prioritization and roadmap",
  outcomes: "Product outcomes and business impact",
};

export const PROJECT_BENCHMARK_QUESTIONS: ProjectBenchmarkQuestion[] = [
  {
    id: "PD-01",
    category: "vision",
    core: true,
    replacedFrom: "Walk me through the product you worked on. What problem does it solve?",
    question:
      "What customer job was this product built to take over, and what was painful about doing that job before the product existed?",
  },
  {
    id: "PD-02",
    category: "vision",
    core: true,
    question: "Who are the primary users of this product, and what are their main needs?",
  },
  {
    id: "PD-03",
    category: "vision",
    core: true,
    question: "What was the main objective behind building this product?",
  },
  {
    id: "PD-04",
    category: "vision",
    core: true,
    question: "What made this product different from existing alternatives in the market?",
  },
  {
    id: "PD-05",
    category: "contribution",
    core: true,
    replacedFrom: "What was your specific contribution to this product?",
    question:
      "Which user-facing workflows in this product did you personally shape, and which workflows did you leave with other people?",
  },
  {
    id: "PD-06",
    category: "contribution",
    core: true,
    question: "Which product areas or features were you directly responsible for?",
  },
  {
    id: "PD-07",
    category: "contribution",
    core: true,
    question: "What was the most important product decision you contributed to?",
  },
  {
    id: "PD-08",
    category: "contribution",
    core: true,
    replacedFrom: "How did your work contribute to the overall success of the product?",
    question:
      "Which product outcome depended on the area you owned, and what would have been worse for users if that area had not shipped?",
  },
  {
    id: "PD-09",
    category: "requirements",
    core: true,
    question: "How were product requirements gathered and validated?",
  },
  {
    id: "PD-10",
    category: "requirements",
    core: true,
    question: "How did you understand the actual problems users were facing?",
  },
  {
    id: "PD-11",
    category: "requirements",
    core: true,
    replacedFrom: "Tell me about a product requirement that changed after receiving customer feedback.",
    question:
      "How did you check that a written requirement described a real user problem rather than a guessed solution?",
  },
  {
    id: "PD-12",
    category: "requirements",
    core: true,
    question: "How did you decide whether a requested feature was actually valuable to users?",
  },
  {
    id: "PD-13",
    category: "prioritization",
    core: true,
    question: "How did you decide which product features should be developed first?",
  },
  {
    id: "PD-14",
    category: "prioritization",
    core: true,
    question: "How did you balance customer requests against the product roadmap?",
  },
  {
    id: "PD-15",
    category: "prioritization",
    core: true,
    question: "Tell me about a feature that was deprioritized and why.",
  },
  {
    id: "PD-16",
    category: "prioritization",
    core: true,
    question:
      "How did you decide what should be included in the initial product release versus a later release?",
  },
  {
    id: "PD-17",
    category: "outcomes",
    core: true,
    question: "How did you measure whether a product feature was successful?",
  },
  {
    id: "PD-18",
    category: "outcomes",
    core: true,
    replacedFrom: "What was the biggest product improvement you contributed to, and what impact did it have?",
    question:
      "After a feature shipped in this product, what did users do differently, and how did you know that change mattered?",
  },
  {
    id: "PD-19",
    category: "outcomes",
    core: true,
    replacedFrom: "Tell me about a product feature that did not perform as expected. What did you learn?",
    question:
      "Which assumption about users turned out to be wrong once the product was in their hands, and how did that change the product?",
  },
  {
    id: "PD-20",
    category: "outcomes",
    core: true,
    question: "If you were given another opportunity to improve this product, what would you change and why?",
  },
  {
    id: "FU-01",
    category: "prioritization",
    core: false,
    parentId: "PD-13",
    question: "What factors did you consider when prioritizing those features?",
  },
  {
    id: "FU-02",
    category: "contribution",
    core: false,
    parentId: "PD-07",
    question: "Who was affected by that product decision, and what did you give up?",
  },
  {
    id: "FU-03",
    category: "vision",
    core: false,
    parentId: "PD-02",
    question: "Which of those user needs did the product still not cover?",
  },
];

export const PROJECT_CORE_QUESTIONS = PROJECT_BENCHMARK_QUESTIONS.filter((q) => q.core);

export type DedupRow = {
  original: string;
  overlaps: boolean;
  previous: string;
  decision: "skipped" | "retained";
  replacement: string;
};

/** Semantic comparison against completed round benchmarks that were actually on disk. */
export const PROJECT_DEDUP_ROWS: DedupRow[] = [
  {
    original: "Walk me through the product you worked on. What problem does it solve?",
    overlaps: true,
    previous: "hr_screening HR-04 (Can you explain your current project?) and the client routing set (walk me through your current project). Same ask: narrate the current project.",
    decision: "skipped",
    replacement: "PD-01 — customer job and the pain before the product existed.",
  },
  {
    original: "Who are the primary users of this product, and what are their main needs?",
    overlaps: false,
    previous: "Not in HR, SQL, behavioral (100), or the technical Luna-vs-Haiku set.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "What was the main objective behind building this product?",
    overlaps: false,
    previous: "HR motivation questions are about joining a company, not why this product was built.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "What made this product different from existing alternatives in the market?",
    overlaps: false,
    previous: "HR-13 asks what makes the candidate different, not the product.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "What was your specific contribution to this product?",
    overlaps: true,
    previous: "hr_screening HR-05 (key technical contributions); behavioral achievements (significant impact, meaningful contribution).",
    decision: "skipped",
    replacement: "PD-05 — which user-facing workflows the candidate shaped versus left to others.",
  },
  {
    original: "Which product areas or features were you directly responsible for?",
    overlaps: false,
    previous: "HR-03 is current job responsibilities, not product areas. Retained.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "What was the most important product decision you contributed to?",
    overlaps: false,
    previous: "Behavioral decision stories are generic STAR (incomplete information, independent decision), not a product decision. Retained as product value.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "How did your work contribute to the overall success of the product?",
    overlaps: true,
    previous: "HR-15 biggest achievement; behavioral impact and achievement items (project impact, measurable difference, meaningful contribution).",
    decision: "skipped",
    replacement: "PD-08 — which product outcome depended on the area the candidate owned.",
  },
  {
    original: "How were product requirements gathered and validated?",
    overlaps: false,
    previous: "Behavioral has one incident of clarifying ambiguous requirements, not the product requirements process. Retained.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "How did you understand the actual problems users were facing?",
    overlaps: false,
    previous: "No completed benchmark asks how the candidate learned user problems.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "Tell me about a product requirement that changed after receiving customer feedback.",
    overlaps: true,
    previous: "Behavioral adaptability (requirements changed unexpectedly) and customer-feedback stories (negative feedback, improved customer experience).",
    decision: "skipped",
    replacement: "PD-11 — how a written requirement was checked against a real user problem.",
  },
  {
    original: "How did you decide whether a requested feature was actually valuable to users?",
    overlaps: false,
    previous: "Behavioral 'used data to make a decision' is generic. This ask is user value of a feature. Retained.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "How did you decide which product features should be developed first?",
    overlaps: false,
    previous: "Behavioral time-management ('multiple priorities') is personal workload, not feature order. Product prioritization is in scope. Retained.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "How did you balance customer requests against the product roadmap?",
    overlaps: false,
    previous: "Behavioral stakeholder-conflict stories and the client routing set ('prioritize multiple client requests') are delivery communication, not this product's roadmap. No completed client-round model benchmark was found. Retained.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "Tell me about a feature that was deprioritized and why.",
    overlaps: false,
    previous: "Behavioral 'say no because of other priorities' is a personal capacity story. This ask is a product feature left out. Retained.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "How did you decide what should be included in the initial product release versus a later release?",
    overlaps: false,
    previous: "Not present in completed HR, SQL, or behavioral benchmarks.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "How did you measure whether a product feature was successful?",
    overlaps: false,
    previous: "Not present as a feature-success question in completed benchmarks.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "What was the biggest product improvement you contributed to, and what impact did it have?",
    overlaps: true,
    previous: "HR-15; behavioral proudest achievement, significant impact, and measurable contribution.",
    decision: "skipped",
    replacement: "PD-18 — what users did differently after a shipped feature, and the evidence.",
  },
  {
    original: "Tell me about a product feature that did not perform as expected. What did you learn?",
    overlaps: true,
    previous: "Behavioral failure set (project did not go as planned, failure that taught a lesson, biggest professional failure).",
    decision: "skipped",
    replacement: "PD-19 — a user assumption that was wrong and how the product changed.",
  },
  {
    original: "If you were given another opportunity to improve this product, what would you change and why?",
    overlaps: false,
    previous: "Answer-quality has a technical rebuild question; that file is a routing suite, not a completed Luna-vs-Haiku round. Hiring-manager wording is about the target company. Retained.",
    decision: "retained",
    replacement: "",
  },
];

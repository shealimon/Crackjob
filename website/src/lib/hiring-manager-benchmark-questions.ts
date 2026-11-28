/**
 * Hiring-manager benchmark.
 * Exactly 10 core questions. Candidate facts come from the synthetic profile
 * in the benchmark folder. None of these were scored in another round's model run.
 */

export type HiringManagerBenchmarkCategory =
  | "understanding"
  | "impact"
  | "ownership"
  | "unclear"
  | "priorities"
  | "tradeoff"
  | "alignment"
  | "feedback"
  | "constraints"
  | "accountability";

export type HiringManagerBenchmarkQuestion = {
  id: string;
  category: HiringManagerBenchmarkCategory;
  question: string;
  core: boolean;
};

export const HIRING_MANAGER_CATEGORY_LABEL: Record<HiringManagerBenchmarkCategory, string> = {
  understanding: "Product, users, and business objective",
  impact: "Contribution linked to product and business impact",
  ownership: "Ownership of a product result",
  unclear: "Decision when priorities are unranked",
  priorities: "Competing product requirements",
  tradeoff: "Product trade-off",
  alignment: "Aligning product, business, and delivery interests",
  feedback: "Customer feedback into the next piece of work",
  constraints: "Product goal, delivery expectation, and people",
  accountability: "Accountability and the next choice",
};

export const HIRING_MANAGER_BENCHMARK_QUESTIONS: HiringManagerBenchmarkQuestion[] = [
  {
    id: "HM-01",
    category: "understanding",
    core: true,
    question:
      "How do you work out what a product is for, who it serves, and which business objective your work is supposed to move, before you start?",
  },
  {
    id: "HM-02",
    category: "impact",
    core: true,
    question:
      "How do you connect work you personally finish to a product outcome and a business reason, without claiming a result you cannot show?",
  },
  {
    id: "HM-03",
    category: "ownership",
    core: true,
    question:
      "When a product result is yours to carry, how do you decide what you will personally own until that result is visible to users?",
  },
  {
    id: "HM-04",
    category: "unclear",
    core: true,
    question:
      "When a product goal is agreed but nobody has ranked the user needs inside it, how do you decide what you will do first?",
  },
  {
    id: "HM-05",
    category: "priorities",
    core: true,
    question:
      "How do you choose between a requirement that protects a workflow users already depend on and a requirement that opens a new business opportunity, when you can finish only one?",
  },
  {
    id: "HM-06",
    category: "tradeoff",
    core: true,
    question:
      "How do you handle a product trade-off when the simpler experience for users would miss a business goal you were asked to hit?",
  },
  {
    id: "HM-07",
    category: "alignment",
    core: true,
    question:
      "How do you align product, business, and delivery interests when each one wants a different outcome from the same release and you do not run the team?",
  },
  {
    id: "HM-08",
    category: "feedback",
    core: true,
    question:
      "How do you change what you will build next when customer feedback reaches you through someone else, and you did not hear it yourself?",
  },
  {
    id: "HM-09",
    category: "constraints",
    core: true,
    question:
      "When the product goal, the delivery expectation, and the people available cannot all be met, which one do you protect and how do you decide?",
  },
  {
    id: "HM-10",
    category: "accountability",
    core: true,
    question:
      "After a product result misses what users needed, how do you account for your part and what do you change in how you choose the next piece of work?",
  },
];

export const HIRING_MANAGER_CORE_QUESTIONS = HIRING_MANAGER_BENCHMARK_QUESTIONS.filter((q) => q.core);

export type HiringManagerDedupRow = {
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
export const HIRING_MANAGER_DEDUP_ROWS: HiringManagerDedupRow[] = [
  {
    candidate: "Who are the primary users of this product, and what are their main needs?",
    overlaps: true,
    previous: "Project PD-02. That ask is a walkthrough of the users of the product already shipped.",
    decision: "skipped",
    replacement: "HM-01 — how you find the user and the business objective before you start work.",
  },
  {
    candidate: "What was the main objective behind building this product?",
    overlaps: true,
    previous: "Project PD-03. Same past-product narration.",
    decision: "skipped",
    replacement: "HM-01.",
  },
  {
    candidate: "What customer job was this product built to take over, and what was painful about doing that job before the product existed?",
    overlaps: true,
    previous: "Project PD-01.",
    decision: "skipped",
    replacement: "HM-01.",
  },
  {
    candidate: "Which product outcome depended on the area you owned, and what would have been worse for users if that area had not shipped?",
    overlaps: true,
    previous: "Project PD-08. That ask is the past outcome of an owned area.",
    decision: "skipped",
    replacement: "HM-02 — how you connect finished work to a product outcome without inventing a result.",
  },
  {
    candidate: "Describe the business impact of your engineering work.",
    overlaps: true,
    previous:
      "Length fixture only, but the competency is the same impact claim as PD-08 and the behavioral achievement set. Not used as a scored hiring-manager question.",
    decision: "skipped",
    replacement: "HM-02.",
  },
  {
    candidate: "How did you decide which product features should be developed first?",
    overlaps: true,
    previous: "Project PD-13. Past feature order for this product.",
    decision: "skipped",
    replacement: "HM-04 — an agreed goal whose user needs are still unranked.",
  },
  {
    candidate: "How did you balance customer requests against the product roadmap?",
    overlaps: true,
    previous: "Project PD-14.",
    decision: "skipped",
    replacement: "HM-05 — protect an existing workflow or open a new business opportunity, when only one can finish.",
  },
  {
    candidate: "How did you decide what should be included in the initial product release versus a later release?",
    overlaps: true,
    previous: "Project PD-16.",
    decision: "skipped",
    replacement: "HM-05.",
  },
  {
    candidate: "Tell me about a time you took ownership of a critical issue.",
    overlaps: true,
    previous: "Behavioral item 21. A past incident, not how you carry a product result.",
    decision: "skipped",
    replacement: "HM-03 — what you personally own until users can see the result.",
  },
  {
    candidate: "How do you keep a cross-functional team accountable for the delivery commitments it made?",
    overlaps: true,
    previous: "Leadership LD-01. Team accountability, not the candidate's own product result.",
    decision: "skipped",
    replacement: "HM-03.",
  },
  {
    candidate: "When a delivery commitment slips, how do you split what you personally own from what stays with the person doing the work?",
    overlaps: true,
    previous: "Leadership LD-07.",
    decision: "skipped",
    replacement: "HM-03.",
  },
  {
    candidate: "Describe a situation where you had to make a decision with incomplete information.",
    overlaps: true,
    previous: "Behavioral item 42. A past STAR decision, not an unranked product goal.",
    decision: "skipped",
    replacement: "HM-04.",
  },
  {
    candidate: "Tell me about a time you clarified ambiguous requirements.",
    overlaps: true,
    previous: "Behavioral item 89. Also skipped by the client benchmark for the same competency.",
    decision: "skipped",
    replacement: "HM-04.",
  },
  {
    candidate: "How do you decide what to move when product priorities conflict with the team's available capacity?",
    overlaps: true,
    previous: "Leadership LD-06. The team-capacity call.",
    decision: "skipped",
    replacement: "HM-09 — which of the product goal, the delivery expectation, and the people available you protect.",
  },
  {
    candidate: "Tell me about a time you managed conflicting stakeholder expectations.",
    overlaps: true,
    previous: "Behavioral item 83. A past stakeholder story.",
    decision: "skipped",
    replacement: "HM-07 — aligning product, business, and delivery interests when you do not run the team.",
  },
  {
    candidate: "How do you handle a stakeholder who asks for extra scope close to a release the team has already committed to?",
    overlaps: true,
    previous: "Leadership LD-13.",
    decision: "skipped",
    replacement: "HM-07.",
  },
  {
    candidate: "How did you understand the actual problems users were facing?",
    overlaps: true,
    previous: "Project PD-10.",
    decision: "skipped",
    replacement: "HM-08 — feedback that reached you through someone else, and what you change next.",
  },
  {
    candidate: "After a client raises a concern, how do you follow up so they can see it was handled?",
    overlaps: true,
    previous: "Client CL-10. The client conversation, not the next product choice.",
    decision: "skipped",
    replacement: "HM-08.",
  },
  {
    candidate: "The client wants a feature delivered in two days, but your estimate is one week. What would you do?",
    overlaps: true,
    previous: "Client CL-03.",
    decision: "skipped",
    replacement: "HM-09.",
  },
  {
    candidate: "If you were given another opportunity to improve this product, what would you change and why?",
    overlaps: true,
    previous: "Project PD-20. A change to the past product.",
    decision: "skipped",
    replacement: "HM-10 — your part in a miss, and what you change in how you choose the next piece of work.",
  },
  {
    candidate: "Which assumption about users turned out to be wrong once the product was in their hands, and how did that change the product?",
    overlaps: true,
    previous: "Project PD-19.",
    decision: "skipped",
    replacement: "HM-10.",
  },
  {
    candidate: "Why should we hire you?",
    overlaps: true,
    previous: "HR-10, scored in the recruiter benchmark. It is a fit pitch, not a product judgment.",
    decision: "skipped",
    replacement: "HM-02.",
  },
  {
    candidate: "Tell me about a difficult technical decision you made.",
    overlaps: true,
    previous: "Excluded by the hiring-manager scope. A technical decision is not a product-judgment question.",
    decision: "skipped",
    replacement: "HM-06 — a product trade-off between a simpler user experience and a business goal.",
  },
  {
    candidate: "How have you mentored junior engineers?",
    overlaps: true,
    previous: "Behavioral item 25 and the leadership mentoring shape. Not a product question.",
    decision: "skipped",
    replacement: "HM-03.",
  },
  {
    candidate: "How do you work out what a product is for, who it serves, and which business objective your work is supposed to move, before you start?",
    overlaps: false,
    previous: "PD-01, PD-02, and PD-03 narrate the past product. This asks how you tie new work to a user and a business objective.",
    decision: "retained",
  },
  {
    candidate: "How do you connect work you personally finish to a product outcome and a business reason, without claiming a result you cannot show?",
    overlaps: false,
    previous: "PD-08 asks which past outcome depended on the owned area. This asks the standard of evidence.",
    decision: "retained",
  },
  {
    candidate: "When a product result is yours to carry, how do you decide what you will personally own until that result is visible to users?",
    overlaps: false,
    previous: "Behavioral ownership is a past incident. LD-01 and LD-07 are team accountability.",
    decision: "retained",
  },
  {
    candidate: "When a product goal is agreed but nobody has ranked the user needs inside it, how do you decide what you will do first?",
    overlaps: false,
    previous: "PD-13 is past feature order. Behavioral item 42 is a past incomplete-information story.",
    decision: "retained",
  },
  {
    candidate: "How do you choose between a requirement that protects a workflow users already depend on and a requirement that opens a new business opportunity, when you can finish only one?",
    overlaps: false,
    previous: "PD-14 is customer requests versus the roadmap. PD-16 is initial versus later release.",
    decision: "retained",
  },
  {
    candidate: "How do you handle a product trade-off when the simpler experience for users would miss a business goal you were asked to hit?",
    overlaps: false,
    previous: "Project trade-off asks are technical. This is a user experience versus a business goal.",
    decision: "retained",
  },
  {
    candidate: "How do you align product, business, and delivery interests when each one wants a different outcome from the same release and you do not run the team?",
    overlaps: false,
    previous: "Behavioral item 83 is a past stakeholder story. LD-13 is extra scope on a team commitment.",
    decision: "retained",
  },
  {
    candidate: "How do you change what you will build next when customer feedback reaches you through someone else, and you did not hear it yourself?",
    overlaps: false,
    previous: "PD-10 is how you learned user problems. CL-10 is the follow-up the client hears.",
    decision: "retained",
  },
  {
    candidate: "When the product goal, the delivery expectation, and the people available cannot all be met, which one do you protect and how do you decide?",
    overlaps: false,
    previous: "LD-06 asks what the team moves when capacity is short. CL-03 is what you tell the client about a date.",
    decision: "retained",
  },
  {
    candidate: "After a product result misses what users needed, how do you account for your part and what do you change in how you choose the next piece of work?",
    overlaps: false,
    previous: "PD-19 and PD-20 change the past product. This changes how you choose the next piece of work.",
    decision: "retained",
  },
];

export const HIRING_MANAGER_DATASETS_INSPECTED = [
  "benchmarks/hr-luna-vs-haiku — 20 recruiter questions, scored. Includes why we should hire you, strengths, and a biggest achievement.",
  "benchmarks/luna-vs-haiku — 100 behavioral questions, scored. Includes ownership, incomplete information, ambiguous requirements, stakeholder expectations, and impact.",
  "benchmarks/project-deep-dive-luna-vs-haiku — 20 product questions, scored. Users, objectives, feature order, roadmap, feedback, and what to change in that product.",
  "benchmarks/leadership-luna-vs-haiku — 20 leadership questions, scored. Team accountability, capacity versus priority, and late extra scope.",
  "benchmarks/client-luna-vs-haiku — 10 client questions, scored. Client dates, scope, and follow-up.",
  "benchmarks/sql-luna-vs-haiku — SQL questions, scored. No product-judgment overlap.",
];

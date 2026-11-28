/**
 * Leadership / managerial benchmark.
 * Exactly 20 core questions. One follow-up is separate and is not part of the 20.
 * Candidate facts come from the synthetic profile in the benchmark folder.
 */

export type LeadershipBenchmarkCategory =
  | "team"
  | "decision"
  | "conflict"
  | "stakeholder"
  | "delivery";

export type LeadershipBenchmarkQuestion = {
  id: string;
  category: LeadershipBenchmarkCategory;
  question: string;
  /** False for the history check. It is excluded from the 20-question average. */
  core: boolean;
  parentId?: string;
  replacedFrom?: string;
};

export const LEADERSHIP_CATEGORY_LABEL: Record<LeadershipBenchmarkCategory, string> = {
  team: "Team management and accountability",
  decision: "Decision-making and ownership",
  conflict: "Conflict and team alignment",
  stakeholder: "Stakeholder and commitment management",
  delivery: "Prioritization and delivery management",
};

export const LEADERSHIP_BENCHMARK_QUESTIONS: LeadershipBenchmarkQuestion[] = [
  {
    id: "LD-01",
    category: "team",
    core: true,
    question:
      "How do you keep a cross-functional team accountable for the delivery commitments it made when you are coordinating the work rather than doing all of it yourself?",
  },
  {
    id: "LD-02",
    category: "team",
    core: true,
    question:
      "How would you handle a teammate who repeatedly misses commitments the team already agreed, while the stakeholder date still stands?",
  },
  {
    id: "LD-03",
    category: "team",
    core: true,
    question: "How do you balance autonomy and oversight when you lead a team through a delivery commitment?",
  },
  {
    id: "LD-04",
    category: "team",
    core: true,
    question: "How would you manage an overloaded team when a stakeholder commitment cannot be dropped?",
  },
  {
    id: "LD-05",
    category: "decision",
    core: true,
    replacedFrom: "Tell me about a difficult managerial decision you made that affected product delivery.",
    question:
      "How do you make a managerial call that changes what the team will deliver in the current commitment, when both options cost something the stakeholder cares about?",
  },
  {
    id: "LD-06",
    category: "decision",
    core: true,
    question:
      "How do you decide what to move when product priorities conflict with the team's available capacity?",
  },
  {
    id: "LD-07",
    category: "decision",
    core: true,
    replacedFrom: "Describe how you take ownership when your team fails to deliver an important commitment.",
    question:
      "When a delivery commitment slips, how do you split what you personally own from what stays with the person doing the work, and what do you tell the stakeholder?",
  },
  {
    id: "LD-08",
    category: "decision",
    core: true,
    question:
      "How do you decide when a delivery risk should be escalated to a stakeholder instead of absorbed inside the team?",
  },
  {
    id: "LD-09",
    category: "conflict",
    core: true,
    question:
      "How would you manage an ongoing team conflict between two teammates about how to deliver the same commitment?",
  },
  {
    id: "LD-10",
    category: "conflict",
    core: true,
    question: "How do you align the team when people want different commitments to go first?",
  },
  {
    id: "LD-11",
    category: "conflict",
    core: true,
    question:
      "How would you handle a teammate who keeps ignoring a team decision the group already made under delivery pressure?",
  },
  {
    id: "LD-12",
    category: "conflict",
    core: true,
    replacedFrom: "How do you maintain team trust when you have to make an unpopular decision?",
    question:
      "How do you keep people contributing after you have had to say no to work they wanted to keep on the commitment?",
  },
  {
    id: "LD-13",
    category: "stakeholder",
    core: true,
    question:
      "How do you handle a stakeholder who asks for extra scope close to a release the team has already committed to?",
  },
  {
    id: "LD-14",
    category: "stakeholder",
    core: true,
    replacedFrom:
      "How would you manage conflicting expectations between product stakeholders and your delivery team?",
    question:
      "When you lead a team on a commitment, how do you decide what you will personally coordinate and what you will hand to someone else?",
  },
  {
    id: "LD-15",
    category: "stakeholder",
    core: true,
    replacedFrom: "How do you communicate delivery risks when stakeholders expect an earlier release?",
    question:
      "How do you protect the team's focus when a stakeholder adds a second commitment before the first one is finished?",
  },
  {
    id: "LD-16",
    category: "stakeholder",
    core: true,
    question:
      "How would you handle it when senior management wants to prioritize a request your team believes has low value for the people who use the workflow?",
  },
  {
    id: "LD-17",
    category: "delivery",
    core: true,
    question:
      "How do you prioritize which commitment gets people first when several important commitments need the same teammates in the same window?",
  },
  {
    id: "LD-18",
    category: "delivery",
    core: true,
    question:
      "What would you change in how the team makes commitments if delivery pressure keeps producing missed dates?",
  },
  {
    id: "LD-19",
    category: "delivery",
    core: true,
    question:
      "How would you manage a release when dependencies you do not control are late and the stakeholder date still stands?",
  },
  {
    id: "LD-20",
    category: "delivery",
    core: true,
    question:
      "How do you align the team so the commitments you accept still serve product goals when new requests keep arriving?",
  },
  {
    id: "FU-01",
    category: "decision",
    core: false,
    parentId: "LD-06",
    question: "What did you move there, and who did you tell?",
  },
];

export const LEADERSHIP_CORE_QUESTIONS = LEADERSHIP_BENCHMARK_QUESTIONS.filter((q) => q.core);

export type LeadershipDedupRow = {
  original: string;
  overlaps: boolean;
  previous: string;
  competency: string;
  decision: "skipped" | "retained";
  replacement: string;
};

/**
 * Semantic comparison against completed round benchmarks that were on disk,
 * plus routing fixtures that are not scored model runs.
 */
export const LEADERSHIP_DEDUP_ROWS: LeadershipDedupRow[] = [
  {
    original: "How do you ensure your team remains accountable for its commitments?",
    overlaps: false,
    previous:
      "Behavioral ownership items are past incidents (took ownership of a critical issue). No completed benchmark asks how accountability is kept on an ongoing commitment.",
    competency: "Ongoing delivery accountability while coordinating, not a personal ownership story.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "How would you handle a team member who repeatedly misses agreed delivery commitments?",
    overlaps: false,
    previous:
      "Behavioral failure set includes 'Tell me about a time you failed to meet a deadline' — the candidate's own miss, not how they handle someone else's repeated misses.",
    competency: "Managing another person's missed commitments against a standing date.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "How do you balance team autonomy with management oversight?",
    overlaps: false,
    previous: "Not present in HR, behavioral (100), project deep dive (20), or SQL benchmarks.",
    competency: "Autonomy versus oversight on a delivery commitment.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "How would you manage a situation where the team is overloaded but product delivery commitments cannot be ignored?",
    overlaps: false,
    previous:
      "Behavioral pressure items are personal workload. Client FAQ 'How do you handle tight deadlines?' is client communication, not an overloaded team whose commitment cannot move.",
    competency: "Team load versus a commitment that cannot be dropped.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "Tell me about a difficult managerial decision you made that affected product delivery.",
    overlaps: true,
    previous:
      "Behavioral 'Describe a situation where you made an important decision independently.' Also, 'Tell me about…' is captured by the project deep-dive detector before leadership.",
    competency: "A past hard decision. Replaced with a hypothetical managerial call that changes the current commitment.",
    decision: "skipped",
    replacement: "LD-05 — a managerial call that changes what the team will deliver, when both options cost the stakeholder something.",
  },
  {
    original: "How do you make decisions when product priorities conflict with available team capacity?",
    overlaps: false,
    previous:
      "Project PD-13 is which features to build first. Behavioral 'How do you handle competing deadlines?' is personal time management. This ask is what to move when priorities exceed capacity.",
    competency: "Priority versus capacity on team commitments.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "Describe how you take ownership when your team fails to deliver an important commitment.",
    overlaps: true,
    previous: "Behavioral 'Describe a time you took responsibility for a team's failure.'",
    competency: "Owning a team failure as a past story. Replaced with how ownership is split, and what is said, when a commitment slips.",
    decision: "skipped",
    replacement: "LD-07 — what you personally own versus what stays with the person doing the work, and what you tell the stakeholder.",
  },
  {
    original: "How do you decide when to escalate a product delivery risk to senior management?",
    overlaps: false,
    previous:
      "Behavioral 'Tell me about a time you raised a concern about a risky decision' is an ethics story. No completed benchmark scores escalation judgment.",
    competency: "When a delivery risk leaves the team and goes to a stakeholder.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "How would you handle two team members who strongly disagree about how to approach a product requirement?",
    overlaps: false,
    previous:
      "Behavioral 'Describe a time when your team disagreed on an approach' and 'How did you handle a conflict between two team members?' are past stories. The eligible form is an ongoing managerial approach. Wording drops 'product requirement' so the project round does not take it.",
    competency: "Managing an ongoing disagreement that blocks one commitment. Not a retold STAR incident.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "How do you align team members who have different opinions about product priorities?",
    overlaps: false,
    previous:
      "Distinct from the disagreement story above and from project PD-13 (feature order). This is how the group is aligned when people want different commitments first.",
    competency: "Aligning the team on commitment order.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "How would you handle a situation where a team member repeatedly ignores agreed team decisions?",
    overlaps: false,
    previous: "Behavioral disagreement items stop at the argument. None score someone who ignores a decision the group already made.",
    competency: "Follow-through when an agreed team decision is ignored.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "How do you maintain team trust when you have to make an unpopular decision?",
    overlaps: true,
    previous: "Behavioral 'Describe a situation where you had to make an unpopular but correct decision.'",
    competency: "The unpopular decision itself. Replaced with how contribution continues after a no.",
    decision: "skipped",
    replacement: "LD-12 — keeping people contributing after you said no to work they wanted to keep.",
  },
  {
    original: "How do you handle a situation where a product stakeholder requests additional scope close to a committed release?",
    overlaps: false,
    previous:
      "Project PD-14 balances customer requests against a roadmap. This ask is extra scope against a release the team has already committed to. No completed client-round model benchmark was found. Client FAQ fixtures cover changing requirements and a delivery date at risk, not this late-scope managerial call. Wording avoids 'product release' so the project detector does not take it.",
    competency: "Late scope against an existing release commitment.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "How would you manage conflicting expectations between product stakeholders and your delivery team?",
    overlaps: true,
    previous: "Behavioral 'Tell me about a time you managed conflicting stakeholder expectations.'",
    competency: "Conflicting stakeholder expectations as a past story. Replaced with delegation before a commitment starts.",
    decision: "skipped",
    replacement: "LD-14 — what you personally coordinate versus what you hand to someone else.",
  },
  {
    original: "How do you communicate delivery risks when stakeholders expect an earlier release?",
    overlaps: true,
    previous:
      "Behavioral 'Tell me about a time you had to communicate a project delay.' Client FAQ fixture: 'How do you communicate project delays to a client?' No completed client model benchmark.",
    competency: "Communicating a delay. Replaced with protecting focus when a second commitment arrives early.",
    decision: "skipped",
    replacement: "LD-15 — protecting focus when a stakeholder adds a second commitment before the first is finished.",
  },
  {
    original:
      "How would you handle a situation where senior management wants to prioritize a request that your team believes has low product value?",
    overlaps: false,
    previous:
      "Project PD-12 is whether a requested feature was valuable to users. This ask is what you do when management above you wants a low-value request prioritized. Wording avoids 'the product' so the project detector does not take it.",
    competency: "Pushing back, or not, when senior management prioritizes low-value work.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "How do you prioritize work when multiple important product commitments compete for the same resources?",
    overlaps: false,
    previous:
      "Behavioral 'How do you handle competing deadlines?' and 'Tell me about a time you managed multiple priorities' are personal workload. A hiring-manager length fixture asks 'How do you handle competing priorities?' but there is no completed hiring-manager Luna-vs-Haiku run. This ask is which commitment gets the people.",
    competency: "Staffing order across commitments that need the same people.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "What would you do if your team consistently misses product delivery deadlines?",
    overlaps: false,
    previous: "Behavioral deadline failures are the candidate's own miss, not a repeated team pattern and how commitments are made.",
    competency: "Changing how the team commits when missed dates are a pattern.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "How would you manage a product release when several important dependencies are delayed?",
    overlaps: false,
    previous:
      "Not in the completed HR, behavioral, project, or SQL sets. Client FAQ 'committed delivery date at risk' is a client-status question. Wording uses a stakeholder date and dependencies you do not control, and avoids 'product release'.",
    competency: "A release whose external dependencies are late.",
    decision: "retained",
    replacement: "",
  },
  {
    original: "How do you ensure that your team's delivery commitments remain aligned with product goals?",
    overlaps: false,
    previous:
      "Project PD-03 asks what the product objective was. This ask is how accepted commitments stay lined up with product goals as new requests arrive. Wording avoids 'the product'.",
    competency: "Keeping accepted commitments aligned with product goals.",
    decision: "retained",
    replacement: "",
  },
];

export const LEADERSHIP_DATASETS_INSPECTED = [
  "benchmarks/hr-luna-vs-haiku — 20 HR questions, completed results on disk.",
  "src/lib/behavioral-benchmark-questions.ts and benchmarks/luna-vs-haiku/results/full-100 — 100 behavioral questions. The full-100 report is the technical Luna-vs-Haiku language benchmark, not the behavioral round; the 100 behavioral question texts were still compared.",
  "benchmarks/sql-luna-vs-haiku — SQL questions, completed. No managerial overlap.",
  "benchmarks/project-deep-dive-luna-vs-haiku — 20 product questions, completed.",
  "benchmarks/luna-vs-haiku/dataset.ts — language and framework items, not an interview-round bake-off.",
  "src/lib/client-faq-routing.verify.ts — client FAQ routing fixtures, not a completed model benchmark.",
  "src/lib/five-rounds-quality.verify.ts and answer-length fixtures — hiring-manager length checks, not a completed hiring-manager model benchmark.",
  "No completed technical_screening, coding_dsa, lld, system_design, client, hiring_manager, or leadership Luna-vs-Haiku results folder was found.",
];

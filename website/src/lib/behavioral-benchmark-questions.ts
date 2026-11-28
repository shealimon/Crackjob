/**
 * Behavioral / STAR benchmark dataset — exactly 100 core questions across
 * 10 categories (10 each). Used by behavioral-benchmark.run.ts against the
 * production behavioral pipeline (Luna 6 vs Haiku). No answers are stored here.
 */

export type BehavioralCategory =
  | "Teamwork and Collaboration"
  | "Conflict Resolution"
  | "Leadership and Ownership"
  | "Failure and Mistakes"
  | "Problem Solving and Decision Making"
  | "Time Management and Pressure"
  | "Adaptability and Learning"
  | "Achievements and Impact"
  | "Communication and Stakeholder Management"
  | "Ethics, Accountability and Work Values";

export type BehavioralIntent =
  | "past_experience"
  | "failure"
  | "achievement"
  | "hypothetical"
  | "habit_or_opinion"
  | "self_reflection";

export type BehavioralBenchmarkQuestion = {
  id: number;
  category: BehavioralCategory;
  question: string;
  intent: BehavioralIntent;
};

const CATEGORIES: BehavioralCategory[] = [
  "Teamwork and Collaboration",
  "Conflict Resolution",
  "Leadership and Ownership",
  "Failure and Mistakes",
  "Problem Solving and Decision Making",
  "Time Management and Pressure",
  "Adaptability and Learning",
  "Achievements and Impact",
  "Communication and Stakeholder Management",
  "Ethics, Accountability and Work Values",
];

const RAW: string[] = [
  // A. Teamwork and Collaboration (1-10)
  "Tell me about a time you worked with a difficult team member.",
  "Describe a situation where you helped a teammate overcome a challenge.",
  "Tell me about a successful team project you contributed to.",
  "Describe a time when your team disagreed on an approach.",
  "How have you handled conflicts within your team?",
  "Tell me about a time you had to collaborate with another department.",
  "Describe a situation where you had to support a teammate under pressure.",
  "Tell me about a time you shared knowledge with your team.",
  "Describe a situation where you had to work with someone with a different working style.",
  "Tell me about a time you contributed beyond your assigned responsibilities to help your team.",
  // B. Conflict Resolution (11-20)
  "Tell me about a time you disagreed with your manager.",
  "Describe a disagreement with a colleague and how you resolved it.",
  "Tell me about a time someone challenged your technical decision.",
  "Describe a situation where you had to handle a difficult stakeholder.",
  "Tell me about a time you received criticism you disagreed with.",
  "How did you handle a conflict between two team members?",
  "Describe a situation where you had to defend your approach.",
  "Tell me about a time you had to compromise.",
  "Describe a situation where a misunderstanding affected your work.",
  "Tell me about a time you turned a disagreement into a positive outcome.",
  // C. Leadership and Ownership (21-30)
  "Tell me about a time you took ownership of a critical issue.",
  "Describe a situation where you led a project without formal authority.",
  "Tell me about a time you motivated a team during a difficult situation.",
  "Describe a time you took responsibility for a team's failure.",
  "Tell me about a time you mentored a junior developer.",
  "Describe a situation where you made an important decision independently.",
  "Tell me about a time you improved your team's engineering process.",
  "Describe a time you handled a critical production incident.",
  "Tell me about a time you influenced others to adopt your idea.",
  "Tell me about a time you demonstrated leadership during uncertainty.",
  // D. Failure and Mistakes (31-40)
  "Tell me about a professional mistake you made.",
  "Describe a project that did not go as planned.",
  "Tell me about a time you failed to meet a deadline.",
  "Describe a situation where your technical decision was wrong.",
  "Tell me about a time you introduced a bug into production.",
  "Describe a failure that taught you an important lesson.",
  "Tell me about a time you had to admit you were wrong.",
  "Describe a situation where you underestimated the complexity of a task.",
  "Tell me about a time you received negative feedback.",
  "What is the biggest professional failure you have experienced?",
  // E. Problem Solving and Decision Making (41-50)
  "Tell me about a complex problem you solved.",
  "Describe a situation where you had to make a decision with incomplete information.",
  "Tell me about a time you solved a problem under tight deadlines.",
  "Describe a situation where you had to choose between multiple technical solutions.",
  "Tell me about a time you identified a problem before it became critical.",
  "Describe a situation where you used data to make a decision.",
  "Tell me about a time you handled an unexpected technical challenge.",
  "Describe a situation where you simplified a complicated process.",
  "Tell me about a time you had to change your original approach.",
  "Describe a problem that required you to think outside the box.",
  // F. Time Management and Pressure (51-60)
  "Tell me about a time you managed multiple priorities.",
  "Describe a situation where you worked under extreme pressure.",
  "Tell me about a time you had to deliver something urgently.",
  "How do you handle competing deadlines?",
  "Tell me about a time you had to work with limited resources.",
  "Describe a situation where unexpected work disrupted your schedule.",
  "Tell me about a time you had to prioritize a critical production issue.",
  "Describe how you handled a particularly demanding project.",
  "Tell me about a time you had to adapt quickly to changing priorities.",
  "Describe a situation where you had to say no to a request because of other priorities.",
  // G. Adaptability and Learning (61-70)
  "Tell me about a time you had to learn a new technology quickly.",
  "Describe a situation where requirements changed unexpectedly.",
  "Tell me about a time you adapted to a new team or work environment.",
  "Describe a time you had to change your working style.",
  "Tell me about a time you received feedback and improved your performance.",
  "Describe a situation where you had to work outside your comfort zone.",
  "Tell me about a time you adapted to a major organizational change.",
  "Tell me about a new skill you learned to solve a work problem.",
  "Describe a time you had to handle uncertainty.",
  "Tell me about a time you changed your opinion after learning new information.",
  // H. Achievements and Impact (71-80)
  "What professional achievement are you most proud of?",
  "Tell me about a project where you made a significant impact.",
  "Describe a time you improved system performance.",
  "Tell me about a time you reduced operational costs.",
  "Describe a situation where you improved an existing process.",
  "Tell me about a time you delivered beyond expectations.",
  "Describe a project where your contribution made a measurable difference.",
  "Tell me about a time you received recognition for your work.",
  "Describe your most meaningful contribution to your previous organization.",
  "Tell me about a time you solved a problem that benefited the wider organization.",
  // I. Communication and Stakeholder Management (81-90)
  "Tell me about a time you explained a complex technical concept to a non-technical person.",
  "Describe a situation where you had to communicate bad news.",
  "Tell me about a time you managed conflicting stakeholder expectations.",
  "Describe a situation where poor communication caused a problem.",
  "Tell me about a time you convinced someone using facts or data.",
  "Describe a situation where you had to communicate under pressure.",
  "Tell me about a time you handled an unhappy client.",
  "Describe a situation where you had to present a technical solution.",
  "Tell me about a time you clarified ambiguous requirements.",
  "Tell me about a time you had to communicate a project delay.",
  // J. Ethics, Accountability and Work Values (91-100)
  "Tell me about a time you identified an ethical issue at work.",
  "Describe a situation where you had to make an unpopular but correct decision.",
  "Tell me about a time you took responsibility for something that was not entirely your fault.",
  "Describe a situation where you protected confidential information.",
  "Tell me about a time you raised a concern about a risky decision.",
  "Tell me about a time you had to choose between quality and speed.",
  "Describe a situation where you stood by your professional values.",
  "Tell me about a time you challenged an inefficient process.",
  "Describe a situation where you had to be transparent about a mistake.",
  "Tell me about a time you did the right thing even though it was difficult.",
];

function intentFor(id: number, question: string): BehavioralIntent {
  if (id === 54) return "habit_or_opinion";
  if (id >= 31 && id <= 40) return "failure";
  if (id === 71) return "self_reflection";
  if (id >= 71 && id <= 80) return "achievement";
  if (/^how (do|did|have) you/i.test(question)) return "past_experience";
  return "past_experience";
}

export const BEHAVIORAL_BENCHMARK_QUESTIONS: BehavioralBenchmarkQuestion[] = RAW.map(
  (question, i) => ({
    id: i + 1,
    category: CATEGORIES[Math.floor(i / 10)]!,
    question,
    intent: intentFor(i + 1, question),
  }),
);

/** Extra intent probes (section 6) — evaluated qualitatively, not in the 100. */
export const BEHAVIORAL_INTENT_PROBES: Array<{ kind: string; question: string }> = [
  { kind: "experience", question: "Tell me about a time you handled a difficult production issue." },
  { kind: "failure", question: "Tell me about a time you made a mistake." },
  { kind: "opinion", question: "What does good teamwork mean to you?" },
  { kind: "situational", question: "What would you do if your manager disagreed with your technical approach?" },
  { kind: "strength", question: "What is your greatest professional strength?" },
  { kind: "learning", question: "What have you learned from your biggest professional challenge?" },
];

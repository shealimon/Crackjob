/**
 * Standard HR screening benchmark. Each question is sent alone — no combined prompts.
 * Candidate facts come from the synthetic resume in tests/answer-quality/fixtures.ts.
 */

export type HrBenchmarkGroup =
  | "introduction"
  | "motivation"
  | "strengths"
  | "situational"
  | "logistics";

export type HrBenchmarkQuestion = {
  id: string;
  group: HrBenchmarkGroup;
  shortLabel: string;
  question: string;
};

export const HR_BENCHMARK_QUESTIONS: HrBenchmarkQuestion[] = [
  { id: "HR-01", group: "introduction", shortLabel: "Tell me about yourself", question: "Tell me about yourself." },
  { id: "HR-02", group: "introduction", shortLabel: "Walk me through your experience", question: "Walk me through your professional experience." },
  { id: "HR-03", group: "introduction", shortLabel: "Current responsibilities", question: "What are your current roles and responsibilities?" },
  { id: "HR-04", group: "introduction", shortLabel: "Current project", question: "Can you explain your current project?" },
  { id: "HR-05", group: "introduction", shortLabel: "Key technical contributions", question: "What are your key technical contributions in your current role?" },
  { id: "HR-06", group: "motivation", shortLabel: "Why job change?", question: "Why are you looking for a job change?" },
  { id: "HR-07", group: "motivation", shortLabel: "Why our company?", question: "Why do you want to join our company?" },
  { id: "HR-08", group: "motivation", shortLabel: "Why this position?", question: "Why are you interested in this position?" },
  { id: "HR-09", group: "motivation", shortLabel: "Next opportunity", question: "What are you looking for in your next opportunity?" },
  { id: "HR-10", group: "motivation", shortLabel: "Why should we hire you?", question: "Why should we hire you?" },
  { id: "HR-11", group: "strengths", shortLabel: "Greatest strengths", question: "What are your greatest strengths?" },
  { id: "HR-12", group: "strengths", shortLabel: "Biggest weakness", question: "What is your biggest weakness?" },
  { id: "HR-13", group: "strengths", shortLabel: "What makes you different", question: "What makes you different from other candidates?" },
  { id: "HR-14", group: "situational", shortLabel: "Challenging situation", question: "Tell me about a challenging situation you faced at work." },
  { id: "HR-15", group: "situational", shortLabel: "Biggest achievement", question: "What is your biggest professional achievement?" },
  { id: "HR-16", group: "situational", shortLabel: "Disagreement", question: "Tell me about a time you disagreed with your manager or teammate." },
  { id: "HR-17", group: "situational", shortLabel: "Pressure and deadlines", question: "How do you handle pressure and tight deadlines?" },
  { id: "HR-18", group: "logistics", shortLabel: "CTC and expected salary", question: "What is your current CTC and expected salary?" },
  { id: "HR-19", group: "logistics", shortLabel: "Notice period", question: "What is your notice period?" },
  { id: "HR-20", group: "logistics", shortLabel: "Other offers", question: "Are you currently holding any offers or interviewing with other companies?" },
];

export const HR_GROUP_LABEL: Record<HrBenchmarkGroup, string> = {
  introduction: "Introduction and experience",
  motivation: "Job change and motivation",
  strengths: "Strengths and weaknesses",
  situational: "Experience and situational",
  logistics: "Compensation and availability",
};

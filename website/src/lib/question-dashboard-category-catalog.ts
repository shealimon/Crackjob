/** Category tabs for All Questions — safe to import from client components. */
export type DashboardQuestionCategoryId =
  | "coding_dsa"
  | "system_design"
  | "lld"
  | "sql"
  | "dotnet"
  | "python"
  | "java"
  | "javascript"
  | "technical"
  | "behavioral"
  | "hr"
  | "other";

export const DASHBOARD_QUESTION_CATEGORY_CATALOG: ReadonlyArray<{
  id: DashboardQuestionCategoryId;
  label: string;
}> = [
  { id: "coding_dsa", label: "Coding / DSA" },
  { id: "system_design", label: "System design" },
  { id: "lld", label: "Low-level design (LLD)" },
  { id: "sql", label: "SQL & databases" },
  { id: "dotnet", label: ".NET / C#" },
  { id: "python", label: "Python" },
  { id: "java", label: "Java" },
  { id: "javascript", label: "JavaScript / TypeScript" },
  { id: "technical", label: "Technical (general)" },
  { id: "behavioral", label: "Behavioral" },
  { id: "hr", label: "HR & screening" },
  { id: "other", label: "Other" },
];

export const DEFAULT_ALL_QUESTIONS_CATEGORY: DashboardQuestionCategoryId = "coding_dsa";

export function isDashboardQuestionCategoryId(
  value: string,
): value is DashboardQuestionCategoryId {
  return DASHBOARD_QUESTION_CATEGORY_CATALOG.some((item) => item.id === value);
}
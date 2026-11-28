import {
  DASHBOARD_QUESTION_CATEGORY_CATALOG,
  type DashboardQuestionCategoryId,
} from "@/lib/question-dashboard-category-catalog";
import { detectSolveInterviewRound, type SolveInterviewRound } from "@/lib/solve-routing";

export type { DashboardQuestionCategoryId } from "@/lib/question-dashboard-category-catalog";

export type DashboardQuestionCategory = {
  id: DashboardQuestionCategoryId;
  label: string;
};

export const DASHBOARD_QUESTION_CATEGORIES: DashboardQuestionCategory[] = [
  ...DASHBOARD_QUESTION_CATEGORY_CATALOG,
];

const LANGUAGE_PATTERNS: Array<{ id: DashboardQuestionCategoryId; re: RegExp }> = [
  {
    id: "dotnet",
    re: /(?:\.net\b|dotnet\b|c#|csharp\b|asp\.net|entity framework|ef core|blazor|wcf|wpf|winforms)/i,
  },
  {
    id: "python",
    re: /\b(python|django|flask|fastapi|pandas|numpy|celery|gunicorn|asyncio)\b/i,
  },
  {
    id: "java",
    re: /\b(java\b|spring boot|spring framework|hibernate|jvm|maven|gradle|jdk)\b/i,
  },
  {
    id: "javascript",
    re: /\b(javascript|typescript|react\b|reactjs|node\.?js|angular|vue\.?js|next\.?js|express\.?js)\b/i,
  },
  {
    id: "sql",
    re: /\b(\bsql\b|mysql|postgres|postgresql|sql server|oracle db|sqlite|nosql|mongodb|redis|primary key|foreign key|joins?|normalization|index(?:es)?)\b/i,
  },
];

function languageCategoryId(text: string): DashboardQuestionCategoryId | null {
  for (const item of LANGUAGE_PATTERNS) {
    if (item.re.test(text)) return item.id;
  }
  return null;
}

function roundToCategory(round: SolveInterviewRound): DashboardQuestionCategoryId {
  switch (round) {
    case "coding_dsa":
      return "coding_dsa";
    case "system_design":
      return "system_design";
    case "lld":
      return "lld";
    case "sql_database":
      return "sql";
    case "behavioral":
    case "leadership":
    case "project_deep_dive":
    case "client":
      return "behavioral";
    case "hr_screening":
    case "hiring_manager":
      return "hr";
    case "technical_screening":
      return "technical";
    default:
      return "other";
  }
}

/** Bucket a cleaned question for the All Questions dashboard (heuristic, no model). */
export function classifyDashboardQuestionCategory(question: string): DashboardQuestionCategoryId {
  const text = question.trim();
  if (!text) return "other";

  const round = detectSolveInterviewRound(text);
  const byRound = roundToCategory(round);

  if (byRound === "coding_dsa" || byRound === "system_design" || byRound === "lld") {
    return byRound;
  }
  if (byRound === "sql") return "sql";

  const lang = languageCategoryId(text);
  if (lang) {
    if (lang === "sql" && byRound === "technical") return "sql";
    if (lang !== "sql") return lang;
  }

  return byRound;
}

export function dashboardCategoryLabel(id: DashboardQuestionCategoryId): string {
  return DASHBOARD_QUESTION_CATEGORIES.find((item) => item.id === id)?.label ?? "Other";
}
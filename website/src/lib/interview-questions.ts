import { prisma } from "@/lib/prisma";
import {
  canonicalQuestionKey,
  cleanDayQuestionJson,
  cleanQuestionTexts,
  isMeaninglessQuestion,
} from "@/lib/question-clean";
import {
  classifyDashboardQuestionCategory,
  dashboardCategoryLabel,
  DASHBOARD_QUESTION_CATEGORIES,
} from "@/lib/question-dashboard-category";
import type { DashboardQuestionCategoryId } from "@/lib/question-dashboard-category-catalog";
import { sha256 } from "@/lib/hash";
import { extractRawQuestionTexts } from "@/lib/question-json";
import { istWallClockDate } from "@/lib/ist-now";
import { polishQuestionList } from "@/lib/question-polish";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function buildStoredDayJson(date: string, questions: string[]): string {
  const startedAt = `${date}T12:00:00+05:30`;
  return JSON.stringify({
    date,
    sessions: [
      {
        sessionId: "synced",
        startedAt,
        mode: "",
        entries: questions.map((question, index) => ({
          id: `q-${index + 1}`,
          time: startedAt,
          question,
          synced: true,
        })),
      },
    ],
  });
}

/** Heuristic clean, Luna KEEP/polish once, then persist questions-only JSON. */
async function prepareInterviewDayForDb(
  userId: string,
  date: string,
  rawJson: string,
): Promise<string> {
  const cleaned = cleanDayQuestionJson(rawJson);
  const texts = extractRawQuestionTexts(cleaned);
  if (texts.length === 0) {
    return JSON.stringify({ date, sessions: [] });
  }

  const polished = await polishQuestionList(date, texts, {
    preserveSimilar: true,
    cacheKey: `u:${userId}:${date}`,
  });
  if (polished.length === 0) {
    return JSON.stringify({ date, sessions: [] });
  }
  return buildStoredDayJson(date, polished);
}

export type DayQuestions = {
  date: string;
  questions: string[];
  /** Distinct users who contributed questions that day (Question ALL only). */
  userCount?: number;
};

export type QuestionPageMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type CategoryQuestions = {
  id: DashboardQuestionCategoryId;
  label: string;
  questions: string[];
};

export type QuestionStreamEvent =
  | ({
      type: "meta";
    } & QuestionPageMeta & {
        view?: "date" | "category";
        totalQuestions?: number;
        categoryId?: DashboardQuestionCategoryId;
      })
  | { type: "day"; day: DayQuestions }
  | { type: "category"; category: CategoryQuestions }
  | { type: "done" };

const ALL_QUESTIONS_MAX_DAYS = 180;

/** Upsert one DB row per calendar day — Luna-validated questions-only JSON (no Luna on GET). */
export async function upsertInterviewDayFiles(
  userId: string,
  days: Array<{ date: string; question: string }>,
) {
  const saved: string[] = [];

  for (const item of days) {
    const date = item.date.trim();
    const raw = item.question.trim();
    if (!DATE_RE.test(date) || !raw) continue;

    const question = await prepareInterviewDayForDb(userId, date, raw);

    await prisma.interviewQuestion.upsert({
      where: {
        userId_date: { userId, date },
      },
      create: {
        userId,
        date,
        question,
      },
      update: {
        question,
      },
    });

    saved.push(date);
  }

  return saved;
}

/** Parse day JSON and return cleaned question texts (deduped, unclear audio dropped). */
export function parseDayQuestions(date: string, questionJson: string): DayQuestions {
  try {
    const parsed = JSON.parse(questionJson) as {
      date?: string;
    };
    const questions = cleanQuestionTexts(extractRawQuestionTexts(questionJson));
    return {
      date: parsed.date && DATE_RE.test(parsed.date) ? parsed.date : date,
      questions,
    };
  } catch {
    return { date, questions: [] };
  }
}

export async function listInterviewQuestions(
  userId: string,
  options?: {
    limit?: number;
    cursor?: string;
  },
) {
  const limit = Math.min(Math.max(options?.limit ?? 50, 1), 100);

  return prisma.interviewQuestion.findMany({
    where: {
      userId,
      ...(options?.cursor ? { date: { lt: options.cursor } } : {}),
    },
    orderBy: { date: "desc" },
    take: limit,
    select: {
      id: true,
      date: true,
      question: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

/** Paginated day rows for the website — recent dates first; questions text only. */
export async function streamInterviewQuestionsPage(
  userId: string,
  options: {
    page?: number;
    pageSize?: number;
  } | undefined,
  emit: (event: QuestionStreamEvent) => void,
) {
  const pageSize = Math.min(Math.max(options?.pageSize ?? 10, 1), 50);
  const page = Math.max(options?.page ?? 1, 1);
  const skip = (page - 1) * pageSize;

  const [total, rows] = await Promise.all([
    prisma.interviewQuestion.count({ where: { userId } }),
    prisma.interviewQuestion.findMany({
      where: { userId },
      orderBy: { date: "desc" },
      skip,
      take: pageSize,
      select: {
        date: true,
        question: true,
      },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  emit({ type: "meta", page, pageSize, total, totalPages });

  for (const row of rows) {
    const parsed = parseDayQuestions(row.date, row.question);
    if (parsed.questions.length === 0) continue;
    if (parsed.questions.length === 0) continue;
    emit({ type: "day", day: parsed });
  }

  emit({ type: "done" });
}

export async function listInterviewQuestionsPage(
  userId: string,
  options?: {
    page?: number;
    pageSize?: number;
  },
) {
  const days: DayQuestions[] = [];
  let meta: QuestionPageMeta = { page: 1, pageSize: 10, total: 0, totalPages: 1 };
  await streamInterviewQuestionsPage(userId, options, (event) => {
    if (event.type === "meta") {
      meta = {
        page: event.page,
        pageSize: event.pageSize,
        total: event.total,
        totalPages: event.totalPages,
      };
    }
    if (event.type === "day") days.push(event.day);
  });
  return { days, ...meta };
}

/** All users' questions, grouped by date (stored rows already Luna-filtered at sync). */
export async function streamAllInterviewQuestionsPage(
  options: {
    page?: number;
    pageSize?: number;
  } | undefined,
  emit: (event: QuestionStreamEvent) => void,
) {
  const pageSize = Math.min(Math.max(options?.pageSize ?? 10, 1), 50);
  const page = Math.max(options?.page ?? 1, 1);
  const skip = (page - 1) * pageSize;

  const dateGroups = await prisma.interviewQuestion.groupBy({
    by: ["date"],
    orderBy: { date: "desc" },
  });
  const total = dateGroups.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const pageDates = dateGroups.slice(skip, skip + pageSize).map((row) => row.date);

  emit({ type: "meta", page, pageSize, total, totalPages });

  if (pageDates.length === 0) {
    emit({ type: "done" });
    return;
  }

  const rows = await prisma.interviewQuestion.findMany({
    where: { date: { in: pageDates } },
    select: { date: true, question: true, userId: true },
  });

  const rawByDate = new Map<string, string[]>();
  const usersByDate = new Map<string, Set<string>>();
  for (const date of pageDates) {
    rawByDate.set(date, []);
    usersByDate.set(date, new Set());
  }
  for (const row of rows) {
    const extracted = extractRawQuestionTexts(row.question);
    if (extracted.length === 0) continue;
    const list = rawByDate.get(row.date);
    if (!list) continue;
    list.push(...extracted);
    usersByDate.get(row.date)?.add(row.userId);
  }

  for (const date of pageDates) {
    const questions = cleanQuestionTexts(rawByDate.get(date) ?? []);
    if (questions.length === 0) continue;
    emit({
      type: "day",
      day: {
        date,
        questions,
        userCount: usersByDate.get(date)?.size ?? 0,
      },
    });
  }

  emit({ type: "done" });
}

export async function listAllInterviewQuestionsPage(options?: {
  page?: number;
  pageSize?: number;
}) {
  const days: DayQuestions[] = [];
  let meta: QuestionPageMeta = { page: 1, pageSize: 10, total: 0, totalPages: 1 };
  await streamAllInterviewQuestionsPage(options, (event) => {
    if (event.type === "meta") {
      meta = {
        page: event.page,
        pageSize: event.pageSize,
        total: event.total,
        totalPages: event.totalPages,
      };
    }
    if (event.type === "day") days.push(event.day);
  });
  return { days, ...meta };
}

const CATEGORY_CACHE_PREFIX = "cat:";
const CATEGORY_CACHE_VERSION = "3-sync-luna";

type CategoryCacheRow = { sourceHash: string; questions: string };

async function readCategoryBuildCache(cacheDate: string): Promise<CategoryCacheRow | null> {
  const rows = await prisma.$queryRaw<CategoryCacheRow[]>`
    SELECT "sourceHash", questions FROM "QuestionAllCache" WHERE date = ${cacheDate} LIMIT 1
  `;
  return rows[0] ?? null;
}

async function writeCategoryBuildCache(cacheDate: string, hash: string, questionsJson: string) {
  const updatedAt = istWallClockDate();
  await prisma.$executeRaw`
    INSERT INTO "QuestionAllCache" (date, "sourceHash", questions, "updatedAt")
    VALUES (${cacheDate}, ${hash}, ${questionsJson}, ${updatedAt})
    ON CONFLICT (date) DO UPDATE
    SET "sourceHash" = EXCLUDED."sourceHash",
        questions = EXCLUDED.questions,
        "updatedAt" = ${updatedAt}
  `;
}

function parseCachedQuestionList(json: string): string[] | null {
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!Array.isArray(parsed)) return null;
    return parsed
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean);
  } catch {
    return null;
  }
}

async function listAllQuestionSyncDates(): Promise<string[]> {
  const dateGroups = await prisma.interviewQuestion.groupBy({
    by: ["date"],
    orderBy: { date: "desc" },
  });
  return dateGroups.map((row) => row.date).slice(0, ALL_QUESTIONS_MAX_DAYS);
}

function datesCatalogHash(dates: string[]): string {
  return sha256(`${CATEGORY_CACHE_VERSION}\ncatalog\n${dates.join("\n")}`);
}

function categoryBuildHash(categoryId: DashboardQuestionCategoryId, dates: string[]): string {
  return sha256(`${CATEGORY_CACHE_VERSION}\n${categoryId}\n${dates.join("\n")}`);
}

function categoryCacheKey(categoryId: DashboardQuestionCategoryId): string {
  return `${CATEGORY_CACHE_PREFIX}${categoryId}`;
}

/** Fast tab list — no question scan. */
export async function getAllQuestionsCategoryMeta() {
  const dates = await listAllQuestionSyncDates();
  return {
    categories: DASHBOARD_QUESTION_CATEGORIES.map((item) => ({
      id: item.id,
      label: item.label,
    })),
    daysScanned: dates.length,
    catalogHash: datesCatalogHash(dates),
  };
}

async function buildInterviewQuestionsForCategory(
  categoryId: DashboardQuestionCategoryId,
  allDates: string[],
): Promise<string[]> {
  const cacheDate = categoryCacheKey(categoryId);
  const hash = categoryBuildHash(categoryId, allDates);
  try {
    const cached = await readCategoryBuildCache(cacheDate);
    if (cached?.sourceHash === hash) {
      const parsed = parseCachedQuestionList(cached.questions);
      if (parsed) {
        return parsed.filter((q) => !isMeaninglessQuestion(q));
      }
    }
  } catch {
    // build below
  }

  const questions: string[] = [];
  const seen = new Set<string>();

  const DATE_BATCH = 8;
  for (let i = 0; i < allDates.length; i += DATE_BATCH) {
    const batchDates = allDates.slice(i, i + DATE_BATCH);
    const rows = await prisma.interviewQuestion.findMany({
      where: { date: { in: batchDates } },
      select: { date: true, question: true },
    });

    const rawByDate = new Map<string, string[]>();
    for (const date of batchDates) rawByDate.set(date, []);
    for (const row of rows) {
      const extracted = extractRawQuestionTexts(row.question);
      if (extracted.length === 0) continue;
      rawByDate.get(row.date)?.push(...extracted);
    }

    for (const date of batchDates) {
      const raw = rawByDate.get(date) ?? [];
      if (raw.length === 0) continue;
      const dayQuestions = cleanQuestionTexts(raw);
      for (const q of dayQuestions) {
        if (isMeaninglessQuestion(q)) continue;
        if (classifyDashboardQuestionCategory(q) !== categoryId) continue;
        const key = canonicalQuestionKey(q);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        questions.push(q);
      }
    }
  }

  try {
    await writeCategoryBuildCache(cacheDate, hash, JSON.stringify(questions));
  } catch {
    // serve without persisting
  }
  return questions;
}

/** One topic only — cached per category after first build. */
export async function streamInterviewQuestionsForCategory(
  categoryId: DashboardQuestionCategoryId,
  emit: (event: QuestionStreamEvent) => void,
) {
  const allDates = await listAllQuestionSyncDates();
  emit({
    type: "meta",
    view: "category",
    categoryId,
    page: 1,
    pageSize: allDates.length,
    total: allDates.length,
    totalPages: 1,
    totalQuestions: 0,
  });

  if (allDates.length === 0) {
    emit({
      type: "category",
      category: { id: categoryId, label: dashboardCategoryLabel(categoryId), questions: [] },
    });
    emit({ type: "done" });
    return;
  }

  const questions = await buildInterviewQuestionsForCategory(categoryId, allDates);
  const category: CategoryQuestions = {
    id: categoryId,
    label: dashboardCategoryLabel(categoryId),
    questions,
  };
  emit({ type: "category", category });
  emit({
    type: "meta",
    view: "category",
    categoryId,
    page: 1,
    pageSize: allDates.length,
    total: allDates.length,
    totalPages: 1,
    totalQuestions: questions.length,
  });
  emit({ type: "done" });
}

export async function getInterviewQuestionsForCategory(
  categoryId: DashboardQuestionCategoryId,
): Promise<CategoryQuestions & { daysScanned: number }> {
  const allDates = await listAllQuestionSyncDates();
  const questions =
    allDates.length === 0
      ? []
      : await buildInterviewQuestionsForCategory(categoryId, allDates);
  return {
    id: categoryId,
    label: dashboardCategoryLabel(categoryId),
    questions,
    daysScanned: allDates.length,
  };
}

/** All categories in one response (legacy — prefer single-category loads). */
export async function streamAllInterviewQuestionsByCategory(
  emit: (event: QuestionStreamEvent) => void,
) {
  const allDates = await listAllQuestionSyncDates();
  emit({
    type: "meta",
    view: "category",
    page: 1,
    pageSize: allDates.length,
    total: allDates.length,
    totalPages: 1,
    totalQuestions: 0,
  });

  if (allDates.length === 0) {
    emit({ type: "done" });
    return;
  }

  let totalQuestions = 0;
  for (const def of DASHBOARD_QUESTION_CATEGORIES) {
    const questions = await buildInterviewQuestionsForCategory(def.id, allDates);
    totalQuestions += questions.length;
    if (questions.length === 0) continue;
    emit({
      type: "category",
      category: { id: def.id, label: def.label, questions },
    });
  }

  emit({
    type: "meta",
    view: "category",
    page: 1,
    pageSize: allDates.length,
    total: allDates.length,
    totalPages: 1,
    totalQuestions,
  });
  emit({ type: "done" });
}

export async function listAllInterviewQuestionsByCategory(): Promise<{
  categories: CategoryQuestions[];
  totalQuestions: number;
  daysScanned: number;
}> {
  const categories: CategoryQuestions[] = [];
  let totalQuestions = 0;
  let daysScanned = 0;
  await streamAllInterviewQuestionsByCategory((event) => {
    if (event.type === "meta" && event.totalQuestions != null && event.totalQuestions > 0) {
      totalQuestions = event.totalQuestions;
      daysScanned = event.total;
    }
    if (event.type === "category") categories.push(event.category);
  });
  return { categories, totalQuestions, daysScanned };
}

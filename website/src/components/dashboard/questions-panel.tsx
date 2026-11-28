"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PanelLoading } from "@/components/dashboard/panel-loading";
import { Spinner } from "@/components/loading-button";

type DayQuestions = {
  date: string;
  questions: string[];
  userCount?: number;
};

type CategoryQuestions = {
  id: string;
  label: string;
  questions: string[];
};

type QuestionsResponse = {
  days: DayQuestions[];
  categories: CategoryQuestions[];
  view: "date" | "category";
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  totalQuestions?: number;
  complete: boolean;
  error?: string;
};

const PAGE_SIZE = 10;

function formatDateLabel(date: string) {
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function pageWindow(current: number, total: number) {
  const maxButtons = 5;
  if (total <= maxButtons) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  let start = Math.max(1, current - 2);
  let end = start + maxButtons - 1;
  if (end > total) {
    end = total;
    start = Math.max(1, end - maxButtons + 1);
  }
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

function emptyPage(page: number, view: "date" | "category" = "date"): QuestionsResponse {
  return {
    days: [],
    categories: [],
    view,
    page,
    pageSize: PAGE_SIZE,
    total: 0,
    totalPages: 1,
    complete: false,
  };
}

async function readNdjson(
  res: Response,
  onEvent: (event: Record<string, unknown>) => void,
  signal?: AbortSignal,
) {
  if (!res.body) {
    throw new Error("No stream");
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  while (true) {
    if (signal?.aborted) {
      await reader.cancel().catch(() => undefined);
      return;
    }
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      onEvent(JSON.parse(line) as Record<string, unknown>);
    }
  }
  if (buf.trim()) onEvent(JSON.parse(buf) as Record<string, unknown>);
}

function CategoryCard({ category }: { category: CategoryQuestions }) {
  return (
    <section id={`qcat-${category.id}`} className="scroll-mt-8 rounded-2xl border border-black/8 bg-white p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-black">{category.label}</h2>
        <p className="shrink-0 text-xs tabular-nums text-black/40">
          {category.questions.length} {category.questions.length === 1 ? "question" : "questions"}
        </p>
      </div>
      <ol className="mt-4 space-y-3">
        {category.questions.map((question, index) => (
          <li key={`${category.id}-${index}`} className="flex gap-3 text-sm leading-relaxed text-black/80">
            <span className="mt-0.5 w-5 shrink-0 text-right text-xs tabular-nums text-black/35">
              {index + 1}.
            </span>
            <span className="min-w-0 whitespace-pre-wrap">{question}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function DayCard({ day, reveal }: { day: DayQuestions; reveal: boolean }) {
  const [shown, setShown] = useState(reveal ? 0 : day.questions.length);

  useEffect(() => {
    setShown(reveal ? 0 : day.questions.length);
  }, [day.date, day.questions.length, reveal]);

  useEffect(() => {
    if (shown >= day.questions.length) return;
    const delay = shown < 12 ? 32 : 0;
    const t = window.setTimeout(() => {
      setShown((n) => (delay === 0 ? day.questions.length : Math.min(n + 1, day.questions.length)));
    }, delay);
    return () => window.clearTimeout(t);
  }, [shown, day.questions.length]);

  const visible = day.questions.slice(0, shown);

  return (
    <section className="rounded-2xl border border-black/8 bg-white p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-black">{formatDateLabel(day.date)}</h2>
        <p className="flex shrink-0 items-center gap-2 text-xs tabular-nums text-black/40">
          {day.userCount != null && day.userCount > 0 ? (
            <>
              <span className="rounded-full bg-black/[0.05] px-2 py-0.5 font-medium text-black/60">
                {day.userCount} {day.userCount === 1 ? "user" : "users"}
              </span>
              <span className="text-black/20" aria-hidden>
                ·
              </span>
            </>
          ) : null}
          <span>
            {day.questions.length} {day.questions.length === 1 ? "question" : "questions"}
          </span>
        </p>
      </div>
      <ol className="mt-4 space-y-3">
        {visible.map((question, index) => (
          <li
            key={`${day.date}-${index}`}
            className="flex gap-3 text-sm leading-relaxed text-black/80"
            style={{
              animation: reveal ? "questionFade 0.28s ease-out" : undefined,
            }}
          >
            <span className="mt-0.5 w-5 shrink-0 text-right text-xs tabular-nums text-black/35">
              {index + 1}.
            </span>
            <span className="min-w-0 whitespace-pre-wrap">{question}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

type QuestionsPanelProps = {
  title?: string;
  subtitle?: string;
  endpoint?: string;
  view?: "date" | "category";
  loadingLabel?: string;
  emptyTitle?: string;
  emptyBody?: string;
};

export function QuestionsPanel({
  title = "Questions",
  subtitle = "Interview questions synced from the desktop app, newest days first.",
  endpoint = "/api/questions",
  view = "date",
  loadingLabel = "Loading questions…",
  emptyTitle = "No questions yet",
  emptyBody = "Questions from interviews will show up here after the Windows app syncs.",
}: QuestionsPanelProps = {}) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<QuestionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liveDates, setLiveDates] = useState<Set<string>>(() => new Set());

  const cacheRef = useRef<Map<number, QuestionsResponse>>(new Map());
  const viewingRef = useRef(1);
  const inflightRef = useRef<Map<number, Promise<void>>>(new Map());
  const controllersRef = useRef<Map<number, AbortController>>(new Map());

  const applyEvent = useCallback((targetPage: number, event: Record<string, unknown>) => {
    const display = viewingRef.current === targetPage;
    const type = event.type;
    if (type === "error") {
      if (display) {
        setError(typeof event.error === "string" ? event.error : "Could not load questions.");
      }
      return;
    }
    if (type === "meta") {
      const streamView =
        event.view === "category" ? "category" : view === "category" ? "category" : "date";
      const prev = cacheRef.current.get(targetPage) ?? emptyPage(targetPage, streamView);
      const totalQuestions =
        typeof event.totalQuestions === "number" && event.totalQuestions > 0
          ? event.totalQuestions
          : prev.totalQuestions;
      const next: QuestionsResponse = {
        ...prev,
        view: streamView,
        page: Number(event.page) || targetPage,
        pageSize: Number(event.pageSize) || PAGE_SIZE,
        total: Number(event.total) || 0,
        totalPages: Number(event.totalPages) || 1,
        totalQuestions,
        complete: prev.complete ? true : false,
      };
      cacheRef.current.set(targetPage, next);
      if (display) {
        setData(next);
        setPage(next.page);
      }
      return;
    }
    if (type === "category") {
      const category = event.category as CategoryQuestions;
      const prev = cacheRef.current.get(targetPage) ?? emptyPage(targetPage, "category");
      if (prev.categories.some((item) => item.id === category.id)) return;
      const next: QuestionsResponse = {
        ...prev,
        view: "category",
        categories: [...prev.categories, category],
      };
      cacheRef.current.set(targetPage, next);
      if (display) {
        setData(next);
        setLoading(false);
      }
      return;
    }
    if (type === "day") {
      const day = event.day as DayQuestions;
      const prev = cacheRef.current.get(targetPage) ?? emptyPage(targetPage);
      if (prev.days.some((item) => item.date === day.date)) return;
      const next: QuestionsResponse = {
        ...prev,
        days: [...prev.days, day],
      };
      cacheRef.current.set(targetPage, next);
      if (display) {
        setLiveDates((cur) => {
          const copy = new Set(cur);
          copy.add(day.date);
          return copy;
        });
        setData(next);
        setLoading(false);
      }
      return;
    }
    if (type === "done") {
      const prev = cacheRef.current.get(targetPage) ?? emptyPage(targetPage);
      const next = { ...prev, complete: true };
      cacheRef.current.set(targetPage, next);
      if (display) {
        setData(next);
        setLoading(false);
      }
    }
  }, [view]);

  const startPage = useCallback(
    (targetPage: number) => {
      const cached = cacheRef.current.get(targetPage);
      if (cached?.complete) return Promise.resolve();
      const existing = inflightRef.current.get(targetPage);
      if (existing) return existing;

      const controller = new AbortController();
      controllersRef.current.set(targetPage, controller);
      const run = (async () => {
        const sep = endpoint.includes("?") ? "&" : "?";
        const pageQuery =
          view === "category"
            ? "stream=1"
            : `page=${targetPage}&pageSize=${PAGE_SIZE}&stream=1`;
        const res = await fetch(`${endpoint}${sep}${pageQuery}`, { signal: controller.signal });
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error || "Could not load questions.");
        }
        await readNdjson(res, (event) => applyEvent(targetPage, event), controller.signal);
      })()
        .catch((err) => {
          if (controller.signal.aborted) return;
          if (viewingRef.current === targetPage) {
            setError(err instanceof Error ? err.message : "Could not load questions.");
            if (!cacheRef.current.get(targetPage)?.days.length) setData(null);
            setLoading(false);
          }
        })
        .finally(() => {
          inflightRef.current.delete(targetPage);
          controllersRef.current.delete(targetPage);
        });
      inflightRef.current.set(targetPage, run);
      return run;
    },
    [applyEvent, endpoint, view],
  );

  const prefetch = useCallback(
    (targetPage: number) => {
      if (targetPage < 1) return;
      const cached = cacheRef.current.get(targetPage);
      if (cached?.complete) return;
      void startPage(targetPage);
    },
    [startPage],
  );

  const load = useCallback(
    async (nextPage: number) => {
      viewingRef.current = nextPage;
      setError(null);
      setPage(nextPage);
      const cached = cacheRef.current.get(nextPage);
      const hasCached =
        view === "category" ? (cached?.categories.length ?? 0) > 0 : (cached?.days.length ?? 0) > 0;
      if (hasCached && cached) {
        setLiveDates(new Set());
        setData(cached);
        setLoading(!cached.complete);
      } else {
        setData(null);
        setLoading(true);
      }
      await startPage(nextPage);
      if (viewingRef.current !== nextPage) return;
      const done = cacheRef.current.get(nextPage);
      if (done?.complete) {
        setData(done);
        setLoading(false);
      }
    },
    [startPage, view],
  );

  useEffect(() => {
    cacheRef.current.clear();
    inflightRef.current.clear();
    for (const controller of controllersRef.current.values()) controller.abort();
    controllersRef.current.clear();
    void load(1);
    return () => {
      for (const controller of controllersRef.current.values()) controller.abort();
    };
    // Reload when the panel endpoint or view changes (Questions vs Question ALL).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint, view]);

  const isCategoryView = data?.view === "category" || view === "category";

  useEffect(() => {
    if (isCategoryView) return;
    if (!data?.complete) return;
    if (page < data.totalPages) prefetch(page + 1);
    if (page > 1) prefetch(page - 1);
  }, [data?.complete, data?.totalPages, isCategoryView, page, prefetch]);
  const totalPages = data?.totalPages ?? 1;
  const pages = pageWindow(page, totalPages);
  const questionCount = isCategoryView
    ? (data?.totalQuestions ??
      data?.categories.reduce((sum, cat) => sum + cat.questions.length, 0) ??
      0)
    : (data?.days.reduce((sum, day) => sum + day.questions.length, 0) ?? 0);
  const streaming = Boolean(data && !data.complete && !error);
  const categoryJump = data?.categories ?? [];

  return (
    <div className="flex min-h-[calc(100vh-8rem)] flex-col space-y-8">
      <style>{`@keyframes questionFade { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }`}</style>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-black sm:text-3xl">
          {title}
        </h1>
        <p className="mt-2 text-sm text-black/50">{subtitle}</p>
      </div>

      <div className="flex-1 space-y-4">
        {loading && !(isCategoryView ? data?.categories.length : data?.days.length) ? (
          <PanelLoading label={loadingLabel} />
        ) : null}

        {error ? (
          <div className="rounded-2xl border border-black/10 bg-white p-6 text-sm text-black/60">
            {error}
          </div>
        ) : null}

        {!loading && !error && data && data.complete && questionCount === 0 ? (
          <div className="rounded-2xl border border-black/8 bg-white p-8 text-center">
            <p className="text-sm font-medium text-black">{emptyTitle}</p>
            <p className="mt-2 text-sm text-black/50">{emptyBody}</p>
          </div>
        ) : null}

        {isCategoryView && categoryJump.length > 1 ? (
          <nav
            className="-mx-1 flex flex-wrap gap-2 pb-1"
            aria-label="Question categories"
          >
            {categoryJump.map((cat) => (
              <a
                key={cat.id}
                href={`#qcat-${cat.id}`}
                className="rounded-full border border-black/10 bg-white px-3 py-1 text-[12px] font-medium text-black/65 transition hover:border-black/20 hover:text-black"
              >
                {cat.label}
                <span className="ml-1.5 tabular-nums text-black/40">{cat.questions.length}</span>
              </a>
            ))}
          </nav>
        ) : null}

        {isCategoryView
          ? data?.categories.map((category) => (
              <CategoryCard key={category.id} category={category} />
            ))
          : data?.days.map((day) => (
              <DayCard key={day.date} day={day} reveal={liveDates.has(day.date)} />
            ))}

        {streaming || (loading && (isCategoryView ? !data?.categories.length : !data?.days.length)) ? (
          <div
            className="flex items-center justify-center gap-2 py-3 text-xs text-black/45"
            role="status"
            aria-live="polite"
          >
            <Spinner className="size-3.5" />
            {isCategoryView ? "Grouping questions…" : "Loading more days…"}
          </div>
        ) : null}
      </div>

      {data && !isCategoryView && data.total > 0 ? (
        <footer className="sticky bottom-0 border-t border-black/8 bg-[var(--dash-bg)] pt-4 pb-1">
          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-xs text-black/45">
              Page {page} of {totalPages}
              {questionCount > 0
                ? ` · ${questionCount} question${questionCount === 1 ? "" : "s"} on this page`
                : ""}
              {data.total > 0 ? ` · ${data.total} day${data.total === 1 ? "" : "s"} total` : ""}
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 1 || (loading && !data.days.length)}
                onClick={() => void load(page - 1)}
                className="rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-black/60 transition hover:bg-black/[0.04] hover:text-black disabled:pointer-events-none disabled:opacity-35"
              >
                Prev
              </button>
              {pages.map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={loading && !data.days.length}
                  onClick={() => void load(n)}
                  className={`min-w-8 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition ${
                    n === page
                      ? "bg-black text-white"
                      : "text-black/60 hover:bg-black/[0.04] hover:text-black"
                  } disabled:pointer-events-none disabled:opacity-35`}
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                disabled={page >= totalPages || (loading && !data.days.length)}
                onClick={() => void load(page + 1)}
                className="rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-black/60 transition hover:bg-black/[0.04] hover:text-black disabled:pointer-events-none disabled:opacity-35"
              >
                Next
              </button>
            </div>
          </div>
        </footer>
      ) : null}

      {data && isCategoryView && data.complete && questionCount > 0 ? (
        <footer className="border-t border-black/8 pt-4 pb-1">
          <p className="text-xs text-black/45">
            {questionCount} question{questionCount === 1 ? "" : "s"} across {data.categories.length}{" "}
            categor{data.categories.length === 1 ? "y" : "ies"}
            {data.total > 0
              ? ` · scanned ${data.total} day${data.total === 1 ? "" : "s"} of sync data`
              : ""}
          </p>
        </footer>
      ) : null}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PanelLoading } from "@/components/dashboard/panel-loading";
import { Spinner } from "@/components/loading-button";
import {
  DASHBOARD_QUESTION_CATEGORY_CATALOG,
  DEFAULT_ALL_QUESTIONS_CATEGORY,
  type DashboardQuestionCategoryId,
} from "@/lib/question-dashboard-category-catalog";

type CategoryQuestions = {
  id: DashboardQuestionCategoryId;
  label: string;
  questions: string[];
};

type CategoryCacheEntry = {
  loaded: CategoryQuestions | null;
  loading: boolean;
  error: string | null;
};

async function readNdjson(
  res: Response,
  onEvent: (event: Record<string, unknown>) => void,
  signal?: AbortSignal,
) {
  if (!res.body) throw new Error("No stream");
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
    <section className="rounded-2xl border border-black/8 bg-white p-5 sm:p-6">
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

type QuestionsCategoryPanelProps = {
  title?: string;
  subtitle?: string;
  endpoint?: string;
  loadingLabel?: string;
  emptyTitle?: string;
  emptyBody?: string;
};

export function QuestionsCategoryPanel({
  title = "All User Questions",
  subtitle = "Pick a topic — each section loads when you open it (already loaded topics stay cached).",
  endpoint = "/api/questions/all?view=category",
  loadingLabel = "Loading questions…",
  emptyTitle = "No questions yet",
  emptyBody = "Questions from all users will show up here after the Windows app syncs.",
}: QuestionsCategoryPanelProps) {
  const [activeId, setActiveId] = useState<DashboardQuestionCategoryId>(
    DEFAULT_ALL_QUESTIONS_CATEGORY,
  );
  const [daysScanned, setDaysScanned] = useState<number | null>(null);
  const cacheRef = useRef<Map<DashboardQuestionCategoryId, CategoryCacheEntry>>(new Map());
  const inflightRef = useRef<Map<DashboardQuestionCategoryId, AbortController>>(new Map());
  const [, bump] = useState(0);

  const refresh = useCallback(() => {
    bump((n) => n + 1);
  }, []);

  const ensureCategory = useCallback(
    async (categoryId: DashboardQuestionCategoryId) => {
      const existing = cacheRef.current.get(categoryId);
      if (existing?.loaded) return;
      if (existing?.loading) return;

      const prior = cacheRef.current.get(categoryId);
      cacheRef.current.set(categoryId, {
        loaded: prior?.loaded ?? null,
        loading: true,
        error: null,
      });
      refresh();

      const priorController = inflightRef.current.get(categoryId);
      priorController?.abort();
      const controller = new AbortController();
      inflightRef.current.set(categoryId, controller);

      let category: CategoryQuestions | null = null;
      let fetchError: string | null = null;

      try {
        const sep = endpoint.includes("?") ? "&" : "?";
        const res = await fetch(
          `${endpoint}${sep}category=${categoryId}&stream=1`,
          { signal: controller.signal },
        );
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error || "Could not load questions.");
        }
        await readNdjson(
          res,
          (event) => {
            if (event.type === "meta" && typeof event.total === "number") {
              setDaysScanned(Number(event.total));
            }
            if (event.type === "category") {
              category = event.category as CategoryQuestions;
            }
          },
          controller.signal,
        );
      } catch (err) {
        if (!controller.signal.aborted) {
          fetchError = err instanceof Error ? err.message : "Could not load questions.";
        }
      } finally {
        if (inflightRef.current.get(categoryId) === controller) {
          inflightRef.current.delete(categoryId);
        }
      }

      if (controller.signal.aborted) return;

      cacheRef.current.set(categoryId, {
        loaded:
          category ??
          ({
            id: categoryId,
            label:
              DASHBOARD_QUESTION_CATEGORY_CATALOG.find((c) => c.id === categoryId)?.label ??
              categoryId,
            questions: [],
          } satisfies CategoryQuestions),
        loading: false,
        error: fetchError,
      });
      refresh();
    },
    [endpoint, refresh],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const sep = endpoint.includes("?") ? "&" : "?";
      try {
        const res = await fetch(`${endpoint}${sep}meta=1`, { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const body = (await res.json()) as { daysScanned?: number };
        if (!cancelled && typeof body.daysScanned === "number") {
          setDaysScanned(body.daysScanned);
        }
      } catch {
        // tabs still work
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [endpoint]);

  useEffect(() => {
    void ensureCategory(activeId);
  }, [activeId, ensureCategory]);

  const activeEntry = cacheRef.current.get(activeId);
  const isLoading = activeEntry?.loading ?? !activeEntry;
  const activeData = activeEntry?.loaded;
  const activeError = activeEntry?.error;

  function selectCategory(id: DashboardQuestionCategoryId) {
    if (id === activeId) return;
    setActiveId(id);
  }

  return (
    <div className="flex min-h-[calc(100vh-8rem)] flex-col space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-black sm:text-3xl">{title}</h1>
        <p className="mt-2 text-sm text-black/50">{subtitle}</p>
      </div>

      <nav
        className="flex w-full min-w-0 flex-wrap gap-2"
        aria-label="Question categories"
      >
        {DASHBOARD_QUESTION_CATEGORY_CATALOG.map((tab) => {
          const entry = cacheRef.current.get(tab.id);
          const selected = tab.id === activeId;
          const count = entry?.loaded?.questions.length;
          const tabLoading = entry?.loading;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => selectCategory(tab.id)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-medium transition ${
                selected
                  ? "border-black bg-black text-white"
                  : "border-black/10 bg-white text-black/65 hover:border-black/20 hover:text-black"
              }`}
            >
              {tab.label}
              {tabLoading ? (
                <span className="ml-1.5 inline-flex align-middle opacity-80">
                  <Spinner className="size-3" />
                </span>
              ) : count != null ? (
                <span
                  className={`ml-1.5 tabular-nums ${selected ? "text-white/70" : "text-black/40"}`}
                >
                  {count}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <div className="flex-1 space-y-4">
        {activeError ? (
          <div className="rounded-2xl border border-black/10 bg-white p-6 text-sm text-black/60">
            {activeError}
          </div>
        ) : null}

        {isLoading && !activeData ? <PanelLoading label={loadingLabel} /> : null}

        {!isLoading && activeData && activeData.questions.length === 0 && !activeError ? (
          <div className="rounded-2xl border border-black/8 bg-white p-8 text-center">
            <p className="text-sm font-medium text-black">{emptyTitle}</p>
            <p className="mt-2 text-sm text-black/50">
              {daysScanned === 0 ? emptyBody : "No questions matched this topic yet."}
            </p>
          </div>
        ) : null}

        {activeData && activeData.questions.length > 0 ? (
          <CategoryCard category={activeData} />
        ) : null}

        {isLoading && activeData ? (
          <div
            className="flex items-center justify-center gap-2 py-2 text-xs text-black/45"
            role="status"
            aria-live="polite"
          >
            <Spinner className="size-3.5" />
            Refreshing…
          </div>
        ) : null}
      </div>

      {daysScanned != null ? (
        <footer className="border-t border-black/8 pt-4 pb-1">
          <p className="text-xs text-black/45">
            {activeData
              ? `${activeData.questions.length} question${activeData.questions.length === 1 ? "" : "s"} in this topic`
              : "Select a topic to load questions"}
            {daysScanned > 0
              ? ` · ${daysScanned} day${daysScanned === 1 ? "" : "s"} of sync data`
              : ""}
          </p>
        </footer>
      ) : null}
    </div>
  );
}
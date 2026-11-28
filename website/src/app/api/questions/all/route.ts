import { z } from "zod";
import { requireUser } from "@/lib/api-auth";
import { json, ndjsonStream, optionsCors } from "@/lib/http";
import { isDashboardQuestionCategoryId } from "@/lib/question-dashboard-category-catalog";
import {
  getAllQuestionsCategoryMeta,
  getInterviewQuestionsForCategory,
  listAllInterviewQuestionsByCategory,
  listAllInterviewQuestionsPage,
  streamAllInterviewQuestionsByCategory,
  streamAllInterviewQuestionsPage,
  streamInterviewQuestionsForCategory,
} from "@/lib/interview-questions";

export const maxDuration = 60;

const querySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(50).optional(),
});

export function OPTIONS() {
  return optionsCors();
}

/** All users' interview questions, date-grouped, Luna-cleaned. */
export async function GET(request: Request) {
  const authed = await requireUser(request);
  if ("error" in authed) {
    return json({ error: authed.error }, { status: authed.status });
  }

  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    page: url.searchParams.get("page") || undefined,
    pageSize: url.searchParams.get("pageSize") || undefined,
  });

  if (!parsed.success) {
    return json({ error: "Invalid query" }, { status: 400 });
  }

  const viewCategory = url.searchParams.get("view") === "category";
  const stream = url.searchParams.get("stream") === "1";
  const categoryParam = url.searchParams.get("category")?.trim() ?? "";
  const metaOnly = url.searchParams.get("meta") === "1";

  if (viewCategory) {
    if (metaOnly) {
      return json(await getAllQuestionsCategoryMeta());
    }
    if (categoryParam) {
      if (!isDashboardQuestionCategoryId(categoryParam)) {
        return json({ error: "Invalid category" }, { status: 400 });
      }
      if (stream) {
        return ndjsonStream(async (send) => {
          await streamInterviewQuestionsForCategory(categoryParam, (event) => send(event));
        });
      }
      const category = await getInterviewQuestionsForCategory(categoryParam);
      return json(category);
    }
    if (stream) {
      return ndjsonStream(async (send) => {
        await streamAllInterviewQuestionsByCategory((event) => send(event));
      });
    }
    const result = await listAllInterviewQuestionsByCategory();
    return json(result);
  }

  if (stream) {
    return ndjsonStream(async (send) => {
      await streamAllInterviewQuestionsPage(
        {
          page: parsed.data.page,
          pageSize: parsed.data.pageSize,
        },
        (event) => send(event),
      );
    });
  }

  const result = await listAllInterviewQuestionsPage({
    page: parsed.data.page,
    pageSize: parsed.data.pageSize,
  });
  return json(result);
}

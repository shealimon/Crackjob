import { json, optionsCors } from "@/lib/http";
import { requireUser } from "@/lib/api-auth";
import { parseMeIncludes } from "@/lib/me-includes";
import { buildMePayload } from "@/lib/me-payload";

const meInflight = new Map<string, ReturnType<typeof buildMePayload>>();

function loadMePayload(
  userId: string,
  includes: Parameters<typeof buildMePayload>[1],
  source: "web" | "desktop",
) {
  const key = `${source}:${userId}:${includes === "all" ? "all" : [...includes].sort().join(",")}`;
  const pending = meInflight.get(key);
  if (pending) return pending;
  const next = buildMePayload(userId, includes, source).finally(() => {
    meInflight.delete(key);
  });
  meInflight.set(key, next);
  return next;
}

export function OPTIONS() {
  return optionsCors();
}

export async function GET(request: Request) {
  const authed = await requireUser(request);
  if ("error" in authed) {
    return json({ error: authed.error }, { status: authed.status });
  }

  const url = new URL(request.url);
  const includes = parseMeIncludes(url.searchParams.get("include"));
  const started = Date.now();
  const result = await loadMePayload(authed.userId, includes, authed.source);
  console.info(
    `[me] include=${includes === "all" ? "all" : includes.join(",")} ${Date.now() - started}ms`,
  );
  if ("error" in result) {
    return json({ error: result.error }, { status: result.status });
  }

  return json(result.body);
}

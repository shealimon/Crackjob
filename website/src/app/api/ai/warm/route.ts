import { getAccessSnapshot } from "@/lib/access";
import { warmStreamSolveContext } from "@/lib/analyze-stream-context";
import { requireUser } from "@/lib/api-auth";
import { json, optionsCors } from "@/lib/http";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { startDeepgramPool } from "@/lib/transcribe";

export function OPTIONS() {
  return optionsCors();
}

/**
 * Desktop calls this when an interview starts. It costs nothing (no model call)
 * but makes the first question fast: it resolves the session token (cached for
 * 5 min), fills the access / experience caches (remote DB, 130–300ms per query)
 * and makes sure the Deepgram sockets are open.
 */
export async function POST(request: Request) {
  const authed = await requireUser(request);
  if ("error" in authed) {
    return json({ error: authed.error }, { status: authed.status });
  }

  const limited = checkRateLimit(`ai:warm:${authed.userId}`, {
    limit: 12,
    windowMs: 60 * 1000,
  });
  if (!limited.ok) {
    return rateLimitResponse(limited.retryAfterSec);
  }

  startDeepgramPool();
  await Promise.all([
    getAccessSnapshot(authed.userId).catch(() => undefined),
    warmStreamSolveContext(authed.userId),
    // Turbopack dev can return 404 on the first POST to analyze/stream until the
    // heavy solve module is compiled — preload it here (desktop calls warm first).
    import("@/lib/ai").then(() => undefined).catch(() => undefined),
  ]);
  return json({ ok: true });
}

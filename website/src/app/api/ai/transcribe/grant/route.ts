import { requireUser } from "@/lib/api-auth";
import { json, optionsCors } from "@/lib/http";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import {
  buildDeepgramLiveUrl,
  issueDeepgramGrant,
  TranscribeError,
} from "@/lib/transcribe";

export function OPTIONS() {
  return optionsCors();
}

/**
 * Hands the desktop a short-lived Deepgram token and the live listen URL.
 * Audio then streams from the app to Deepgram, so words show up while they
 * are still being spoken instead of after a finished clip upload.
 */
export async function POST(request: Request) {
  const authed = await requireUser(request);
  if ("error" in authed) {
    return json({ error: authed.error }, { status: authed.status });
  }

  const limited = checkRateLimit(`ai:transcribe:grant:${authed.userId}`, {
    limit: 30,
    windowMs: 60 * 1000,
  });
  if (!limited.ok) {
    return rateLimitResponse(limited.retryAfterSec);
  }

  let language: string | undefined;
  try {
    const body = (await request.json()) as { language?: unknown };
    if (typeof body?.language === "string") language = body.language.slice(0, 40);
  } catch {
    language = undefined;
  }

  try {
    const grant = await issueDeepgramGrant(600);
    return json({
      accessToken: grant.accessToken,
      expiresIn: grant.expiresIn,
      url: buildDeepgramLiveUrl(language),
    });
  } catch (error) {
    if (error instanceof TranscribeError) {
      return json({ error: error.message }, { status: error.status });
    }
    return json({ error: "Could not start live transcription" }, { status: 502 });
  }
}

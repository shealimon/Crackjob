import {
  resolveCandidateExperience,
  resolveLiveInterviewExperience,
  type ResolvedLiveExperience,
} from "@/lib/live-experience";
import { resolveExtraContext } from "@/lib/resume-context";
import { shouldGroundAnswerInResume } from "@/lib/solve-routing";

const LIVE_EXP_CACHE_TTL_MS = 45_000;
/** Experience band changes rarely — serve a stale value and refresh behind the scenes. */
const LIVE_EXP_MAX_STALE_MS = 30 * 60_000;
const liveExpCache = new Map<string, { at: number; value: ResolvedLiveExperience }>();
const liveExpRefreshInFlight = new Map<string, Promise<unknown>>();

async function loadLiveExperience(
  userId: string,
  clientResumeText: string,
): Promise<ResolvedLiveExperience> {
  const value = await resolveLiveInterviewExperience(userId, clientResumeText);
  liveExpCache.set(userId, { at: Date.now(), value });
  return value;
}

async function resolveLiveExperienceWithCache(
  userId: string,
  clientResumeText: string,
): Promise<ResolvedLiveExperience> {
  const cached = liveExpCache.get(userId);
  if (cached) {
    const age = Date.now() - cached.at;
    if (age < LIVE_EXP_CACHE_TTL_MS) return cached.value;
    if (age < LIVE_EXP_MAX_STALE_MS) {
      // Remote DB read (~130–300ms) must not sit in front of the first token.
      if (!liveExpRefreshInFlight.has(userId)) {
        const pending = loadLiveExperience(userId, clientResumeText)
          .catch(() => undefined)
          .finally(() => liveExpRefreshInFlight.delete(userId));
        liveExpRefreshInFlight.set(userId, pending);
      }
      return cached.value;
    }
  }
  return loadLiveExperience(userId, clientResumeText);
}

/** Prime the per-user caches (interview start) so the first answer skips the DB. */
export async function warmStreamSolveContext(userId: string): Promise<void> {
  await resolveLiveExperienceWithCache(userId, "").catch(() => undefined);
}

export type StreamSolvePreflight = {
  liveExperience: ResolvedLiveExperience;
  extraContext?: string;
};

/** Fast path before OpenAI: no blanket resume DB on every voice turn. */
export async function resolveStreamSolvePreflight(input: {
  userId: string;
  questionText: string;
  isScreenshotOnly: boolean;
  clientExtraContext?: string | null;
}): Promise<StreamSolvePreflight> {
  const questionText = input.questionText.trim();
  const client = input.clientExtraContext?.trim() || "";
  const needResumeInPrompt =
    !input.isScreenshotOnly && Boolean(questionText) && shouldGroundAnswerInResume(questionText);

  const clientExperience = resolveCandidateExperience({
    profileYears: undefined,
    resumeText: client,
  });

  // Independent lookups — each can be a remote DB round-trip, so run them together.
  const [liveExperience, extraContext] = await Promise.all([
    clientExperience.source === "unknown"
      ? resolveLiveExperienceWithCache(input.userId, client)
      : Promise.resolve(clientExperience),
    needResumeInPrompt
      ? client.length >= 400
        ? Promise.resolve<string | undefined>(client)
        : resolveExtraContext(input.userId, client)
      : Promise.resolve<string | undefined>(undefined),
  ]);

  return { liveExperience, extraContext };
}

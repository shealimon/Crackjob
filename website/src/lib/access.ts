import { istWallClockDate } from "@/lib/ist-now";
import { prisma } from "@/lib/prisma";
import {
  freeAnswerTier,
  type FreeAnswerTier,
} from "@/lib/explore-answer";
import {
  FREE_EXPLORE_SOLVES,
  FREE_LIMIT_UPGRADE_MSG,
  isPaidPlan,
  normalizePlan,
  type SubscriptionPlan,
} from "@/lib/plans";

export type AccessSnapshot = {
  userId: string;
  plan: SubscriptionPlan | string;
  status: string;
  endsAt: Date | null;
  fullAccess: boolean;
  /** Remaining lifetime free explore solves (full + partial). Null when paid. */
  exploreRemaining: number | null;
  /**
   * Explore solves already used (lifetime, accessLevel=explore).
   * Field name kept for API compatibility with the desktop app.
   */
  solvesToday: number;
  /** Tier for the next solve. Null when paid / full access. */
  answerTier: FreeAnswerTier | null;
};

/**
 * Avoid a DB round-trip on every Ctrl+Enter. The DB is remote (each query is
 * 130–300ms), so an expired entry is still served immediately and refreshed in
 * the background (stale-while-revalidate) instead of blocking OpenAI.
 */
const ACCESS_CACHE_TTL_MS = 20_000;
/** Beyond this the entry is too old to trust — block on a fresh read. */
const ACCESS_CACHE_MAX_STALE_MS = 10 * 60_000;
const accessCache = new Map<string, { at: number; access: AccessSnapshot }>();
const accessRefreshInFlight = new Map<string, Promise<unknown>>();

export function invalidateAccessCache(userId?: string) {
  if (!userId) {
    accessCache.clear();
    return;
  }
  accessCache.delete(userId);
}

/**
 * Call after a solve has been recorded. Paid usage never changes access, and
 * for free users we already know the new count — update the cached snapshot in
 * place instead of dropping it (dropping forced a DB read before the next
 * answer's first token).
 */
export function noteSolveRecorded(userId: string, accessLevel: "full" | "explore") {
  const cached = accessCache.get(userId);
  if (!cached) return;
  if (accessLevel !== "explore" || cached.access.fullAccess) return;
  const used = cached.access.solvesToday + 1;
  accessCache.set(userId, {
    at: cached.at,
    access: {
      ...cached.access,
      solvesToday: used,
      exploreRemaining: Math.max(0, FREE_EXPLORE_SOLVES - used),
      answerTier: freeAnswerTier(used),
    },
  });
}

function normalizeStatus(status: string | null | undefined): string {
  return (status ?? "active").trim().toLowerCase();
}

function refreshAccessInBackground(userId: string) {
  if (accessRefreshInFlight.has(userId)) return;
  const pending = loadAccessSnapshot(userId)
    .catch(() => undefined)
    .finally(() => accessRefreshInFlight.delete(userId));
  accessRefreshInFlight.set(userId, pending);
}

export async function getAccessSnapshot(
  userId: string,
  options?: { fresh?: boolean },
): Promise<AccessSnapshot> {
  if (!options?.fresh) {
    const cached = accessCache.get(userId);
    if (cached) {
      const now = istWallClockDate().getTime();
      const age = now - cached.at;
      // A paid plan that has ended since the snapshot must be re-read, not served.
      const paidPlanEnded =
        cached.access.fullAccess &&
        cached.access.endsAt !== null &&
        cached.access.endsAt.getTime() <= now;
      if (!paidPlanEnded) {
        if (age < ACCESS_CACHE_TTL_MS) return cached.access;
        if (age < ACCESS_CACHE_MAX_STALE_MS) {
          refreshAccessInBackground(userId);
          return cached.access;
        }
      }
    }
  } else {
    accessCache.delete(userId);
  }

  return loadAccessSnapshot(userId);
}

async function loadAccessSnapshot(userId: string): Promise<AccessSnapshot> {
  // Subscription first — paid users skip the explore count query.
  const sub = await prisma.subscription.findUnique({ where: { userId } });

  const rawPlan = sub?.plan ?? "free";
  const plan = normalizePlan(rawPlan);
  let status = normalizeStatus(sub?.status);
  const endsAt = sub?.endsAt ?? null;
  const nowMs = istWallClockDate().getTime();
  const notEnded = endsAt === null || endsAt.getTime() > nowMs;

  // Persist canonical plan id when DB has an alias (e.g. "monthly" → "month_1").
  if (sub && rawPlan !== plan) {
    void prisma.subscription
      .update({ where: { userId }, data: { plan } })
      .catch(() => undefined);
  }

  // Paid plan past endsAt → mark expired (best-effort) so dashboard + desktop stay in sync.
  if (isPaidPlan(plan) && status === "active" && endsAt && endsAt.getTime() <= nowMs) {
    status = "expired";
    void prisma.subscription
      .updateMany({
        where: { userId, status: "active" },
        data: { status: "expired" },
      })
      .catch(() => undefined);
  }

  const paidActive = isPaidPlan(plan) && status === "active" && notEnded;

  let access: AccessSnapshot;
  if (paidActive) {
    access = {
      userId,
      plan,
      status,
      endsAt,
      fullAccess: true,
      exploreRemaining: null,
      solvesToday: 0,
      answerTier: null,
    };
  } else {
    // Lifetime free quota — only count explore-tier solves (paid usage must not burn free allotment).
    const exploreUsed = await prisma.aiUsage.count({
      where: {
        userId,
        error: null,
        accessLevel: "explore",
      },
    });

    // Expired / canceled paid → free explore limits, but keep plan id for UI ("subscription ended").
    access = {
      userId,
      plan: isPaidPlan(plan) ? plan : "free",
      status: isPaidPlan(plan) ? status : "active",
      endsAt: isPaidPlan(plan) ? endsAt : null,
      fullAccess: false,
      exploreRemaining: Math.max(0, FREE_EXPLORE_SOLVES - exploreUsed),
      solvesToday: exploreUsed,
      answerTier: freeAnswerTier(exploreUsed),
    };
  }

  accessCache.set(userId, { at: Date.now(), access });
  return access;
}

export async function assertCanSolve(userId: string) {
  const access = await getAccessSnapshot(userId);
  if (access.fullAccess) return access;
  if (access.answerTier === "blocked" || (access.exploreRemaining ?? 0) <= 0) {
    const err = new Error(FREE_LIMIT_UPGRADE_MSG);
    (err as Error & { code?: string }).code = "EXPLORE_LIMIT";
    throw err;
  }
  return access;
}

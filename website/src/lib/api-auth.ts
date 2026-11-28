import { auth } from "@/auth";
import { sha256 } from "@/lib/hash";
import { prisma } from "@/lib/prisma";
import { istWallClockDate } from "@/lib/ist-now";
import { ensureUserBundle } from "@/lib/user-bundle";

export type AuthedUser = {
  userId: string;
  source: "web" | "desktop";
  sessionId?: string;
};

const DEV_EMAIL = "dev@localhost";

export function isAuthSkipped() {
  if (process.env.SKIP_AUTH !== "true") return false;
  if (process.env.VERCEL === "1") return false;
  if (process.env.NODE_ENV === "production") return false;
  return true;
}

async function ensureDevUserId() {
  let user = await prisma.user.findUnique({
    where: { email: DEV_EMAIL },
    select: { id: true },
  });
  if (!user) {
    user = await prisma.user.create({
      data: {
        email: DEV_EMAIL,
        profile: { create: { firstName: "Local", lastName: "Dev" } },
        subscription: {
          create: {
            plan: "year",
            status: "active",
            startsAt: istWallClockDate(),
            endsAt: new Date(
              istWallClockDate().getTime() + 365 * 24 * 60 * 60 * 1000,
            ),
          },
        },
      },
      select: { id: true },
    });
  } else {
    await ensureUserBundle(user.id);
  }
  return user.id;
}

/**
 * Desktop Bearer sessions are looked up on every STT peek (several per
 * question) — cache the token→user mapping briefly so transcription and
 * analyze TTFT are not gated on a DB round-trip each time. A revoked
 * session stops working within the TTL.
 */
const DESKTOP_SESSION_CACHE_TTL_MS = 300_000;
const desktopSessionCache = new Map<
  string,
  { userId: string; sessionId: string; at: number }
>();

export async function requireUser(
  request: Request,
): Promise<AuthedUser | { error: string; status: number }> {
  if (isAuthSkipped()) {
    return { userId: await ensureDevUserId(), source: "desktop" };
  }

  const header = request.headers.get("authorization");
  if (header?.startsWith("Bearer ")) {
    const token = header.slice("Bearer ".length).trim();
    if (!token) {
      return { error: "Missing desktop session token", status: 401 };
    }
    const tokenHash = sha256(token);
    const cached = desktopSessionCache.get(tokenHash);
    if (cached && Date.now() - cached.at < DESKTOP_SESSION_CACHE_TTL_MS) {
      return { userId: cached.userId, source: "desktop", sessionId: cached.sessionId };
    }
    const tDb = Date.now();
    const session = await prisma.desktopSession.findUnique({
      where: { tokenHash },
    });
    console.info(`[auth] desktop session cache miss → DB lookup ${Date.now() - tDb}ms`);
    if (!session || session.revokedAt) {
      desktopSessionCache.delete(tokenHash);
      return { error: "Desktop session is invalid or revoked", status: 401 };
    }
    desktopSessionCache.set(tokenHash, {
      userId: session.userId,
      sessionId: session.id,
      at: Date.now(),
    });
    return { userId: session.userId, source: "desktop", sessionId: session.id };
  }

  const session = await auth();
  if (!session?.user?.id) {
    return { error: "Not signed in", status: 401 };
  }
  return { userId: session.user.id, source: "web" };
}

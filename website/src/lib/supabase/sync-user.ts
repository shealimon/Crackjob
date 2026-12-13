import type { User as SupabaseUser } from "@supabase/supabase-js";
import { istWallClockDate } from "@/lib/ist-now";
import { prisma } from "@/lib/prisma";
import { displayNameFromProfile, ensureUserBundle } from "@/lib/user-bundle";

export type SyncedAuthUser = {
  id: string;
  email: string;
  name: string | null;
};

const loginUserSelect = {
  id: true,
  email: true,
  emailVerified: true,
  profile: { select: { firstName: true, lastName: true } },
  subscription: { select: { userId: true } },
} as const;

export type LoginUserRow = {
  id: string;
  email: string | null;
  emailVerified: Date | null;
  profile: { firstName: string | null; lastName: string | null } | null;
  subscription: { userId: string } | null;
};

/** Lookup used in parallel with Supabase password check — do not add writes here. */
export function findLoginUserByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email },
    select: loginUserSelect,
  });
}

function queueLoginBookkeeping(
  row: LoginUserRow,
  email: string,
  emailVerified: Date | null,
  name: string | null,
) {
  const jobs: Promise<unknown>[] = [];
  const emailChanged = (row.email ?? "").toLowerCase() !== email;
  const shouldStampVerified = !row.emailVerified && Boolean(emailVerified);

  if (emailChanged || shouldStampVerified) {
    jobs.push(
      prisma.user.update({
        where: { id: row.id },
        data: {
          ...(emailChanged ? { email } : {}),
          ...(shouldStampVerified ? { emailVerified } : {}),
        },
      }),
    );
  }

  if (name && !row.profile?.firstName?.trim()) {
    jobs.push(
      prisma.profile.upsert({
        where: { userId: row.id },
        create: { userId: row.id, firstName: name },
        update: { firstName: name },
      }),
    );
  }

  if (jobs.length === 0) return;
  void Promise.all(jobs).catch((err) => {
    console.error("[auth] background user sync failed", err);
  });
}

async function finishExistingLogin(
  row: LoginUserRow,
  email: string,
  emailVerified: Date | null,
  name: string | null,
): Promise<SyncedAuthUser> {
  if (!row.profile || !row.subscription) {
    await ensureUserBundle(row.id);
  }
  queueLoginBookkeeping(row, email, emailVerified, name);
  return {
    id: row.id,
    email,
    name: displayNameFromProfile(row.profile) || name,
  };
}

export async function syncPrismaUserFromSupabase(
  authUser: SupabaseUser,
  options?: { name?: string | null; existing?: LoginUserRow | null },
): Promise<SyncedAuthUser> {
  const email = authUser.email?.toLowerCase();
  if (!email) {
    throw new Error("Supabase user has no email");
  }

  const name =
    options?.name?.trim() ||
    (typeof authUser.user_metadata?.name === "string"
      ? authUser.user_metadata.name
      : null) ||
    null;

  const emailVerified = authUser.email_confirmed_at
    ? istWallClockDate(new Date(authUser.email_confirmed_at))
    : null;

  const lookedUpByEmail = Boolean(options && "existing" in options);
  let existing = lookedUpByEmail ? (options?.existing ?? null) : null;

  if (!lookedUpByEmail) {
    existing = await prisma.user.findUnique({
      where: { id: authUser.id },
      select: loginUserSelect,
    });
  }

  if (existing) {
    return finishExistingLogin(existing, email, emailVerified, name);
  }

  if (lookedUpByEmail) {
    const byId = await prisma.user.findUnique({
      where: { id: authUser.id },
      select: loginUserSelect,
    });
    if (byId) return finishExistingLogin(byId, email, emailVerified, name);
  } else {
    const byEmail = await prisma.user.findUnique({
      where: { email },
      select: loginUserSelect,
    });
    if (byEmail) return finishExistingLogin(byEmail, email, emailVerified, name);
  }

  await prisma.user.create({
    data: {
      id: authUser.id,
      email,
      emailVerified,
      profile: { create: { firstName: name } },
      subscription: {
        create: {
          plan: "free",
          status: "active",
          startsAt: istWallClockDate(),
          endsAt: null,
        },
      },
    },
  });

  return { id: authUser.id, email, name };
}

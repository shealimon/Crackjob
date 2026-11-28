import { z } from "zod";
import { loginSchema } from "@/lib/auth-credentials";
import { createDesktopSession, userPublicPayload } from "@/lib/desktop-session";
import { json, optionsCors } from "@/lib/http";
import {
  checkRateLimit,
  clientIp,
  rateLimitResponse,
  resolveDesktopSessionIp,
} from "@/lib/rate-limit";
import { createSupabaseAnonClient } from "@/lib/supabase/anon";
import { syncPrismaUserFromSupabase } from "@/lib/supabase/sync-user";

const schema = loginSchema.extend({
  deviceId: z.string().min(4).max(120).optional(),
  platform: z.string().max(40).optional(),
  ipAddress: z.string().max(80).optional(),
});

export function OPTIONS() {
  return optionsCors();
}

export async function POST(request: Request) {
  const ip = clientIp(request);
  const limited = checkRateLimit(`auth:desktop-login:${ip}`, {
    limit: 30,
    windowMs: 15 * 60 * 1000,
  });
  if (!limited.ok) {
    return rateLimitResponse(limited.retryAfterSec);
  }

  const body = schema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return json({ error: "Enter a valid email and password" }, { status: 400 });
  }

  const supabase = createSupabaseAnonClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: body.data.email,
    password: body.data.password,
  });

  if (error || !data.user) {
    const msg = error?.message?.toLowerCase() ?? "";
    if (msg.includes("email not confirmed") || msg.includes("not confirmed")) {
      return json(
        {
          error: "Verify your email before signing in. Check your inbox for the Supabase link.",
          code: "email_not_verified",
        },
        { status: 403 },
      );
    }
    return json({ error: "Invalid email or password" }, { status: 401 });
  }

  if (!data.user.email_confirmed_at) {
    return json(
      {
        error: "Verify your email before signing in. Check your inbox for the Supabase link.",
        code: "email_not_verified",
      },
      { status: 403 },
    );
  }

  const user = await syncPrismaUserFromSupabase(data.user);

  const sessionIp = resolveDesktopSessionIp(body.data.ipAddress, request);

  const [{ token }, profile] = await Promise.all([
    createDesktopSession({
      userId: user.id,
      deviceId: body.data.deviceId,
      platform: body.data.platform || "Windows",
      ipAddress: sessionIp,
    }),
    userPublicPayload(user.id),
  ]);

  return json({ token, user: profile });
}

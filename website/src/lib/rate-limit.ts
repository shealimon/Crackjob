type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

/** Best-effort in-process limiter (per server instance). */
export function checkRateLimit(
  key: string,
  options: { limit: number; windowMs: number },
): { ok: true } | { ok: false; retryAfterSec: number } {
  const now = Date.now();
  const existing = buckets.get(key);
  if (!existing || now >= existing.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + options.windowMs });
    return { ok: true };
  }
  if (existing.count >= options.limit) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return { ok: false, retryAfterSec };
  }
  existing.count += 1;
  return { ok: true };
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

/** Loopback / placeholders — not useful for desktop session IP tracking. */
export function isLoopbackIp(ip: string | undefined | null): boolean {
  if (!ip?.trim()) return true;
  const t = ip.trim().toLowerCase();
  if (t === "unknown") return true;
  if (t === "::1" || t === "0:0:0:0:0:0:0:1") return true;
  if (t === "127.0.0.1" || t.startsWith("127.")) return true;
  if (t === "0.0.0.0") return true;
  return false;
}

/** Prefer desktop-reported IP; else request IP (e.g. Vercel x-forwarded-for). */
export function resolveDesktopSessionIp(
  reportedIp: string | undefined,
  request: Request,
): string | undefined {
  const fromHeader = request.headers.get("x-desktop-ip")?.trim();
  if (fromHeader && !isLoopbackIp(fromHeader)) return fromHeader;

  const fromClient = reportedIp?.trim();
  if (fromClient && !isLoopbackIp(fromClient)) return fromClient;

  const fromRequest = clientIp(request);
  if (!isLoopbackIp(fromRequest)) return fromRequest;
  return undefined;
}

export function rateLimitResponse(retryAfterSec: number) {
  return new Response(JSON.stringify({ error: "Too many requests. Try again shortly." }), {
    status: 429,
    headers: {
      "Content-Type": "application/json",
      "Retry-After": String(retryAfterSec),
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Desktop-Ip",
    },
  });
}

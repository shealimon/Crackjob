/**
 * IST wall clock for PostgreSQL `timestamp` (no TZ) columns — what you see in Supabase is India time.
 * Encoded as UTC fields on a JS Date so Prisma/pg send the correct naive clock.
 */
export function istWallClockDate(instant: Date = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(instant);
  const pick = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? "0");
  return new Date(
    Date.UTC(
      pick("year"),
      pick("month") - 1,
      pick("day"),
      pick("hour"),
      pick("minute"),
      pick("second"),
    ),
  );
}

/** Async alias — same instant as {@link istWallClockDate} (no extra DB round-trip). */
export async function fetchIstNow(): Promise<Date> {
  return istWallClockDate();
}
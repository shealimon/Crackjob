-- Desktop session: store client IP at login (safe to re-run).
ALTER TABLE "DesktopSession" ADD COLUMN IF NOT EXISTS "ipAddress" TEXT;
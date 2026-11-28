-- IST wall clock (naive) defaults for all audit/time columns — India-first product.
-- Safe to re-run: only changes column defaults.

ALTER TABLE "User"
  ALTER COLUMN "createdAt" SET DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata');

ALTER TABLE "Profile"
  ALTER COLUMN "createdAt" SET DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata');

ALTER TABLE "Subscription"
  ALTER COLUMN "startsAt" SET DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata'),
  ALTER COLUMN "createdAt" SET DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata');

ALTER TABLE "Payment"
  ALTER COLUMN "createdAt" SET DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata');

ALTER TABLE "AiUsage"
  ALTER COLUMN "createdAt" SET DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata');

ALTER TABLE "InterviewQuestion"
  ALTER COLUMN "createdAt" SET DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata'),
  ALTER COLUMN "updatedAt" SET DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata');

ALTER TABLE "QuestionAllCache"
  ALTER COLUMN "updatedAt" SET DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata');

ALTER TABLE "DesktopSession"
  ALTER COLUMN "lastSeenAt" SET DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata'),
  ALTER COLUMN "createdAt" SET DEFAULT (NOW() AT TIME ZONE 'Asia/Kolkata');
export const PRODUCT_NAME = "Crackjob";
export const PRODUCT_SHORT = "Crackjob";
/** Windows overlay you install — distinct from the website. */
export const DESKTOP_APPLICATION_LABEL = `${PRODUCT_NAME} Desktop Application`;
export const DESKTOP_LINK_TTL_MS = 10 * 60 * 1000;

/** Windows MSI served from `website/public/downloads/`. */
export const WINDOWS_APP_DOWNLOAD_FILENAME = "CrackJobSetup-x64-1.0.1.msi";
export const WINDOWS_APP_DOWNLOAD_URL = `/downloads/${WINDOWS_APP_DOWNLOAD_FILENAME}`;

/** Sent on analyze API for wire compat; server auto-detects round from the question. */
export const INTERVIEW_MODE_AUTO = "auto" as const;

/** Legacy client values still accepted by the API. */
export const LEGACY_INTERVIEW_MODE_IDS = [
  "dsa",
  "lld",
  "system_design",
  "fundamentals",
  "oa",
  "service",
  "project",
] as const;

export type InterviewModeId =
  | typeof INTERVIEW_MODE_AUTO
  | (typeof LEGACY_INTERVIEW_MODE_IDS)[number];

export const MODE_IDS = [INTERVIEW_MODE_AUTO, ...LEGACY_INTERVIEW_MODE_IDS] as [
  InterviewModeId,
  ...InterviewModeId[],
];

export const PLAN_PACKS = [
  {
    id: "month_1",
    name: "1 month",
    priceLabel: "₹4,999",
    note: "Full answers for 30 days",
  },
  {
    id: "month_3",
    name: "3 months",
    priceLabel: "₹12,499",
    note: "Full answers for 90 days",
  },
  {
    id: "year",
    name: "Yearly",
    priceLabel: "₹44,999",
    note: "Full answers for 12 months",
    featured: true,
  },
] as const;

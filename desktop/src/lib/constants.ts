/** Wire field for analyze API — round is auto-detected from the question on the server. */
export const DEFAULT_INTERVIEW_MODE = "auto" as const;

export type InterviewModeId =
  | typeof DEFAULT_INTERVIEW_MODE
  | "dsa"
  | "lld"
  | "system_design"
  | "fundamentals"
  | "oa"
  | "service"
  | "project";

export const LOW_CREDITS_WARNING = 2000;

/** Must match website `RESUME_TEXT_MAX` in request-limits.ts. Explicit storage ceiling. */
export const RESUME_TEXT_MAX = 100_000;

/** Dev → localhost; release build → live site (override with VITE_API_URL).
 * Use apex crackjob.co — www 308-redirects and WebView POST login fails ("Failed to fetch"). */
export const DEFAULT_API_URL = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? "http://localhost:43123" : "https://crackjob.co")
).replace(/\/$/, "");

export const OUTPUT_LANGUAGES = [
  "Arabic (العربية)",
  "Bengali (বাংলা)",
  "Cantonese (粵語)",
  "German (Deutsch)",
  "English",
  "Farsi (فارسی)",
  "French (Français)",
  "Hindi (हिन्दी)",
  "Italian (Italiano)",
  "Japanese (日本語)",
  "Korean (한국어)",
  "Mandarin (普通话)",
  "Dutch (Nederlands)",
  "Polish (Polski)",
  "Portuguese (Português)",
  "Russian (Русский)",
  "Spanish (Español)",
  "Tamil (தமிழ்)",
  "Thai (ไทย)",
  "Turkish (Türkçe)",
  "Urdu (اردو)",
  "Vietnamese (Tiếng Việt)",
] as const;

/** Legacy labels → current Output Language options (prefs migration). */
export const OUTPUT_LANGUAGE_ALIASES: Record<string, (typeof OUTPUT_LANGUAGES)[number]> = {
  Arabic: "Arabic (العربية)",
  Bengali: "Bengali (বাংলা)",
  Cantonese: "Cantonese (粵語)",
  German: "German (Deutsch)",
  Farsi: "Farsi (فارسی)",
  Persian: "Farsi (فارسی)",
  French: "French (Français)",
  Hindi: "Hindi (हिन्दी)",
  Italian: "Italian (Italiano)",
  Japanese: "Japanese (日本語)",
  Korean: "Korean (한국어)",
  Mandarin: "Mandarin (普通话)",
  "Chinese (Mandarin)": "Mandarin (普通话)",
  Chinese: "Mandarin (普通话)",
  Dutch: "Dutch (Nederlands)",
  Polish: "Polish (Polski)",
  Portuguese: "Portuguese (Português)",
  Russian: "Russian (Русский)",
  Spanish: "Spanish (Español)",
  Tamil: "Tamil (தமிழ்)",
  Thai: "Thai (ไทย)",
  Turkish: "Turkish (Türkçe)",
  Urdu: "Urdu (اردو)",
  Vietnamese: "Vietnamese (Tiếng Việt)",
};

export const POPULAR_OUTPUT_LANGUAGES = [
  "English",
  "Hindi (हिन्दी)",
  "Spanish (Español)",
  "French (Français)",
  "German (Deutsch)",
  "Portuguese (Português)",
  "Mandarin (普通话)",
  "Japanese (日本語)",
  "Korean (한국어)",
  "Arabic (العربية)",
] as const;

/** Settings → Code Language (Python by default). */
export const DEFAULT_CODE_LANGUAGE = "Python";

/** Flat order matching settings Code Language reference UI. */
export const CODE_LANGUAGES = [
  "JavaScript",
  "Python",
  "TypeScript",
  "Java",
  "C#",
  "C++",
  "C",
  "Rust",
  "PHP",
  "Golang (Go)",
  "Kotlin",
  "Swift",
  "Ruby",
  "Dart",
  "R",
] as const;

/** Legacy labels → current Code Language options (prefs migration). */
export const CODE_LANGUAGE_ALIASES: Record<string, (typeof CODE_LANGUAGES)[number]> = {
  Go: "Golang (Go)",
  go: "Golang (Go)",
  Golang: "Golang (Go)",
  SQL: "Python",
  sql: "Python",
  r: "R",
};

/** Databases / SQL dialects for Settings → Database Language (PostgreSQL by default). */
export const DEFAULT_DATABASE_LANGUAGE = "PostgreSQL";
export const DATABASE_LANGUAGES = [
  "PostgreSQL",
  "SQLite",
  "MySQL",
  "Redis",
  "Microsoft SQL Server",
  "MariaDB",
  "MongoDB",
  "Elasticsearch",
  "Oracle",
] as const;

/** Legacy labels → current Database Language options (prefs migration). */
export const DATABASE_LANGUAGE_ALIASES: Record<string, (typeof DATABASE_LANGUAGES)[number]> = {
  Postgre: "PostgreSQL",
  Postgres: "PostgreSQL",
  "Postgre SQL": "PostgreSQL",
  PGSQL: "PostgreSQL",
  MSSQL: "Microsoft SQL Server",
  "SQL Server": "Microsoft SQL Server",
  "Oracle Database": "Oracle",
};

export type CompanyType = "product" | "service";

export const COMPANY_TYPE_OPTIONS: ReadonlyArray<{
  value: CompanyType;
  label: string;
}> = [
  { value: "service", label: "Service Based" },
  { value: "product", label: "Product Based" },
];

export const MEETING_AUDIO_LANGUAGES = [
  "Chinese (Cantonese) (繁體中文)",
  "Chinese (Mandarin) (简体中文)",
  "English (recommended)",
  "French (Français)",
  "German (Deutsch)",
  "Hindi (हिन्दी)",
  "Italian (Italiano)",
  "Japanese (日本語)",
  "Portuguese (Português)",
  "Russian (Русский)",
  "Spanish (Español)",
  "Auto-detect language",
] as const;

/** Legacy labels → current Meeting Audio Language options (prefs migration). */
export const MEETING_AUDIO_LANGUAGE_ALIASES: Record<string, (typeof MEETING_AUDIO_LANGUAGES)[number]> = {
  English: "English (recommended)",
  "English US": "English (recommended)",
  "English UK": "English (recommended)",
  "Mandarin (普通话)": "Chinese (Mandarin) (简体中文)",
  "Chinese (Mandarin)": "Chinese (Mandarin) (简体中文)",
  Chinese: "Chinese (Mandarin) (简体中文)",
  "Cantonese (粵語)": "Chinese (Cantonese) (繁體中文)",
  Cantonese: "Chinese (Cantonese) (繁體中文)",
  French: "French (Français)",
  German: "German (Deutsch)",
  Hindi: "Hindi (हिन्दी)",
  Italian: "Italian (Italiano)",
  Japanese: "Japanese (日本語)",
  Portuguese: "Portuguese (Português)",
  Russian: "Russian (Русский)",
  Spanish: "Spanish (Español)",
  Auto: "Auto-detect language",
  "Auto-detect": "Auto-detect language",
};

export const SELECT_SEPARATOR = "__separator__" as const;
export type SelectMenuItem = string | typeof SELECT_SEPARATOR;

/** Flat list matching reference order (no popular/separator grouping). */
export const OUTPUT_LANGUAGE_OPTIONS: SelectMenuItem[] = [...OUTPUT_LANGUAGES];
export const CODE_LANGUAGE_OPTIONS: SelectMenuItem[] = [...CODE_LANGUAGES];
export const DATABASE_LANGUAGE_OPTIONS: SelectMenuItem[] = [...DATABASE_LANGUAGES];
export const MEETING_AUDIO_LANGUAGE_OPTIONS: SelectMenuItem[] = [...MEETING_AUDIO_LANGUAGES];

export const DEMO_USER = {
  id: "local",
  name: "Candidate",
  email: null,
  creditBalance: 50_000,
} as const;

/** Must match website `FREE_*` — free explore is a one-time lifetime quota. */
export const FREE_FULL_SOLVES = 10;
export const FREE_PARTIAL_SOLVES = 5;
export const FREE_EXPLORE_SOLVES = FREE_FULL_SOLVES + FREE_PARTIAL_SOLVES;
/** @deprecated Use FREE_EXPLORE_SOLVES — quota is lifetime, not daily. */
export const FREE_DAILY_SOLVES = FREE_EXPLORE_SOLVES;

export const FREE_PARTIAL_UPGRADE_MSG =
  "Preview only — upgrade for the full answer and unlimited solves.";

export const FREE_LIMIT_UPGRADE_MSG =
  "Free explore limit reached.\nUpgrade for Unlimited Access.";

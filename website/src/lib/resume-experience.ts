const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

export type CareerSummary = {
  explicitTotalYears: number | null;
  explicitPlus: boolean;
  computedTotalYears: number | null;
  employmentEntries: string[];
  educationEntries: string[];
  academicInstitutionNames: string[];
  yearsLabel: string | null;
  shouldMentionYears: boolean;
};

/** Shared HR/resume user-message hint (not per-question branches). */
export const RESUME_HR_GROUNDING_HINT =
  "Use WORK HISTORY anchors for paid jobs and company internships only. Use EDUCATION anchors for degrees, diplomas, and schools. Organizations that are universities, colleges, or academic institutes are never employers — do not narrate them as jobs even if the CV lists a job title beside the school name.";

type MonthPoint = { year: number; month: number };
type ResumeSection = "unknown" | "education" | "experience" | "skip";

const DATE_RANGE_IN_LINE =
  /(\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s*)?(\d{4}|\d{2})\s*(?:[-–—]|to)\s*(present|current|now|(?:\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s*)?(?:\d{4}|\d{2}))/gi;

const DEGREE_MARKERS =
  /\b(b\.?\s*tech|m\.?\s*tech|b\.?\s*sc|m\.?\s*sc|b\.?\s*e\.?\b|m\.?\s*e\.?\b|bachelor|master'?s?|mba|ph\.?\s*d|doctorate|bca|mca|associate degree|diploma|certificate program|undergraduate|postgraduate|high school|secondary school|gniit|\bniit\b|bootcamp)\b/i;

const JOB_TITLE_MARKERS =
  /\b(software|engineer|developer|architect|consultant|analyst|manager|lead|senior|staff|principal|intern\b|internship|trainee|associate|director|sde\b|swe\b|devops|sre\b|programmer|full[- ]?stack|backend|frontend|mobile|data scientist|qa\b|tester)\b/i;

const COMMERCIAL_EMPLOYER =
  /\b(inc\.?|llc|l\.?l\.?c\.?|corp\.?|corporation|limited|ltd\.?|gmbh|plc|pty|s\.?a\.?|b\.?v\.?|co\.?|company|technologies|technology|software|systems|solutions|services|consulting|consultancy|global|holdings|group|enterprises|labs|studio|softnet|infotech|cyber)\b/i;

/** Academic org cues (global + common Indian naming). */
const ACADEMIC_ORG =
  /\b(univer(?:sity|sit[yi])|college|campus|vidyapith|vidyapeeth|vidhyapeeth|mahavidyalaya|polytechnic|faculty of|school of|\bschool\b|academy|conservatory|IIT[\s-]|NIT[\s-]|BITS[\s-]|MIT[\s-]|GNIIT|NIIT)\b/i;

const ACADEMIC_INSTITUTE =
  /\b(institute of technology|institute of management|national institute|technical institute|research university|community college|state university|open university)\b/i;

function lineSectionKind(line: string): ResumeSection | null {
  const t = line.trim();
  if (
    /^(education|academic|academics|qualifications?|degrees?|educational background|schooling)\s*[:\-]?$/i.test(
      t,
    )
  ) {
    return "education";
  }
  if (
    /^(experience|employment|work history|professional experience|work experience|career history|relevant experience|internships?|career)\s*[:\-]?$/i.test(
      t,
    )
  ) {
    return "experience";
  }
  if (/^(skills|technical skills|projects|certifications?|licenses|summary|objective|contact|references)\s*[:\-]?$/i.test(t)) {
    return "skip";
  }
  return null;
}

function stripDatesForParsing(line: string) {
  return line.replace(DATE_RANGE_IN_LINE, " ").replace(/\s+/g, " ").trim();
}

function splitLineParts(line: string): string[] {
  const stripped = stripDatesForParsing(line);
  if (!stripped) return [];
  return stripped
    .split(/\s*[|•·]\s*|\s+[–—]\s+|\s*,\s*/)
    .map((p) => p.trim())
    .filter((p) => p.length > 1);
}

/** True if this text looks like an academic institution (any CV locale). */
export function isAcademicOrganization(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (ACADEMIC_ORG.test(t)) return true;
  if (ACADEMIC_INSTITUTE.test(t)) return true;
  if (/\binstitute\b/i.test(t) && !COMMERCIAL_EMPLOYER.test(t)) {
    return /\b(institute of|polytechnic|national)\b/i.test(t);
  }
  if (/\buniver/i.test(t)) return true;
  return false;
}

export function isCommercialEmployer(text: string): boolean {
  const t = text.trim();
  if (!t || isAcademicOrganization(t)) return false;
  return COMMERCIAL_EMPLOYER.test(t);
}

export function lineReferencesAcademicInstitution(line: string): boolean {
  const parts = splitLineParts(line);
  if (parts.some((p) => isAcademicOrganization(p))) return true;
  return isAcademicOrganization(stripDatesForParsing(line));
}

function lineIsDegree(line: string): boolean {
  const t = line.trim();
  if (DEGREE_MARKERS.test(t)) return true;
  if (/\b(arts|science|commerce|engineering|economics)\b/i.test(t) && DEGREE_MARKERS.test(t)) return true;
  if (/\b(in|of)\s+[A-Za-z ]{3,40}$/i.test(t) && DEGREE_MARKERS.test(t)) return true;
  return false;
}

function classifyResumeLine(line: string, section: ResumeSection): "work" | "education" | "skip" {
  const t = line.trim();
  if (!t || t.length < 4) return "skip";
  if (/^(phone|email|e-mail|address|linkedin|github|http|www\.)/i.test(t)) return "skip";
  if (lineSectionKind(t)) return "skip";

  if (section === "skip") return "skip";

  const academicOrg = lineReferencesAcademicInstitution(t);
  const degree = lineIsDegree(t);
  const commercial = isCommercialEmployer(t) || splitLineParts(t).some((p) => isCommercialEmployer(p));
  const jobTitle = JOB_TITLE_MARKERS.test(t);

  if (section === "education") {
    if (commercial && jobTitle && !academicOrg) return "work";
    return "education";
  }

  if (academicOrg) return "education";
  if (degree && !commercial) return "education";

  if (section === "experience") {
    if (commercial || (jobTitle && !academicOrg)) return "work";
    if (jobTitle && /\d{4}/.test(t) && !degree) return "work";
    return "skip";
  }

  if (degree) return "education";
  if (commercial && jobTitle) return "work";
  if (commercial && /\d{4}/.test(t) && !academicOrg) return "work";
  if (jobTitle && /\d{4}/.test(t) && !academicOrg) return "work";
  if (jobTitle && !academicOrg && (/\bat\s+[A-Z0-9]/i.test(t) || splitLineParts(t).length >= 2)) {
    return "work";
  }

  return "skip";
}

function partitionResume(text: string): { work: string[]; education: string[] } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const work: string[] = [];
  const education: string[] = [];
  let section: ResumeSection = "unknown";

  for (const line of lines) {
    const header = lineSectionKind(line);
    if (header) {
      section = header;
      continue;
    }
    if (section === "skip") continue;

    const kind = classifyResumeLine(line, section);
    if (kind === "work") work.push(line);
    else if (kind === "education") education.push(line);
  }

  return { work, education };
}

function extractInstitutionNames(educationLines: string[]): string[] {
  const names = new Set<string>();
  for (const line of educationLines) {
    if (!lineReferencesAcademicInstitution(line)) continue;
    for (const part of splitLineParts(line)) {
      if (isAcademicOrganization(part) && part.length >= 4) names.add(part);
    }
    const m = line.match(
      /([A-Z0-9][A-Za-z0-9&.'()-]*(?:\s+[A-Za-z0-9&.'()-]+){0,10}\s+(?:University|College|Vidyapith|Vidyapeeth|Institute|Polytechnic|School))/i,
    );
    if (m?.[1]) names.add(m[1].trim());
  }
  return [...names].slice(0, 10);
}

function parseMonthName(token: string): number {
  const key = token.toLowerCase().replace(/\./g, "").trim();
  return MONTH_MAP[key] ?? 1;
}

function toMonthPoint(year: number, month = 1): MonthPoint {
  return { year, month: Math.min(12, Math.max(1, month)) };
}

function monthIndex(point: MonthPoint) {
  return point.year * 12 + point.month;
}

function parseYearToken(token: string, fallbackCentury = 2000): number | null {
  const cleaned = token.trim();
  if (/^\d{4}$/.test(cleaned)) return Number.parseInt(cleaned, 10);
  if (/^\d{2}$/.test(cleaned)) {
    const yy = Number.parseInt(cleaned, 10);
    return yy >= 70 ? 1900 + yy : fallbackCentury + yy;
  }
  return null;
}

function parseDateToken(token: string): MonthPoint | null {
  const cleaned = token.trim();
  if (/^(present|current|now|till date|to date)$/i.test(cleaned)) {
    const now = new Date();
    return toMonthPoint(now.getFullYear(), now.getMonth() + 1);
  }

  const named = cleaned.match(/^([A-Za-z]+)\.?\s*[,/-]?\s*(\d{4}|\d{2})$/i);
  if (named) {
    const year = parseYearToken(named[2]);
    if (!year) return null;
    return toMonthPoint(year, parseMonthName(named[1]));
  }

  const mmYyyy = cleaned.match(/^(\d{1,2})[/.-](\d{4})$/);
  if (mmYyyy) {
    return toMonthPoint(Number.parseInt(mmYyyy[2], 10), Number.parseInt(mmYyyy[1], 10));
  }

  const yyyyMm = cleaned.match(/^(\d{4})[/.-](\d{1,2})$/);
  if (yyyyMm) {
    return toMonthPoint(Number.parseInt(yyyyMm[1], 10), Number.parseInt(yyyyMm[2], 10));
  }

  const yearOnly = parseYearToken(cleaned);
  if (yearOnly) return toMonthPoint(yearOnly, 1);

  return null;
}

function mergeRanges(ranges: Array<{ start: MonthPoint; end: MonthPoint }>) {
  if (!ranges.length) return [];
  const sorted = [...ranges].sort((a, b) => monthIndex(a.start) - monthIndex(b.start));
  const merged: Array<{ start: MonthPoint; end: MonthPoint }> = [sorted[0]];

  for (let i = 1; i < sorted.length; i += 1) {
    const current = sorted[i];
    const last = merged[merged.length - 1];
    if (monthIndex(current.start) <= monthIndex(last.end) + 1) {
      if (monthIndex(current.end) > monthIndex(last.end)) {
        last.end = current.end;
      }
    } else {
      merged.push(current);
    }
  }

  return merged;
}

function monthsToYearsLabel(totalMonths: number): { years: number; plus: boolean } {
  const years = Math.floor(totalMonths / 12);
  const remainder = totalMonths % 12;
  return { years: Math.max(1, years), plus: remainder >= 6 || years >= 10 };
}

function extractExplicitTotalYears(text: string) {
  let best: { years: number; plus: boolean } | null = null;
  const patterns = [
    /(\d{1,2})\+\s*(?:years?|yrs?)(?:\s+of)?\s*(?:experience|exp\.?)/gi,
    /(?:total|overall|professional|work)\s*(?:experience|exp\.?)[:\s-]*(\d{1,2})\+?/gi,
    /(?:experience|exp\.?)[:\s-]*(\d{1,2})\+\s*(?:years?|yrs?)/gi,
    /(?:over|more than)\s+(\d{1,2})\+\s*(?:years?|yrs?)(?:\s+of)?\s*(?:experience|exp\.?)?/gi,
    /(\d{1,2})\+\s*(?:years?|yrs?)\s+(?:of\s+)?(?:professional|industry|it|software)/gi,
  ];

  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const years = Number.parseInt(match[1] ?? "", 10);
      if (years >= 1 && years <= 45) {
        const plus = match[0].includes("+") || years >= 10;
        if (!best || years > best.years) best = { years, plus };
      }
    }
  }

  return best;
}

function extractEmploymentRangesFromWorkLines(workLines: string[]) {
  const ranges: Array<{ start: MonthPoint; end: MonthPoint; raw: string }> = [];
  const blob = workLines.join("\n");

  for (const match of blob.matchAll(DATE_RANGE_IN_LINE)) {
    const startToken = `${match[1] ?? ""}${match[2]}`.trim();
    const endToken = match[3].trim();
    const start = parseDateToken(startToken);
    const end = parseDateToken(endToken);
    if (!start || !end) continue;
    if (monthIndex(end) < monthIndex(start)) continue;
    ranges.push({ start, end, raw: match[0].trim() });
  }

  return ranges;
}

/** @deprecated Use isAcademicOrganization / classifyResumeLine — kept for tests. */
export function looksLikeEducationLine(line: string): boolean {
  return classifyResumeLine(line, "unknown") === "education" || lineReferencesAcademicInstitution(line) || lineIsDegree(line);
}

export function analyzeResumeExperience(resumeText: string): CareerSummary {
  const trimmed = resumeText.trim();
  if (!trimmed) {
    return {
      explicitTotalYears: null,
      explicitPlus: false,
      computedTotalYears: null,
      employmentEntries: [],
      educationEntries: [],
      academicInstitutionNames: [],
      yearsLabel: null,
      shouldMentionYears: false,
    };
  }

  const { work, education } = partitionResume(trimmed);
  const employmentEntries = work.slice(0, 10);
  const educationEntries = education.slice(0, 10);
  const academicInstitutionNames = extractInstitutionNames(educationEntries);

  const explicit = extractExplicitTotalYears(trimmed);
  const ranges = extractEmploymentRangesFromWorkLines(employmentEntries);
  const merged = mergeRanges(ranges);

  let computedTotalYears: number | null = null;
  let computedPlus = false;

  if (merged.length >= 1) {
    const totalMonths = merged.reduce(
      (sum, range) => sum + (monthIndex(range.end) - monthIndex(range.start) + 1),
      0,
    );
    const computed = monthsToYearsLabel(totalMonths);
    computedTotalYears = computed.years;
    computedPlus = computed.plus;
  }

  let yearsLabel: string | null = null;
  let shouldMentionYears = false;

  if (explicit) {
    yearsLabel = `${explicit.years}${explicit.plus ? "+" : ""} years`;
    shouldMentionYears = true;
  } else if (merged.length >= 2 && computedTotalYears) {
    yearsLabel = `${computedTotalYears}${computedPlus ? "+" : ""} years`;
    shouldMentionYears = true;
  } else if (merged.length === 1 && computedTotalYears && computedTotalYears >= 3) {
    yearsLabel = `${computedTotalYears}${computedPlus ? "+" : ""} years`;
    shouldMentionYears = true;
  }

  return {
    explicitTotalYears: explicit?.years ?? null,
    explicitPlus: explicit?.plus ?? false,
    computedTotalYears,
    employmentEntries,
    educationEntries,
    academicInstitutionNames,
    yearsLabel,
    shouldMentionYears,
  };
}

export function buildCareerAnchorLines(summary: CareerSummary): string[] {
  const lines: string[] = [
    "RESUME GROUND TRUTH — every personal fact in your answer MUST match the resume below:",
    `- ${RESUME_HR_GROUNDING_HINT}`,
  ];

  if (summary.shouldMentionYears && summary.yearsLabel) {
    lines.push(
      `- INTERNAL total (speak ONLY if they ask how many years): ${summary.yearsLabel}. Do not put this number in an intro.`,
    );
  } else {
    lines.push(
      "- Do NOT invent total years — use explicit resume/profile totals or paid work history only, not education dates.",
    );
  }

  if (summary.employmentEntries.length) {
    lines.push("- WORK HISTORY (companies / paid roles — narrative order for interviews):");
    for (const entry of summary.employmentEntries.slice(0, 8)) {
      const oneLine = entry.replace(/\s+/g, " ").trim();
      lines.push(`  • ${oneLine.length > 180 ? `${oneLine.slice(0, 177)}…` : oneLine}`);
    }
  } else {
    lines.push("- WORK HISTORY: (none parsed — do not invent employers; use only companies named in FULL RESUME TEXT).");
  }

  if (summary.educationEntries.length) {
    lines.push("- EDUCATION (degrees / schools — brief closing mention, not employment):");
    for (const entry of summary.educationEntries.slice(0, 4)) {
      const oneLine = entry.replace(/\s+/g, " ").trim();
      lines.push(`  • ${oneLine.length > 180 ? `${oneLine.slice(0, 177)}…` : oneLine}`);
    }
  }

  if (summary.academicInstitutionNames.length) {
    lines.push(
      `- Academic institutions (schools only, never employers): ${summary.academicInstitutionNames.join("; ")}`,
    );
  }

  lines.push(
    "- If FULL RESUME TEXT conflicts with a job title next to a university/college name, treat it as education — not work.",
  );
  lines.push("- Use exact company names, titles, and technologies from the resume only. Never invent facts.");

  return lines;
}

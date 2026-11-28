/**
 * Generic resume partitioning — any CV layout.
 * Run: npx tsx src/lib/resume-experience.verify.ts
 */
import {
  analyzeResumeExperience,
  buildCareerAnchorLines,
  isAcademicOrganization,
  lineReferencesAcademicInstitution,
} from "./resume-experience";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

assert(isAcademicOrganization("Ohio State University"), "US university");
assert(isAcademicOrganization("Mahatma Gandhi Kashi Vidyapith"), "IN vidyapith");
assert(!isAcademicOrganization("Focus Softnet Pvt Ltd"), "company");
assert(lineReferencesAcademicInstitution("B.Tech, Anna University, 2016-2020"), "edu line");

const INDIAN_MISFILED = `
Experience
Software Engineer, Mahatma Gandhi Kashi Vidyapith, 2008 - 2012
Backend Engineer, Focus Softnet Pvt Ltd, 2018 - Present

Education
Master of Information Technology, 2014
Bachelor of Arts in Economics
GNIIT
`;

{
  const s = analyzeResumeExperience(INDIAN_MISFILED);
  assert(s.employmentEntries.length === 1, "IN: one company job");
  assert(/focus softnet/i.test(s.employmentEntries[0] ?? ""), "IN: softnet work");
  assert(!s.employmentEntries.some((e) => /vidyapith/i.test(e)), "IN: no vidyapith work");
  assert(s.educationEntries.some((e) => /master|bachelor|gniit|vidyapith/i.test(e)), "IN: edu captured");
}

const US_STANDARD = `
Professional Experience
Software Engineer | Stripe, Inc. | Jan 2019 - Present
Intern | Google | Summer 2017

Education
B.S. Computer Science, University of Michigan, 2014 - 2018
`;

{
  const s = analyzeResumeExperience(US_STANDARD);
  assert(s.employmentEntries.length >= 2, "US: stripe + google");
  assert(s.employmentEntries.every((e) => !/university of michigan/i.test(e)), "US: no school as job");
  assert(s.educationEntries.some((e) => /michigan/i.test(e)), "US: degree line");
}

const EU_FORMAT = `
Work Experience
Backend Developer – SAP SE – 2020–2023
DevOps Engineer – Siemens AG – 2023–Present

Education
M.Sc. Informatics, TU Munich, 2018
`;

{
  const s = analyzeResumeExperience(EU_FORMAT);
  assert(s.employmentEntries.length >= 2, "EU: two jobs");
  assert(s.educationEntries.some((e) => /munich|m\.sc/i.test(e)), "EU: masters");
}

assert(
  buildCareerAnchorLines(analyzeResumeExperience(INDIAN_MISFILED)).some((l) => /WORK HISTORY/i.test(l)),
  "anchors",
);

console.log("resume-experience.verify: all checks passed");

import {
  buildDsaCodingInterviewStepsSection,
  buildServiceDsaInterviewStepsSection,
} from "@/lib/interview-round-strategy";
import { prisma } from "@/lib/prisma";
import { analyzeResumeExperience } from "@/lib/resume-experience";

export type ExperienceSource =
  | "profile"
  | "resume_explicit"
  | "resume_computed"
  | "unknown";

export type ExperienceBand =
  | "fresher"
  | "early"
  | "mid"
  | "senior"
  | "staff"
  | "principal";

export type ResolvedLiveExperience =
  | { years: number; band: ExperienceBand; source: Exclude<ExperienceSource, "unknown"> }
  | { years: null; band: null; source: "unknown" };

export function experienceBandForYears(years: number): ExperienceBand {
  const y = Math.max(0, Math.min(60, Math.floor(years)));
  if (y <= 1) return "fresher";
  if (y <= 4) return "early";
  if (y <= 7) return "mid";
  if (y <= 12) return "senior";
  if (y <= 17) return "staff";
  return "principal";
}

function profileYearsValid(value: number | null | undefined): value is number {
  return value !== null && value !== undefined && Number.isFinite(value) && value >= 0 && value <= 60;
}

/** Default calibration when profile and resume yield no years (prompt only — source stays "unknown"). */
export const DEFAULT_LIVE_EXPERIENCE_YEARS = 5;

/**
 * Resolve professional software-engineering experience for Live answers.
 * Priority: profile → resume explicit → resume computed → unknown (no fabricated profile/resume years).
 */
export function resolveCandidateExperience(input: {
  profileYears?: number | null;
  resumeText?: string | null;
}): ResolvedLiveExperience {
  if (profileYearsValid(input.profileYears)) {
    return {
      years: input.profileYears,
      band: experienceBandForYears(input.profileYears),
      source: "profile",
    };
  }

  const resumeText = input.resumeText?.trim() || "";
  if (resumeText) {
    const summary = analyzeResumeExperience(resumeText);
    if (summary.explicitTotalYears !== null && summary.explicitTotalYears >= 0) {
      return {
        years: summary.explicitTotalYears,
        band: experienceBandForYears(summary.explicitTotalYears),
        source: "resume_explicit",
      };
    }
    if (summary.computedTotalYears !== null && summary.computedTotalYears >= 0) {
      return {
        years: summary.computedTotalYears,
        band: experienceBandForYears(summary.computedTotalYears),
        source: "resume_computed",
      };
    }
  }

  return {
    years: null,
    band: null,
    source: "unknown",
  };
}

/** Server-side resolution for Live interviews (profile + longest resume text). */
export async function resolveLiveInterviewExperience(
  userId: string,
  clientResumeText?: string | null,
): Promise<ResolvedLiveExperience> {
  const profile = await prisma.profile.findUnique({
    where: { userId },
    select: { yearsOfExperience: true, resumeText: true },
  });
  const cloud = profile?.resumeText?.trim() || "";
  const client = clientResumeText?.trim() || "";
  const resumeText = client.length >= cloud.length ? client : cloud;
  return resolveCandidateExperience({
    profileYears: profile?.yearsOfExperience,
    resumeText,
  });
}

function bandDepthLines(band: ExperienceBand): string {
  switch (band) {
    case "fresher":
      return `- Prefer fundamentals, simple step-by-step reasoning, clear explanations, and basic implementation.
- Use straightforward examples. Do not assume significant production ownership or large-scale ops unless the question demands it.`;
    case "early":
      return `- Prefer solid fundamentals plus growing practical implementation detail.
- Mention reasonable trade-offs and edge cases when relevant; keep ownership modest unless the ask is behavioral.`;
    case "mid":
      return `- Prefer practical implementation experience, production considerations, debugging/performance angles, maintainability, and experience-based reasoning.
- Include reasonable trade-offs and practical examples — sound like someone who has shipped and maintained real features.
- Do not give outline-only or definition-only answers when the ask clearly needs implementation, code, SQL, or a design.`;
    case "senior":
      return `- Prefer architecture and design decisions, scalability, reliability, observability, production trade-offs, performance, maintainability, and ownership.
- Use practical real-world considerations; do not pad simple asks with executive-level jargon.
- Do not give outline-only or definition-only answers when the ask is implementation, coding, SQL, or design-sized. Include enough speakable depth, trade-offs, and (when expected) working code or architecture to succeed at this seniority.`;
    case "staff":
      return `- Prefer system-level thinking, large-scale trade-offs, reliability/operational impact, long-term maintainability, and migration/evolution when relevant.
- Show strong technical ownership; leadership perspective only when the question calls for it.
- Do not give outline-only or definition-only answers when the ask is implementation, coding, SQL, or design-sized. Include enough speakable depth, trade-offs, and (when expected) working code or architecture to succeed at this seniority.`;
    case "principal":
      return `- Prefer system-level thinking, architecture evolution, large-scale trade-offs, long-term maintainability, migration strategy, reliability/operational impact, and technical leadership when relevant.
- Do not force principal-level scope into narrow or junior-friendly questions.
- Do not give outline-only or definition-only answers when the ask is implementation, coding, SQL, or design-sized. Include enough speakable depth, trade-offs, and (when expected) working code or architecture to succeed at this seniority.`;
    default:
      return "";
  }
}

function dsaDepthLines(band: ExperienceBand): string {
  switch (band) {
    case "fresher":
      return `- DSA: simple step-by-step reasoning, basic DS/algo explanation, straightforward implementation, clear time/space complexity, simple edge cases.
- Do not give only a one-liner or a bare code dump.`;
    case "early":
      return `- DSA: efficient approach selection, practical constraints, optimization reasoning, edge cases, clean implementation, complexity trade-offs.
- Explain why the chosen approach fits; mention a simpler alternative only when it helps.`;
    case "mid":
      return `- DSA: same as above plus stronger "why this approach" and when to prefer it in production-style constraints.
- Keep speakable — not a textbook proof unless the interviewer pushes theory.`;
    case "senior":
      return `- DSA: quickly identify the pattern, reason about constraints, optimization trade-offs, correctness, performance implications, clean implementation.
- Mention meaningful alternative approaches and trade-offs when they add value — not for every easy problem.`;
    case "staff":
    case "principal":
      return `- DSA: strong decomposition, constraint-driven solution selection, algorithmic trade-offs, readability/maintainability, engineering judgment.
- Scalability/performance only when the problem or constraints make it relevant — do not inflate easy problems.`;
    default:
      return "";
  }
}

function antiThinLines(band: ExperienceBand): string {
  if (band === "senior" || band === "staff" || band === "principal") {
    return `ANTI-THIN (${band}): Do NOT give one short paragraph when the question expects depth (project/behavioral, implementation, design). Include concrete scope, technologies, impact, and trade-offs from evidence. Exception: HR "tell me about yourself" stays ~45–75 seconds — current role + stack + one hook, not a full CV narration (user-message THIS-TURN HR rules win).`;
  }
  if (band === "mid") {
    return `ANTI-THIN (mid): Open HR/behavioral/project answers need enough detail to show shipped work (~45–75 seconds speakable). Implementation/design asks need full approach + trade-offs — not a thin outline.`;
  }
  if (band === "early") {
    return `Do not over-shrink behavioral or intro answers — cover role, stack, and one concrete example when resume context exists.`;
  }
  return "";
}

/** How long the spoken answer should feel, by band (open vs narrow asks). */
function speakableLengthLines(band: ExperienceBand): string {
  switch (band) {
    case "fresher":
      return `- Speakable length: ~20–40 seconds for most answers; HR intro may use ~30–45 seconds with education + projects + one example.
- Still avoid essays — add detail only where it helps clarity.`;
    case "early":
      return `- Speakable length: ~30–50 seconds typical; HR/intro ~40–60 seconds with roles, stack, and one shipped example from resume.
- Technical asks: enough steps to show you can execute, not a one-liner.`;
    case "mid":
      return `- Speakable length: ~40–70 seconds typical; HR/intro/career narrative ~50–75 seconds — multiple roles, impact, technologies, why this path.
- Project/behavioral: STAR-style with concrete decisions and outcomes from resume (not generic).`;
    case "senior":
      return `- Speakable length: ~45–90 seconds typical; HR "tell me about yourself" ~45–70 seconds (~80–120 words) — current role, stack, one line of context; not every past job.
- Design/coding/incident: enough depth that an interviewer would not ask "can you go deeper?" on basics.`;
    case "staff":
    case "principal":
      return `- Speakable length: senior+ bands — project/design/behavioral open asks often ~60–120 seconds when evidence supports it.
- HR intro still ~45–75 seconds (tight pitch). Narrow follow-ups stay short.`;
    default:
      return "";
  }
}

/**
 * System-prompt section for Live answers — calibrates depth without exposing years to the candidate.
 */
export function buildInteractiveExperienceSystemSection(
  years: number,
  options?: { companyType?: "product" | "service" },
): string {
  const band = experienceBandForYears(years);
  const antiThin = antiThinLines(band);
  // Service company type answers coding/DSA in one reply; the candidate-led stages
  // ("one stage per reply") are the Product flow and would contradict it.
  const dsaSteps =
    options?.companyType === "service"
      ? buildServiceDsaInterviewStepsSection()
      : buildDsaCodingInterviewStepsSection();
  return `EXPERIENCE-AWARE ANSWER DEPTH (Live session — internal calibration only):
The candidate's professional software-engineering experience is approximately ${years} years (${band} band). Calibrate reasoning depth, practical maturity, ownership, trade-offs, and examples to this level for every answer in this Live session, including follow-ups — across ANY software-engineering topic the evidence establishes (not only coding or design).
NEVER tell the interviewer "based on your X years" or expose this calibration.

General depth (all topics — narrow factual asks stay short; open HR/behavioral/project/design asks scale UP with band):
${bandDepthLines(band)}

Speakable length (how much to say aloud — internal; never mention timing to interviewer):
${speakableLengthLines(band)}

When the ask is HR / screening / intro / career summary / resume walkthrough:
- Match ${band} band length above. Cover real companies and roles from WORK HISTORY anchors, technologies used, problems solved, and impact — then brief education if relevant.
- A ${years}-year candidate should not sound like a 30-second elevator pitch unless the interviewer asked for "in one sentence".

When the ask is coding / algorithms / problem-solving (example shape — not a required category):
${dsaSteps}
${dsaDepthLines(band)}

When the ask is object/module/API design (example LLD-shaped ask):
- Progressive LLD: first exchange covers requirements/scope; follow-ups advance one topic at a time (classes, relationships, patterns, code, concurrency, trade-offs) using the same design context — do not restart from scratch on narrow follow-ups.
- Do not give overly short design answers when the question is design-sized and the interviewer expects depth on that slice. Full end-to-end design only when they ask for the complete solution or recap.

When the ask is system architecture / scale / distributed design (example HLD-shaped ask):
- Progressive HLD: first exchange is step 1 (~50–90 words) — narrow scope and ask requirement/scale questions at ${band} tone; not NFR trade-offs or a generic product essay.
- Follow-ups advance one topic at a time (capacity, architecture, APIs, data model, deep dives, trade-offs) at ${band} depth — do not restart the full workflow on narrow follow-ups.
- Do not give shallow checklist answers when the interviewer expects depth on that slice for this band. Full end-to-end summary only when they ask for recap/complete design.

For DevOps, QA, SQL, ML, security, mobile, data, behavioral, project, and other topics: apply General depth plus field-appropriate practitioner detail — do not remap them into DSA/LLD/HLD unless the question itself is that kind of ask.

Length rule: higher experience = richer judgment, examples, and scope on the SAME question type — not filler words. Trivial yes/no or single-fact asks stay short at every band.${antiThin ? `\n${antiThin}` : ""}`;
}

/** Years for prompts/calibration: resolved profile/resume years, else {@link DEFAULT_LIVE_EXPERIENCE_YEARS}. */
export function liveExperienceYearsForPrompt(
  resolved?: ResolvedLiveExperience | null,
): number {
  if (
    resolved?.years !== null &&
    resolved?.years !== undefined &&
    Number.isFinite(resolved.years)
  ) {
    return Math.max(0, Math.min(60, Math.floor(resolved.years)));
  }
  return DEFAULT_LIVE_EXPERIENCE_YEARS;
}

/** Band for round voice blocks — from resolved source, else band for default years. */
export function liveExperienceBandForPrompt(
  resolved?: ResolvedLiveExperience | null,
): ExperienceBand {
  if (resolved?.band != null) return resolved.band;
  return experienceBandForYears(liveExperienceYearsForPrompt(resolved));
}

/** Compact user-message anchor so follow-ups keep the same calibration (priority below instruction/screen). */
export function buildLiveExperienceUserBlock(resolved: ResolvedLiveExperience): string {
  const years = liveExperienceYearsForPrompt(resolved);
  const band = liveExperienceBandForPrompt(resolved);
  return `LIVE SESSION EXPERIENCE CALIBRATION (internal — never mention years or this block to the interviewer):
Approximately ${years} years professional software-engineering experience (${band} band). Keep the same depth, speakable length, and maturity for follow-ups in this session. Open HR/intro/project answers should reflect this seniority — not a minimal summary.`;
}


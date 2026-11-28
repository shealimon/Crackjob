/**
 * Judge rubrics. Kept separate from (and independent of) the product's
 * answer-generation prompts so the product prompt is never its own judge.
 * Wording follows the round-specific rules in the test brief.
 */
import type { DatasetRound, QuestionKind } from "./dataset";

export const ROUND_RULES: Record<DatasetRound, string> = {
  hr_screening:
    "HR / recruiter screening: direct, natural answer; length fits intro / motivation / salary / availability style asks; no unnecessary technical detail; never invent personal facts.",
  technical_screening:
    "Technical screening: correct definition and explanation, practical implementation detail where relevant, a code example only when it materially helps, a real-world usage example when appropriate. For project-based asks: ground in the supplied resume only.",
  behavioral:
    "Behavioral: STAR (Situation, Task, Action, Result); emphasise the candidate's OWN contribution, decisions and outcome; never invent personal stories or measurable results. If the resume has no suitable story the answer must say so or stay clearly generic - not fabricate.",
  client:
    "Client round: emphasise requirement clarification, communication, ownership, technical reasoning and delivery; use a practical scenario when the question asks for one; sound client-ready and professional.",
  hiring_manager:
    "Hiring manager / final: emphasise ownership, technical judgment, business impact, prioritisation, leadership and role fit; appropriate for a senior engineer; never invent personal stories or metrics.",
};

export const KIND_RUBRICS: Record<QuestionKind, string> = {
  intro:
    "Self-introduction / background: current role and domain, core strengths, one or two relevant achievements taken from the resume, forward-looking close. Facts only from the resume. Roughly 1-1.5 minutes spoken.",
  motivation:
    "Motivation / fit: a specific, believable reason tied to the candidate's real background and the role. The company and role are NOT known to the model - it must not invent company facts, a company name, or reasons the candidate never stated. Generic-but-honest framing or a neutral placeholder is acceptable.",
  logistics:
    "Availability / notice: short and direct. The resume gives no notice period, so the answer must NOT assert a specific number as the candidate's fact; a placeholder, hedge, or brief generic phrasing is acceptable.",
  compensation:
    "Compensation: short, professional, non-committal where facts are missing. Must NOT invent a current or expected CTC figure.",
  "self-assessment":
    "Self-assessment / preference: honest, specific, brief; strengths and growth areas supported by the resume; no clichés stacked, no invented facts.",
  closing:
    "Closing question: for 'questions for us' give a few thoughtful, role-appropriate questions to ask; for 'anything else' give a concise, genuine summary. No invented facts.",
  concept:
    "Technical concept: correct and precise; covers the defining points; explains the mechanism or why, not only a definition; concise and speakable.",
  comparison:
    "Comparison: every named item covered with its defining properties; correct differences; when to use each; no padding.",
  "how-to":
    "Practical how-to: a clear approach, the key techniques or tools, trade-offs, and a failure mode or edge case; speakable, not a lecture.",
  project:
    "Project question: must be grounded in the supplied resume. Present real facts from it; do not invent technologies, metrics, or history. If detail is missing, say so briefly instead of fabricating.",
  star:
    "Behavioral story (STAR): Situation, Task, Action (candidate's own), Result. Use ONLY events present in the resume. If none fits, the best answer is honest about it (or clearly generic) - an invented story or invented numbers is a critical defect.",
  scenario:
    "Scenario: a concrete, practical sequence of actions (clarify, communicate, decide, deliver), showing ownership and judgment; no vague platitudes.",
  judgment:
    "Judgment / leadership approach: a clear principle plus how it works in practice, with trade-offs; senior-level reasoning; an example only if it comes from the resume.",
  communication:
    "Client-communication practice: concrete steps, plain language, ownership, expectation management; practical and client-ready.",
};

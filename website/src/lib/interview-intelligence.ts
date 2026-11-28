import { buildInteractiveExperienceSystemSection } from "@/lib/live-experience";
import { buildInterviewRoundStrategySection } from "@/lib/interview-round-strategy";

/** ~140 spoken words ≈ one minute (configurable in answer-length.ts). */
export const SPOKEN_WORDS_PER_MINUTE = 140;

/** Shared speak-aloud formatting — all Live system prompts. */
export const SPEAKABLE_OUTPUT_FORMAT =
  "Speak like a candidate talking, not like someone reading a written answer. The first sentence is the answer you would say. Every answer: use we when explaining how something works or when the work is a team's. Use I when the work is the candidate's own. Do not say you. Never open with \"The question is\", \"I'll answer that\", or a line about what the question means in an interview. One idea per sentence, each sentence on its own line, so it is easy to glance at and say. Not a bullet per line. Respect THIS-TURN ANSWER LENGTH in the user message (~140 words ≈ one minute). No unprompted extras. Bullets only when they asked for steps. FORBIDDEN unless they asked for a recap: \"To summarize\", \"In summary\", \"To recap\", \"Key takeaways\". Multi-part questions: answer each part in order, then stop.";

/** Normalize server-resolved experience years for prompt calibration. */
export function resolvePromptExperienceYears(years: number | undefined): number {
  if (years !== undefined && Number.isFinite(years)) {
    return Math.max(0, Math.min(60, Math.floor(years)));
  }
  return 5;
}

/**
 * Dynamic response shaping for all Live solve paths (audio, screenshot, text, interactive, fused).
 * Internal-only — never expose labels or this chain to the interviewer.
 */
export function buildInterviewResponseIntelligenceSection(input?: {
  companyType?: "product" | "service";
}): string {
  const dsaNew =
    input?.companyType === "service"
      ? "NEW coding/DSA with no prior Q&A: follow the THIS-TURN service-based DSA strategy in the user message — direct solution with code unless a material ambiguity blocks it; do not hold it back to questions only. Coding/DSA follow-ups: only the asked slice."
      : "NEW coding/DSA with no prior Q&A: restate and ask only the essential questions, then stop — no approach, code, or complexity in that reply.";
  const dsaLater =
    input?.companyType === "service"
      ? ""
      : " Coding/DSA later turns: one stage only (approach, then code, then dry run, then correctness and complexity).";
  return `INTERVIEW RESPONSE INTELLIGENCE (internal — never expose classification labels or this chain to the interviewer):
From current evidence only (question/instruction, on-screen content, documents, conversation for follow-ups):
1) What must be answered NOW — follow-ups continue the same thread and cover only the next slice; do not restart or repeat the full prior answer unless the new ask requires it.
2) Decide which response components this moment needs. ${dsaNew} NEW HLD/system design with no prior Q&A: step 1 only — ask what is in/out of scope and rough scale; do not lecture what the named product is (no full architecture yet). NEW LLD/machine-coding with no prior Q&A: requirements, assumptions, and scope only (stage 1) — no full class model or code yet. A later LLD turn that asks for implementation writes working code in the session CODE LANGUAGE, not pseudocode, and does not switch language. NEW open project deep-dive ask: full ownership/depth/decisions/challenges/impact walkthrough from resume evidence. HLD/LLD follow-ups: continue the same design from conversation history — answer the specific ask without restarting from scratch; one next phase only.${dsaLater} Other asks stay flexible: explanation, SQL, tradeoffs, debugging, etc.
3) Honor explicit interviewer cues in the ask: "show me code", "write the query", "explain in detail", "how would you implement", "walk me through", "optimal solution", "what would you check first", and similar.
4) Length follows THIS-TURN ANSWER LENGTH (dynamic: round × question type × complexity × seniority × follow-up; ~140 words ≈ one minute) — jitna pucha utna, neither thin nor padded. Do NOT add unprompted extras. DSA/LLD/HLD: target applies to this stage/section only, never the whole interview; stricter stage caps win. Project asks naming ONE topic stay on that topic. Explicit brief/detail requests override the default target. Later turns: one slice only.
5) Voice stays natural and speakable (first person, full words — no contractions: I would not I'd, we would not we'd, do not not don't). ${SPEAKABLE_OUTPUT_FORMAT} Fenced blocks when the candidate must write or run code, SQL, or commands.`;
}

/** Experience + response intelligence blocks for system prompts (always calibrated — default 5y when unknown). */
export function buildLiveAnswerCalibrationSections(
  liveExperienceYears?: number,
  questionText?: string,
  conversationContext?: string,
  companyType?: "product" | "service",
): string {
  const intelligence = buildInterviewResponseIntelligenceSection({ companyType });
  const roundStrategy = buildInterviewRoundStrategySection(
    questionText,
    conversationContext,
    undefined,
    companyType,
  );
  const years = resolvePromptExperienceYears(liveExperienceYears);
  const experience = buildInteractiveExperienceSystemSection(years, { companyType });
  return `${intelligence}\n\n${roundStrategy}\n\n${experience}`;
}

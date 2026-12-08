/**
 * Auto Answer — optional mode for the Audio → Answer workflow.
 *
 * This file is pure logic (no React, no Tauri) so it can be contract-tested:
 *
 *  1. `classifyUtterance` decides whether the transcript on screen is a finished
 *     interview question, an unfinished one, or just talk.
 *  2. `stepAutoAnswer` is the endpoint / dedupe state machine. It watches the
 *     same live draft Ctrl+Enter would answer and says when to answer it.
 *
 * It never edits the transcript, the draft, or the request. When it fires, the
 * session calls the exact function Ctrl+Enter calls. Anything it declines to
 * answer stays on screen for a manual Ctrl+Enter.
 */
import {
  isCompleteSpokenQuestion,
  isFollowUpQuestion,
  isLikelyCandidateSpeech,
  isNoiseTranscription,
  isTruncatedQuestion,
  isWhisperHallucination,
} from "./interviewSpeech";
import type { AutoAnswerStatus } from "./types";

/* -------------------------------------------------------------------------- */
/* Tuning                                                                     */
/* -------------------------------------------------------------------------- */

export const AUTO_ANSWER_TUNING = {
  /** How often the session evaluates the live draft. */
  tickMs: 150,
  /**
   * Quiet time required after the audio VAD reports "not speaking".
   * The VAD itself only reports that after 0.36–0.92s of trailing silence, so
   * the real pause is this plus roughly half a second to a second:
   * about 1.5–2s for a clear question, 2–2.5s for a probable one and 3s+ for a
   * borderline one. Deliberately not short — a breath mid-question must not fire.
   */
  settleMs: { high: 1000, medium: 1600, low: 2600 },
  /** Long questions often get one more clause — wait a little longer. */
  longQuestionWords: 30,
  longQuestionExtraMs: 300,
  /** Transcript must stop changing for this long (STT corrections settle). */
  stableMs: 600,
  /** STT still marked busy but the words have not moved for this long — go. */
  transcribeStallMs: 3500,
  /** A re-worded copy of the last answered question inside this window is a duplicate. */
  duplicateWindowMs: 30_000,
  /** Speech this soon after an answer may still be the answered question's tail. */
  echoGuardMs: 400,
  /** The request never started (pipeline declined it) after this long. */
  launchTimeoutMs: 4000,
  /** No first token, or no new tokens, for this long = timed out. */
  stallTimeoutMs: 45_000,
  /** After this many automatic failures in a row, stop auto-firing for a while. */
  maxConsecutiveFailures: 3,
  cooldownMs: 30_000,
  readyChipMs: 4000,
  errorChipMs: 8000,
} as const;

/* -------------------------------------------------------------------------- */
/* Question detection                                                         */
/* -------------------------------------------------------------------------- */

export type UtteranceKind = "question" | "incomplete" | "statement" | "noise";
export type QuestionConfidence = "high" | "medium" | "low";

export type UtteranceVerdict = {
  kind: UtteranceKind;
  /** Only for `question`. Drives how long a pause we require before answering. */
  confidence?: QuestionConfidence;
  /** Short machine-readable reason (tests, debugging, status detail). */
  reason: string;
};

function wordsOf(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

function stripEndPunctuation(text: string): string {
  return text.trim().replace(/[?.!,;:…\-–—\s]+$/g, "");
}

const ABBREVIATION_END = /\b(?:vs|e\.g|i\.e)\.$/i;

/** Sentence split that keeps "vs." / "e.g." attached to what follows. */
export function splitSentences(text: string): string[] {
  const parts = text
    .trim()
    .split(/(?<=[.?!…])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const part of parts) {
    const prev = out[out.length - 1];
    if (prev && ABBREVIATION_END.test(prev)) out[out.length - 1] = `${prev} ${part}`;
    else out.push(part);
  }
  return out;
}

/** "Okay, that's good." / "Great, thanks." — acknowledgement only, nothing asked. */
const ACK_PHRASE =
  "(?:okay|ok|right|all right|alright|good|great|nice|perfect|cool|fine|sure|got it|i see|i understand|understood|makes sense|that makes sense|fair enough|fair|sounds good|sounds great|thank you(?: so much| very much)?|thanks(?: a lot)?|interesting|excellent|awesome|amazing|wonderful|exactly|correct|absolutely|yes|yeah|yep|yup|no problem|no worries|very good|very nice|well done|good job|nice job|good answer|nice answer|great answer|good one|nice one|(?:that|this|it)(?:'s| is| was) (?:a )?(?:very |really |pretty |quite |absolutely )?(?:good|great|fine|correct|right|interesting|nice|fair|perfect|helpful|clear|okay|ok|true|it|all|enough|awesome|excellent|cool)(?: answer| point| one| explanation| approach| question)?|hmm+|mm+-?hmm+|uh[- ]huh|oh|ah|well|so|and|then|i think (?:that(?:'s| is) )?(?:good|fine|enough|correct|right|okay))";
const ACK_ONLY = new RegExp(
  `^(?:${ACK_PHRASE})(?:[\\s,.!;:\\-–—]+(?:${ACK_PHRASE}))*[\\s,.!;:]*$`,
  "i",
);

/** Discourse openers before the real sentence: "Okay, so now, …". */
const LEAD_IN =
  /^(?:(?:okay|ok|so|alright|all right|right|now|and|but|well|great|good|nice|cool|sure|yeah|yes|yep|fine|perfect|also|then|firstly|secondly|thirdly|lastly|finally|basically|actually|anyway|anyways|moving on|got it|i see|makes sense|fair enough|thank you|thanks|hmm+|um+|uh+|please|for example|in that case|in this case|to start with|to begin with|(?:next|first|second|third)(?! (?:question|problem|topic|one)\b))\b[\s,.:;!\-–—]*)+/i;

/** "The next question is …" / "Let me ask you this: …" — framing, then the ask. */
const QUESTION_FRAME =
  /^(?:(?:the|my) (?:next |first |last |second |real |other )?question (?:is|would be|was)|(?!.{0,40}\bask (?:you )?about\b)(?:what )?i (?:want|wanted|would like|'d like) to ask(?: you)?(?: is)?|let me ask (?:you )?(?:this|that|something|a question|one thing)?|(?:next|first|last|another|one more|quick|follow[- ]up) question)\b[\s,.:;\-–—]*/i;

function stripLeadIns(sentence: string): string {
  let current = sentence.trim();
  for (let pass = 0; pass < 4; pass += 1) {
    const next = current.replace(QUESTION_FRAME, "").replace(LEAD_IN, "").trim();
    if (next === current) break;
    current = next;
  }
  return current;
}

const WH_LEAD = /^(?:what|what's|whats|which|who|who's|whom|whose|where|when|why|how)\b/i;
/** "What I mean is…" / "How we do it here…" / "Which means…" — declarative, not a question. */
const WH_DECLARATIVE =
  /^(?:(?:what|how|why|where|when) (?:i|we)\b|which (?:means|is why|is what|makes|was)\b)/i;
/** "When a user logs in, …" — a clause opener unless an auxiliary follows. */
const WHEN_WHERE_NEEDS_AUX =
  /^(?:when|where)\b(?! (?:do|does|did|is|are|was|were|would|will|can|could|should|have|has|had|to|exactly|did)\b)/i;

const AUX_LEAD =
  /^(?:can|could|would|will|do|does|did|is|are|was|were|have|has|had|should|shall|may|might|isn't|aren't|don't|doesn't|didn't|won't|wouldn't|can't|couldn't|shouldn't|haven't|hasn't)\b/i;
/** "Should be fine." / "Is not required." — elliptical statements, not questions. */
const AUX_DECLARATIVE =
  /^(?:(?:should|could|would|might|must|will|may|can) (?:be|have|work|do)\b|(?:did|do|does|is|are|was|were|have|has|had|can|could|would|will|should) not\b)/i;

/** Verbs that are an instruction to the candidate whatever follows. */
const DIRECTIVE_LEAD =
  /^(?:tell (?:me|us)|explain|describe|walk (?:me|us) through|talk (?:me|us) through|talk (?:to me )?about|take (?:me|us) through|give (?:me|us)|show (?:me|us)|implement|define|compare|contrast|differentiate|distinguish|elaborate|summari[sz]e|discuss|introduce yourself|rate your(?:self)?|calculate|compute|estimate|prove|derive|demonstrate|illustrate|justify|optimi[sz]e|refactor|debug|help me understand|go ahead and|let(?:'s| us) (?:talk about|discuss|go over|go through|look at|dive into|design|build|write|implement|code))\b/i;
/** Verbs that are also common nouns — need an object marker to count as an instruction. */
const DIRECTIVE_LEAD_AMBIGUOUS =
  /^(?:write|design|build|create|list|name|state|find|solve|draw|sketch|outline|share|mention|suggest|propose|identify|analy[sz]e|evaluate|review|convert|reverse|sort|print|return|determine|check|count|merge|remove|detect|generate|simulate|fix|use|try|add|change|update|modify|extend|complete|finish) (?:the|a|an|all|some|any|two|three|four|five|me|us|your|its|this|that|these|those|it|out|down|up|how|why|what|which|where|when|whether|if|code|sql|query|queries|pseudocode|for|in|using|with|one|each|every|both)\b/i;

/**
 * Spoken SQL tasks that skip "write a" / "how would you":
 * "Retrieve employees whose salary is between 40,000 and 70,000."
 * "Write query in MySQL."
 */
const DATA_TASK_LEAD =
  /^(?:retrieve|fetch|select|display|return|get|find)\b.+\b(?:from|where|whose|salary|employee|employees|table|rows?|records?|customers?|orders?|users?|products?|department)\b/i;
const WRITE_QUERY_LEAD =
  /^(?:write|give|show)\s+(?:me\s+|us\s+)?(?:a\s+|the\s+|an\s+)?(?:sql\s+|mysql\s+|postgres(?:ql)?\s+)?quer(?:y|ies)\b/i;

/** An ask in the middle of a sentence ("…, how would you prevent overselling"). */
const EMBEDDED_ASK =
  /\b(?:how (?:would|do|did|will|can|could|should|does|is|are|might) (?:you|we|i|it|this|that|the|one|they|your)|how (?:many|much|long|often|far|big|large|fast)\b|what (?:would|do|did|will|can|could|should|does|is|are|was|were|happens|kind|type|sort)\b|what's\b|why (?:would|do|did|will|can|could|should|does|is|are|was|were|not)\b|which (?:one|approach|option|of|would|do|is|are|data|database|algorithm|pattern|tool|language|framework)\b|where (?:would|do|did|does|is|are|should|can)\b|when (?:would|do|did|does|should|is it|to use)\b|who (?:is|are|was|would|did|does)\b|(?:can|could|would|will) you\b|(?:do|did|have|are|were) you\b|i (?:want|need|would like|'d like) you to\b|i(?:'d| would) (?:like|love) to (?:know|hear|understand|see|learn|ask (?:you )?about|talk about)\b|i (?:want|wanted) to (?:know|hear|understand|see|learn|ask (?:you )?about|talk about)\b|i(?:'m| am) (?:curious|interested)\b|i (?:was wondering|wonder)\b|(?:your|the) task is\b|you (?:need|have) to (?:write|implement|design|build|find|return|create|explain)\b|you(?:'re| are) (?:asked|required|supposed) to\b|please (?:explain|describe|tell|write|implement|design|walk|share|give|define|compare|elaborate|discuss|summari[sz]e|solve|find|show)\b|tell (?:me|us)\b|walk (?:me|us) through\b|talk (?:me|us) through\b|help me understand\b)/i;

const SCENARIO_LEAD =
  /^(?:suppose|supposing|assume|assuming|imagine|consider|say|let(?:'s| us) (?:say|assume|imagine|consider|suppose)|given|you have|you are given|you're given|you've got|you are (?:working|building)|you're (?:working|building)|there is|there are|there's|we have|we've got|in (?:a|this|that) (?:scenario|situation|case)|picture|think of|if you have|if we have|if there|your team|our team|our system|here we have|i have a|i've got a|the (?:table|array|input|function|string|list|system|service|api|database|app|application)\b)\b/i;

/** "Let me explain the scenario first…" — more is coming, nothing asked yet. */
const SETUP_ANNOUNCE =
  /\b(?:let me (?:first |just |quickly )?(?:explain|describe|give you|set up|set the|share|walk you through|start|begin|tell you|paint|lay out|frame|ask|think|put it|rephrase|paste|show you|pull up|clarify)|i(?:'ll| will|'m going to| am going to|'d like to| would like to| want to) (?:first |just |quickly )?(?:explain|describe|give you|set up|share|walk you through|start|begin|tell you|ask you|paste|show you|present)|here(?:'s| is) (?:the|a|an|my|our|your) (?:scenario|problem|question|situation|context|setup|set[- ]up|case|task|exercise|use case)|(?:the|this|our|my) (?:scenario|situation|context|setup|use case) is|i have (?:a|an|one more|another|a couple of|a few|some) (?:question|scenario|problem|follow[- ]up)s?|(?:next|another|one more|first|last|final|quick) (?:question|problem|topic|scenario|one)\b|let(?:'s| us) (?:move|switch|jump|get|go) (?:on |over |back )?(?:to|into)|let(?:'s| us) start with (?:a|an|the|some)\b|moving on|bear with me|give me (?:a|one) (?:second|sec|minute|moment)|one (?:second|sec|moment|minute)|hold on|hang on)\b/i;

/** Meeting logistics and small talk — a question mark, but not an interview question. */
const LOGISTICS =
  /\b(?:can|could|are|do) you (?:able to )?(?:hear (?:me|us)|see (?:me|us|my screen|the screen))\b|\bam i (?:audible|visible|clear)\b|\bis my (?:audio|voice|video|screen|mic)\b|\bare you (?:there|ready|still there|able to (?:hear|see))\b|\b(?:can|shall|should) (?:we|i) (?:start|begin|proceed|continue|move on|get started)(?: now| then)?$|\b(?:ready|good) to (?:start|begin|go)$|\bhow are you(?: doing| feeling)?(?: today)?$|\bhow(?:'s| is) (?:it going|your day|everything)\b|\bhow have you been\b|\bis (?:this|that|it|now) a good time\b|\b(?:can|could) you (?:share (?:your|the) screen|stop sharing|unmute|mute yourself|turn (?:on|off) (?:your|the) (?:camera|video|mic)|speak up)\b|\bdo you need (?:a|more|some) (?:time|minute|moment|break|water)\b|\bwould you like (?:a|some) (?:break|water|time)\b|\btake your time\b/i;

/** "…does that make sense?" / "right?" — a check-in, not an ask. */
const TAG_ONLY =
  /^(?:right|okay|ok|yeah|yes|no|correct|clear|fair|sure|really|is (?:that|this|it) (?:clear|okay|ok|fine|right|correct|fair)|does (?:that|this|it) make sense|make sense|makes sense|are you with me|you with me|got it|you know|you see|any questions(?: so far| till now| until now| before we (?:start|begin|move on|continue))?|sounds? good|all good|shall we|ready|isn't it|is it|don't you think|okay with (?:that|you)|with me so far)$/i;

/** Trailing words that cannot end a finished, unpunctuated sentence. */
const DANGLING_END =
  /\b(?:but|because|which|if|while|plus|versus|vs|such as|for example|let's say|you know|um|uh|er|i mean|as well as|rather than|instead of|against|among|until|whether|whose|should|would|could|their|our|my|his|her|every|it's|there's|that's)$/i;

/** Only question-stem words so far, no topic: "How would you", "Can you tell me about". */
const ASK_STEM_ONLY =
  /^(?:(?:what|which|who|where|when|why|how|can|could|would|will|do|does|did|is|are|was|were|have|has|had|should|shall|you|we|i|it|they|the|a|an|me|us|please|tell|explain|describe|about|to|of|your|this|that|there|any|some|kind|type|many|much)(?:\s+|$))+$/i;

/** Unpunctuated ask that stops on a verb still waiting for its object: "How do you handle". */
const OBJECTLESS_END =
  /\b(?:handle|manage|implement|explain|describe|define|compare|write|create|find|ensure|prevent|avoid|optimi[sz]e|deal with|choose|pick|prefer|debug|deploy|secure|improve|reduce|increase|solve|resolve|configure|prioriti[sz]e|when|whenever)$/i;

/** Noun-phrase asks: "Difference between var, let and const", "Any experience with Docker?". */
const NOUN_ASK_LEAD =
  /^(?:(?:the )?(?:difference|differences|comparison) between|(?:any |your )?(?:experience|thoughts|opinion|views?|take) (?:with|on|in|about)|(?:the )?(?:pros and cons|advantages and disadvantages|advantages|disadvantages|benefits|drawbacks|use cases?|examples?) of)\b/i;

/** Prepositions English routinely strands at the end of a real question. */
const STRANDABLE_PREPOSITION = /^(?:for|to|in|on|with|from|at|by|into|about|through)$/i;

/** Too vague to be the object of "Explain …" on its own. */
const VAGUE_OBJECT =
  /^(?:me|us|it|this|that|them|your|you|more|about|the|a|an|how|why|what|again|please|briefly|quickly|further)$/i;

type AskStrength = 0 | 1 | 2;

function askIn(sentence: string): { strength: AskStrength; logistics: boolean } {
  const endsWithQuestionMark = /\?\s*$/.test(sentence);
  const core = stripLeadIns(sentence);
  const bare = stripEndPunctuation(core);
  if (!bare) return { strength: 0, logistics: false };
  if (LOGISTICS.test(bare) || TAG_ONLY.test(bare)) return { strength: 0, logistics: true };

  const wordCount = wordsOf(bare).length;
  if (WH_LEAD.test(bare)) {
    // A lone "What?" / "Where?" is a reaction. "Why?" / "How?" is a follow-up ask.
    if (wordCount === 1) {
      return { strength: /^(?:why|how)$/i.test(bare) && endsWithQuestionMark ? 1 : 0, logistics: false };
    }
    const declarative =
      !endsWithQuestionMark &&
      (WH_DECLARATIVE.test(bare) || WHEN_WHERE_NEEDS_AUX.test(bare));
    if (!declarative) return { strength: 2, logistics: false };
  }
  if (AUX_LEAD.test(bare) && (endsWithQuestionMark || !AUX_DECLARATIVE.test(bare))) {
    return { strength: 2, logistics: false };
  }
  if (
    DIRECTIVE_LEAD.test(bare) ||
    DIRECTIVE_LEAD_AMBIGUOUS.test(bare) ||
    DATA_TASK_LEAD.test(bare) ||
    WRITE_QUERY_LEAD.test(bare)
  ) {
    return { strength: 2, logistics: false };
  }
  if (EMBEDDED_ASK.test(bare)) return { strength: 2, logistics: false };
  if (NOUN_ASK_LEAD.test(bare) && wordCount >= 4) return { strength: 1, logistics: false };
  // "The time complexity?" / "In Python?" — elliptical, but the speaker asked.
  if (endsWithQuestionMark && wordCount >= 2) return { strength: 1, logistics: false };
  return { strength: 0, logistics: false };
}

/**
 * The app's existing truncation check is deliberately strict (it guards the
 * live transcript). Two of its rules also catch finished questions, so here
 * they only lower confidence instead of blocking:
 *  - the short-stub rule ("Explain Python decorators" is 3 words);
 *  - a stranded preposition on a punctuated question ("What are you looking for?").
 */
function truncationOf(
  text: string,
  lastSentence: string,
  priorQuestion?: string | null,
): "hard" | "soft" | null {
  if (!isTruncatedQuestion(text)) return null;
  const bare = stripEndPunctuation(text);
  const words = wordsOf(bare);
  if (!words.length) return "hard";
  const lastWord = words[words.length - 1].toLowerCase();

  // A prefix defeats only the "^explain|describe|tell me…" stub rule; every
  // other rule looks at the tail. If it now passes, the stub rule alone fired.
  if (!isTruncatedQuestion(`so ${bare}`)) {
    const hasObject = words.length >= 2 && lastWord.length >= 3 && !VAGUE_OBJECT.test(lastWord);
    if (hasObject) return "soft";
    // "Explain that." / "Tell me more." right after an answer is a follow-up.
    if (priorQuestion && isFollowUpQuestion(text, priorQuestion)) return "soft";
    return "hard";
  }

  if (
    /\?\s*$/.test(text) &&
    words.length >= 4 &&
    STRANDABLE_PREPOSITION.test(lastWord) &&
    (WH_LEAD.test(stripLeadIns(lastSentence)) || AUX_LEAD.test(stripLeadIns(lastSentence)))
  ) {
    const probe = [...words.slice(0, -1), "things"].join(" ");
    if (!isTruncatedQuestion(probe)) return "soft";
  }
  return "hard";
}

/**
 * Is this transcript a finished interview question?
 *
 * Looks at sentence shape rather than a "?" or a keyword: who is being asked
 * to do what, whether the last sentence is an ask or just setup, and whether
 * the sentence is visibly unfinished.
 */
export function classifyUtterance(
  text: string,
  priorQuestion?: string | null,
): UtteranceVerdict {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (!trimmed || isWhisperHallucination(trimmed)) return { kind: "noise", reason: "empty" };
  if (ACK_ONLY.test(trimmed)) return { kind: "statement", reason: "acknowledgement" };
  const words = wordsOf(trimmed);
  // The shared noise filter drops every 2-word clip. Two kinds are real asks:
  // "Explain closures." and, right after an answer, "In Python." / "Without recursion."
  const shortDirective = words.length >= 2 && DIRECTIVE_LEAD.test(stripLeadIns(trimmed));
  const ellipticalFollowUp =
    Boolean(priorQuestion) &&
    words.length >= 2 &&
    words.length <= 4 &&
    /^(?:in|using|with|without|for)\s+\S+/i.test(stripLeadIns(trimmed)) &&
    isFollowUpQuestion(trimmed, priorQuestion);
  if (
    isNoiseTranscription(trimmed) &&
    !trimmed.includes("?") &&
    !shortDirective &&
    !ellipticalFollowUp
  ) {
    return { kind: "noise", reason: "filler" };
  }

  const sentences = splitSentences(trimmed);
  const last = sentences[sentences.length - 1] ?? trimmed;
  const hasEndPunctuation = /[.?!]\s*$/.test(trimmed);

  // Visibly unfinished: trailing comma / ellipsis / dash, or a hanging word.
  if (/(?:,|…|\.\.\.|-|–|—)\s*$/.test(trimmed)) {
    return { kind: "incomplete", reason: "trailing-off" };
  }
  if (!hasEndPunctuation && DANGLING_END.test(trimmed)) {
    return { kind: "incomplete", reason: "dangling-word" };
  }
  // "How would you" / "Can you tell me" — the ask has not said what it is about yet.
  if (!hasEndPunctuation && ASK_STEM_ONLY.test(stripLeadIns(last))) {
    return { kind: "incomplete", reason: "ask-stem" };
  }
  if (!hasEndPunctuation && OBJECTLESS_END.test(trimmed)) {
    return { kind: "incomplete", reason: "missing-object" };
  }
  const truncation = truncationOf(trimmed, last, priorQuestion);
  if (truncation === "hard") return { kind: "incomplete", reason: "cut-off" };

  const lastAsk = askIn(last);
  // An earlier ask still counts when at most two sentences of detail follow it.
  // Further back than that, the interviewer has moved on to explaining.
  const earlierAsk = sentences
    .slice(0, -1)
    .slice(-2)
    .map(askIn)
    .reduce<AskStrength>((best, item) => (item.strength > best ? item.strength : best), 0);
  const lastCore = stripLeadIns(last);

  if (lastAsk.strength > 0) {
    if (truncation === "soft") return { kind: "question", confidence: "low", reason: "short-ask" };
    if (lastAsk.strength === 2) {
      const complete = /\?\s*$/.test(last) || isCompleteSpokenQuestion(trimmed);
      return {
        kind: "question",
        confidence: complete ? "high" : "medium",
        reason: complete ? "ask" : "ask-unpunctuated",
      };
    }
    // A bare "Why?" / "How?" only means something right after an answer.
    if (words.length === 1 && !priorQuestion) return { kind: "statement", reason: "no-ask" };
    return {
      kind: "question",
      confidence: words.length <= 4 ? "low" : "medium",
      reason: "elliptical-ask",
    };
  }

  // No ask in the last sentence.
  if (lastAsk.logistics && earlierAsk === 0) return { kind: "statement", reason: "small-talk" };
  if (ACK_ONLY.test(last)) {
    // "How would you design X? Okay." — the ask is still the earlier sentence.
    return earlierAsk > 0
      ? { kind: "question", confidence: "medium", reason: "ask-then-ack" }
      : { kind: "statement", reason: "acknowledgement" };
  }
  if (SETUP_ANNOUNCE.test(lastCore) || !stripEndPunctuation(lastCore)) {
    return { kind: "incomplete", reason: "setup" };
  }

  if (earlierAsk > 0) {
    // "How would you design X? Now suppose the database goes down." — more is coming.
    if (SCENARIO_LEAD.test(lastCore)) return { kind: "incomplete", reason: "more-context" };
    // "How would you design X? It has ten million users."
    return { kind: "question", confidence: "medium", reason: "ask-then-detail" };
  }

  // Spoken SQL, DSA, behavioral, and other-round tasks. Same text Ctrl+Enter
  // sends — a question mark or "how would you" is not required.
  // The verb has to start the sentence or follow a comma, so narration like
  // "and build the images" is not treated as a task.
  const spokenTask =
    /(?:^|[.?!]\s+|,\s+)(?:please\s+)?(?:write|implement|return|find|retrieve|fetch|select|detect|compute|calculate|solve|reverse)\s+(?:a|an|the|all|me|us|query|queries|code|function|program|method|class|sql|employees?|customers?|users?|numbers?|indices|index)\b/i.test(
      trimmed,
    );
  if (
    words.length >= 6 &&
    spokenTask &&
    !isLikelyCandidateSpeech(trimmed) &&
    !SETUP_ANNOUNCE.test(trimmed)
  ) {
    return { kind: "question", confidence: "medium", reason: "spoken-task" };
  }

  // "In Python." / "Without extra space." right after an answer.
  if (ellipticalFollowUp) {
    return { kind: "question", confidence: "low", reason: "elliptical-follow-up" };
  }

  if (truncation === "soft") return { kind: "incomplete", reason: "cut-off" };
  const opensWithScenario = SCENARIO_LEAD.test(stripLeadIns(sentences[0] ?? trimmed));
  if (SCENARIO_LEAD.test(lastCore) || opensWithScenario) {
    return { kind: "incomplete", reason: "scenario-no-ask" };
  }
  return { kind: "statement", reason: "no-ask" };
}

/* -------------------------------------------------------------------------- */
/* Duplicate detection                                                        */
/* -------------------------------------------------------------------------- */

/** Lowercase, no punctuation — punctuation-only STT revisions compare equal. */
export function utteranceKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+#\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Function words, politeness, and "ask" verbs — they do not change what is asked. */
const SIGNATURE_STOP_WORDS = new Set(
  "a an the of in on to for with from and or but is are was were be been being do does did can could would will should shall may might you your yours me my mine i we us our it its this that these those please kindly tell explain describe about what whats so okay ok well now just give show walk through talk let lets know like want need have has had some any also then there here at by as if into than them they their s t re ve ll d m briefly quickly".split(
    " ",
  ),
);

/** Content words of a question: what it is about, independent of phrasing. */
export function contentSignature(text: string): string[] {
  const seen = new Set<string>();
  for (const raw of utteranceKey(text).split(" ")) {
    if (!raw || SIGNATURE_STOP_WORDS.has(raw)) continue;
    const token = raw.length > 3 && raw.endsWith("s") && !raw.endsWith("ss") ? raw.slice(0, -1) : raw;
    seen.add(token);
  }
  return [...seen].sort();
}

export type AnsweredQuestion = { key: string; signature: string[]; at: number };

/**
 * A re-heard or re-worded copy of the question that was just answered.
 * "Explain Python decorators" → "Can you explain Python decorators?" adds no
 * content, so it is the same ask. A real follow-up ("…with an example?",
 * "Why use Python decorators?") adds a content word and is not a duplicate.
 * Only one of several guards — see `stepAutoAnswer`.
 */
export function isDuplicateAsk(
  candidate: string,
  last: AnsweredQuestion | null,
  now: number,
  windowMs: number = AUTO_ANSWER_TUNING.duplicateWindowMs,
): boolean {
  if (!last || now - last.at > windowMs) return false;
  const key = utteranceKey(candidate);
  if (!key) return false;
  if (key === last.key) return true;
  const signature = contentSignature(candidate);
  if (!signature.length || !last.signature.length) return false;
  const added = signature.filter((word) => !last.signature.includes(word));
  if (added.length > 0) return false;
  return signature.length >= Math.max(1, Math.ceil(last.signature.length * 0.5));
}

/**
 * The open draft is still the question that was just answered (same words, a
 * re-wording, or that question plus a late clause). A different ask is not.
 */
function isAnsweredEcho(text: string, last: AnsweredQuestion | null): boolean {
  if (!last) return false;
  const key = utteranceKey(text);
  if (!key) return true;
  if (key === last.key || key.startsWith(`${last.key} `)) return true;
  return isDuplicateAsk(text, last, last.at);
}

/* -------------------------------------------------------------------------- */
/* Endpoint + request state machine                                           */
/* -------------------------------------------------------------------------- */

export type AutoAnswerHold = "screenshot" | "limit" | "typing";

export type AutoAnswerSnapshot = {
  now: number;
  /** Toggle on, interview running, audio not paused. */
  enabled: boolean;
  /** The open voice draft Ctrl+Enter would answer right now. */
  draftId: string | null;
  draftText: string;
  /** Audio VAD: interviewer is talking. */
  speaking: boolean;
  /** Speech-to-text request in flight. */
  transcribing: boolean;
  /** Any answer request (manual or automatic) is running. */
  analyzing: boolean;
  /** Another workflow owns the next answer — do not fire. */
  hold: AutoAnswerHold | null;
  /** Most recent answered question (follow-up detection). */
  priorQuestion: string | null;
};

export type AutoAnswerInFlight = {
  draftId: string;
  question: string;
  startedAt: number;
  /** First tokens seen / last time the answer grew. */
  lastProgressAt: number | null;
};

export type AutoAnswerState = {
  enabled: boolean;
  draftId: string | null;
  draftKey: string;
  textChangedAt: number;
  lastSpeechAt: number;
  /** Draft that was already on screen when Auto Answer was switched on. */
  baseline: { id: string; key: string } | null;
  /** Drafts that already produced a request (manual or automatic). */
  consumedIds: string[];
  /** Question text whose automatic attempt failed — never auto-retried. */
  failedKeys: string[];
  /** Question text judged to be a copy of an answered question. */
  duplicateKeys: string[];
  lastAnswer: AnsweredQuestion | null;
  /** New interviewer speech has been heard since the last answer started. */
  speechSinceAnswer: boolean;
  inFlight: AutoAnswerInFlight | null;
  consecutiveFailures: number;
  cooldownUntil: number;
  notice: { status: "ready" | "error"; detail: string | null; until: number } | null;
  status: AutoAnswerStatus;
  detail: string | null;
};

export type AutoAnswerFire = {
  draftId: string;
  question: string;
  confidence: QuestionConfidence;
};

export function createAutoAnswerState(): AutoAnswerState {
  return {
    enabled: false,
    draftId: null,
    draftKey: "",
    textChangedAt: 0,
    lastSpeechAt: 0,
    baseline: null,
    consumedIds: [],
    failedKeys: [],
    duplicateKeys: [],
    lastAnswer: null,
    speechSinceAnswer: true,
    inFlight: null,
    consecutiveFailures: 0,
    cooldownUntil: 0,
    notice: null,
    status: "paused",
    detail: null,
  };
}

function remember(list: string[], value: string, cap = 24): string[] {
  if (!value || list.includes(value)) return list;
  return [...list, value].slice(-cap);
}

export function settleMsFor(confidence: QuestionConfidence, wordCount: number): number {
  return (
    AUTO_ANSWER_TUNING.settleMs[confidence] +
    (wordCount >= AUTO_ANSWER_TUNING.longQuestionWords ? AUTO_ANSWER_TUNING.longQuestionExtraMs : 0)
  );
}

function idleStatus(snap: AutoAnswerSnapshot): AutoAnswerStatus {
  if (snap.speaking) return "listening";
  if (snap.transcribing) return "transcribing";
  // A manual (Ctrl+Enter / screenshot) answer is streaming.
  if (snap.analyzing) return "generating";
  return "listening";
}

/** Short text shown after the status label. Kept brief: it sits in the overlay header. */
export const AUTO_ANSWER_DETAIL = {
  waiting: "Waiting for the rest",
  retry: "Ctrl+Enter to retry",
  timedOut: "Timed out · Ctrl+Enter to retry",
  cooldown: "Paused after errors · use Ctrl+Enter",
  holdScreenshot: "Screenshot held · Ctrl+Enter",
  holdTyping: "Typed question · Ctrl+Enter",
  holdLimit: "Free limit reached",
  audioPaused: "Audio paused",
  captureStopped: "Audio capture stopped",
  transcription: "Transcription failed",
} as const;

const HOLD_DETAIL: Record<AutoAnswerHold, string> = {
  screenshot: AUTO_ANSWER_DETAIL.holdScreenshot,
  limit: AUTO_ANSWER_DETAIL.holdLimit,
  typing: AUTO_ANSWER_DETAIL.holdTyping,
};

/**
 * One evaluation of the live draft. Returns the next state and, at most once
 * per draft, a `fire` telling the session to answer it.
 */
export function stepAutoAnswer(
  state: AutoAnswerState,
  snap: AutoAnswerSnapshot,
): { state: AutoAnswerState; fire: AutoAnswerFire | null } {
  const { now } = snap;
  const next: AutoAnswerState = { ...state };
  const key = utteranceKey(snap.draftText);

  if (snap.speaking) {
    next.lastSpeechAt = now;
    if (!next.lastAnswer || now - next.lastAnswer.at >= AUTO_ANSWER_TUNING.echoGuardMs) {
      next.speechSinceAnswer = true;
    }
  }
  if (next.notice && now >= next.notice.until) next.notice = null;
  // "Answer ready" yields to live status as soon as the interviewer talks again.
  if (next.notice?.status === "ready" && snap.speaking) next.notice = null;

  if (!snap.enabled) {
    // Switched off (or paused). A request that is already running is left alone.
    next.enabled = false;
    next.draftId = null;
    next.draftKey = "";
    next.baseline = null;
    next.status = next.inFlight ? "generating" : "paused";
    next.detail = null;
    return { state: next, fire: null };
  }

  if (!state.enabled) {
    // Switched on mid-interview: what is already on screen stays manual.
    // Only speech from now on is answered automatically.
    next.enabled = true;
    next.baseline = snap.draftId && key ? { id: snap.draftId, key } : null;
    next.draftId = snap.draftId;
    next.draftKey = key;
    next.textChangedAt = now;
  } else if (snap.draftId !== next.draftId || key !== next.draftKey) {
    next.draftId = snap.draftId;
    next.draftKey = key;
    next.textChangedAt = now;
  }
  if (next.baseline && (snap.draftId !== next.baseline.id || key !== next.baseline.key)) {
    next.baseline = null;
  }

  // After Ctrl+Enter, speechSinceAnswer is false so a late transcript of that
  // question is not sent again. The next ask often lands as finished text once
  // the speaker has already stopped (Auto Answer was off, so no tick saw the
  // VAD). That text is a new question — arm it. The line already on screen when
  // the toggle turned on stays the baseline and is not armed.
  const pastEcho =
    !next.lastAnswer || now - next.lastAnswer.at >= AUTO_ANSWER_TUNING.echoGuardMs;
  if (
    pastEcho &&
    !next.speechSinceAnswer &&
    next.lastAnswer &&
    snap.draftId &&
    key &&
    !next.baseline &&
    !isAnsweredEcho(snap.draftText, next.lastAnswer)
  ) {
    next.speechSinceAnswer = true;
    if (!snap.speaking && next.lastSpeechAt === 0) next.lastSpeechAt = now;
  }

  if (next.inFlight) {
    next.status = "generating";
    next.detail = null;
    return { state: next, fire: null };
  }

  const settle = (status: AutoAnswerStatus, detail: string | null = null) => {
    if (next.notice) {
      next.status = next.notice.status;
      next.detail = next.notice.detail;
    } else {
      next.status = status;
      next.detail = detail;
    }
    return { state: next, fire: null };
  };

  if (!snap.draftId || !key) return settle(idleStatus(snap));
  // The id was consumed for the question that was answered. A later, different
  // ask on that same live row (the draft was reused) is still eligible.
  if (
    next.consumedIds.includes(snap.draftId) &&
    (!next.lastAnswer || isAnsweredEcho(snap.draftText, next.lastAnswer))
  ) {
    return settle(idleStatus(snap));
  }
  if (next.baseline) return settle(idleStatus(snap));

  const verdict = classifyUtterance(snap.draftText, snap.priorQuestion);
  const quietStatus: AutoAnswerStatus = snap.speaking
    ? "listening"
    : snap.transcribing
      ? "transcribing"
      : "detecting";

  if (verdict.kind === "noise" || verdict.kind === "statement") return settle(idleStatus(snap));
  if (verdict.kind === "incomplete") {
    return settle(quietStatus, AUTO_ANSWER_DETAIL.waiting);
  }

  const confidence = verdict.confidence ?? "low";

  if (next.failedKeys.includes(key)) {
    return settle(idleStatus(snap), AUTO_ANSWER_DETAIL.retry);
  }
  if (now < next.cooldownUntil) {
    return settle(idleStatus(snap), AUTO_ANSWER_DETAIL.cooldown);
  }
  if (snap.hold) return settle(idleStatus(snap), HOLD_DETAIL[snap.hold]);

  // Text that shows up with no new speech since the last answer is a late
  // transcript of the question that was just answered. A repeat the interviewer
  // actually speaks again is new speech — same wording still gets answered.
  if (!next.speechSinceAnswer) {
    return settle(idleStatus(snap));
  }

  // Endpoint: the interviewer has stopped, STT has caught up, and the text on
  // screen is the same finished line Ctrl+Enter would send. Never fire while
  // they are still talking or the transcript is still changing — a shorter
  // partial makes the server build a different prompt.
  const required = settleMsFor(confidence, wordsOf(snap.draftText).length);
  const silentFor = now - next.lastSpeechAt;
  const stableFor = now - next.textChangedAt;
  const quiet = !snap.speaking && silentFor >= required;
  const ready =
    quiet &&
    stableFor >= AUTO_ANSWER_TUNING.stableMs &&
    (!snap.transcribing || stableFor >= AUTO_ANSWER_TUNING.transcribeStallMs);
  if (!ready) return settle(quietStatus);

  // One request at a time: never cut off an answer that is still streaming.
  if (snap.analyzing) return settle("generating");

  next.consumedIds = remember(next.consumedIds, snap.draftId);
  next.inFlight = {
    draftId: snap.draftId,
    question: snap.draftText.trim(),
    startedAt: now,
    lastProgressAt: null,
  };
  next.notice = null;
  next.status = "generating";
  next.detail = null;
  return {
    state: next,
    fire: { draftId: snap.draftId, question: snap.draftText.trim(), confidence },
  };
}

/**
 * Any voice answer started (Ctrl+Enter or automatic). Cancels whatever the
 * detector was waiting on and records the question for duplicate checks.
 */
export function noteVoiceAnswered(
  state: AutoAnswerState,
  input: { draftId: string | null; question: string; now: number },
): AutoAnswerState {
  return {
    ...state,
    consumedIds: input.draftId ? remember(state.consumedIds, input.draftId) : state.consumedIds,
    lastAnswer: {
      key: utteranceKey(input.question),
      signature: contentSignature(input.question),
      at: input.now,
    },
    speechSinceAnswer: false,
    draftId: null,
    draftKey: "",
    baseline: null,
  };
}

/** The automatic answer is streaming (or just grew). */
export function noteAutoProgress(state: AutoAnswerState, now: number): AutoAnswerState {
  if (!state.inFlight) return state;
  return { ...state, inFlight: { ...state.inFlight, lastProgressAt: now } };
}

export type AutoAnswerOutcome =
  | { kind: "success" }
  /** Pipeline declined it (already answered). Not an error. */
  | { kind: "rejected" }
  /** Replaced or cleared by the user (Ctrl+G, another solve, Stop). */
  | { kind: "superseded" }
  | { kind: "error"; message: string }
  | { kind: "timeout" };

export function noteAutoOutcome(
  state: AutoAnswerState,
  outcome: AutoAnswerOutcome,
  now: number,
): AutoAnswerState {
  const inFlight = state.inFlight;
  if (!inFlight) return state;
  const next: AutoAnswerState = { ...state, inFlight: null };
  const key = utteranceKey(inFlight.question);

  if (outcome.kind === "success") {
    next.consecutiveFailures = 0;
    next.notice = { status: "ready", detail: null, until: now + AUTO_ANSWER_TUNING.readyChipMs };
    return next;
  }
  if (outcome.kind === "rejected") {
    next.duplicateKeys = remember(next.duplicateKeys, key);
    return next;
  }
  if (outcome.kind === "superseded") return next;

  // Error / timeout: no automatic retry for this question. Ctrl+Enter still works.
  next.failedKeys = remember(next.failedKeys, key);
  next.consecutiveFailures = state.consecutiveFailures + 1;
  if (next.consecutiveFailures >= AUTO_ANSWER_TUNING.maxConsecutiveFailures) {
    next.cooldownUntil = now + AUTO_ANSWER_TUNING.cooldownMs;
    next.consecutiveFailures = 0;
  }
  next.notice = {
    status: "error",
    detail: outcome.kind === "timeout" ? AUTO_ANSWER_DETAIL.timedOut : AUTO_ANSWER_DETAIL.retry,
    until: now + AUTO_ANSWER_TUNING.errorChipMs,
  };
  return next;
}

/** Which timeout (if any) the running automatic request has hit. */
export function autoAnswerTimeout(
  state: AutoAnswerState,
  now: number,
  started: boolean,
): "launch" | "stall" | null {
  const inFlight = state.inFlight;
  if (!inFlight) return null;
  if (!started) {
    return now - inFlight.startedAt >= AUTO_ANSWER_TUNING.launchTimeoutMs ? "launch" : null;
  }
  const since = inFlight.lastProgressAt ?? inFlight.startedAt;
  return now - since >= AUTO_ANSWER_TUNING.stallTimeoutMs ? "stall" : null;
}

export const AUTO_ANSWER_STATUS_LABEL: Record<AutoAnswerStatus, string> = {
  listening: "Listening",
  transcribing: "Transcribing",
  detecting: "Detecting question",
  generating: "Generating answer",
  ready: "Answer ready",
  error: "Error",
  paused: "Paused",
};

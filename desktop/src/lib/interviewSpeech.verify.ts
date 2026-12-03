/**
 * Follow-up / conversation-context gates for screenshot → audio turns.
 * Run: npx tsx src/lib/interviewSpeech.verify.ts
 */
import {
  isBareInterviewerAck,
  isCompleteSpokenQuestion,
  isConstraintAnswerTail,
  isFollowUpQuestion,
  isIncompleteCodingPrompt,
  isIncompleteDifferenceQuestion,
  isInterviewerProceedReply,
  isNewIndependentQuestion,
  isQuestionExtension,
  isSameSpokenQuestion,
  isNoiseTranscription,
  isSplitQuestionTail,
  isSubstantialQuestion,
  isTruncatedQuestion,
  isUtteranceContinuation,
  looksLikeInterviewerConstraintSpeech,
  looksLikeStandaloneCodingProblem,
  looksLikeStandaloneDesignProblem,
  mergeUtterance,
  stitchTailPreview,
  buildThreadConversationContext,
  shouldAttachConversationContext,
  shouldContinueLastThread,
} from "./interviewSpeech";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const TWO_SUM =
  "Given an array of integers nums and an integer target, return indices of the two numbers that add up to target.";

assert(
  isFollowUpQuestion("What's the time complexity?", TWO_SUM),
  "time complexity after coding screenshot is a follow-up",
);
assert(
  isFollowUpQuestion("Can you optimize it?", TWO_SUM),
  "optimize it after coding screenshot is a follow-up",
);
assert(
  isFollowUpQuestion("Why this approach?", TWO_SUM),
  "why this after coding screenshot is a follow-up",
);
assert(
  isFollowUpQuestion("Now write the code", TWO_SUM),
  "now write the code is a follow-up",
);

assert(
  !isFollowUpQuestion("How does React work?", TWO_SUM),
  "new spoken topic is not a follow-up to the screenshot",
);
assert(
  !isFollowUpQuestion("Tell me about yourself", TWO_SUM),
  "HR question is not a follow-up to the screenshot",
);
assert(
  !isFollowUpQuestion("What is polymorphism?", TWO_SUM),
  "new CS question is not a follow-up to the screenshot",
);
assert(
  !isFollowUpQuestion("Design a URL shortener", TWO_SUM),
  "new system-design ask is not a follow-up to the screenshot",
);

assert(
  shouldAttachConversationContext({
    questionText: "What's the time complexity?",
    priorQuestion: TWO_SUM,
  }),
  "follow-up audio may reuse screenshot Q&A",
);
assert(
  !shouldAttachConversationContext({
    questionText: "How does garbage collection work?",
    priorQuestion: TWO_SUM,
  }),
  "independent audio must not reuse screenshot Q&A",
);
assert(
  !shouldAttachConversationContext({
    questionText: "",
    priorQuestion: TWO_SUM,
  }),
  "screenshot-only solve must not attach prior Q&A",
);
assert(
  !shouldAttachConversationContext({
    questionText: "How does React work?",
    priorQuestion: "",
  }),
  "no prior question → no conversation context",
);

assert(
  shouldContinueLastThread({
    newQuestion: "using a set",
    priorQuestion: TWO_SUM,
    lastSolveHadScreen: true,
  }),
  "after combine, short follow-up holds the last question",
);
assert(
  shouldContinueLastThread({
    newQuestion: "What's the time complexity?",
    priorQuestion: TWO_SUM,
    lastSolveHadScreen: true,
  }),
  "after combine, explicit follow-up holds the last question",
);
assert(
  !shouldContinueLastThread({
    newQuestion: "Tell me about yourself",
    priorQuestion: TWO_SUM,
    lastSolveHadScreen: true,
  }),
  "after combine, a new independent ask flushes the last question",
);

const TWO_SUM_SPOKEN =
  "Given an array of integers and a target return the indices of two numbers whose sum equals the target.";
const DUPLICATE_TX =
  "Suppose you're processing transactions. You receive a list of transaction IDs that can appear more than once. Identify whether there is any duplicate. How would you approach this?";
const INDEXES_Q = "When would you add a database index and what trade-offs do you consider?";

assert(looksLikeStandaloneCodingProblem(TWO_SUM_SPOKEN), "two sum statement detected");
assert(looksLikeStandaloneCodingProblem(DUPLICATE_TX), "duplicate transaction narrative detected");
assert(
  looksLikeStandaloneDesignProblem("Design a URL shortener at global scale"),
  "HLD prompt detected",
);
assert(
  !isFollowUpQuestion("Design a URL shortener at global scale", INDEXES_Q),
  "new HLD is not follow-up to indexes",
);
assert(
  !isFollowUpQuestion(TWO_SUM_SPOKEN, INDEXES_Q),
  "new two sum is not a follow-up to indexes Q",
);
assert(isNewIndependentQuestion(TWO_SUM_SPOKEN, INDEXES_Q), "two sum flushes indexes thread");
assert(
  !shouldAttachConversationContext({
    questionText: TWO_SUM_SPOKEN,
    priorQuestion: INDEXES_Q,
    lastSolveHadScreen: true,
  }),
  "do not attach indexes Q&A to a new coding problem",
);
assert(
  !isNewIndependentQuestion("using a set", TWO_SUM),
  "using a set is not a new independent question",
);
assert(
  isNewIndependentQuestion("How does React work?", TWO_SUM),
  "How does React work is a new independent question",
);
assert(
  shouldContinueLastThread({
    newQuestion: "using a set",
    priorQuestion: TWO_SUM,
    lastSolveHadScreen: false,
  }),
  "voice-only elliptical DSA follow-up stays on thread",
);
assert(
  shouldContinueLastThread({
    newQuestion: "yes go ahead",
    priorQuestion: TWO_SUM,
    lastSolveHadScreen: false,
  }),
  "voice-only proceed stays on DSA thread",
);
assert(!isNoiseTranscription("Yes"), "yes is not STT noise");
assert(isSubstantialQuestion("Yes"), "yes is substantial for DSA proceed");
assert(isInterviewerProceedReply("yeah"), "yeah is proceed reply");
assert(isBareInterviewerAck("Yes"), "lone yes is bare ack");
assert(isBareInterviewerAck("ok"), "lone ok is bare ack");
assert(!isBareInterviewerAck("yes go ahead"), "yes go ahead is explicit proceed");
assert(!isCompleteSpokenQuestion("Yes"), "lone yes must not flush as complete question");

const CONSTRAINT_TAIL =
  "N is up to 100000 K is between 1 and N and values can be negative. Assume valid input.";
assert(looksLikeInterviewerConstraintSpeech(CONSTRAINT_TAIL), "constraint tail detected");
assert(isConstraintAnswerTail(CONSTRAINT_TAIL), "constraint answer tail");
assert(
  isUtteranceContinuation("Yes", CONSTRAINT_TAIL),
  "yes + constraint facts continue same utterance",
);
const MERGED_ACK_CONSTRAINT = mergeUtterance("Yes", CONSTRAINT_TAIL);
assert(MERGED_ACK_CONSTRAINT.toLowerCase().includes("100000"), "merged ack + constraints");
assert(isCompleteSpokenQuestion(MERGED_ACK_CONSTRAINT), "merged clarify answer is complete");

const TTS_TAIL =
  "You are given an integer array. I want you to find the largest element in the array. For example, if the array is 3, 7, 2, 9. Five, the answer should be. Please explain your approach";
const TTS_FULL = `${TTS_TAIL} first and then write the code`;

assert(isTruncatedQuestion(TTS_TAIL), "STT ending at approach is truncated");
assert(!isTruncatedQuestion(TTS_FULL), "full coding prompt with write the code is not truncated");

const PYTHON_TYPES_CUT =
  "What are the key differences between a list, tuple, set?";
const PYTHON_TYPES_FULL =
  "What are the key differences between a list, tuple, set, and dictionary in Python?";
assert(isTruncatedQuestion(PYTHON_TYPES_CUT), "list/tuple/set without dictionary is truncated");
assert(!isTruncatedQuestion(PYTHON_TYPES_FULL), "full python types comparison is not truncated");
assert(!isCompleteSpokenQuestion(PYTHON_TYPES_CUT), "cut comparison must not flush as complete");
assert(isCompleteSpokenQuestion(PYTHON_TYPES_FULL), "full comparison is complete");
assert(isIncompleteCodingPrompt(TTS_TAIL), "incomplete coding prompt detected");
assert(!isIncompleteCodingPrompt(TTS_FULL), "complete coding prompt passes");

assert(
  isUtteranceContinuation(TTS_TAIL, "first and then write the code"),
  "tail clause merges after approach",
);
assert(
  mergeUtterance(TTS_TAIL, "first and then write the code").includes("write the code"),
  "merge keeps write the code",
);

const ASYNC_HEAD = "What is the difference between async await?";
const ASYNC_TAIL = "and regular synchronous code in Python.";
const ASYNC_FULL = mergeUtterance(ASYNC_HEAD, ASYNC_TAIL);

assert(isSplitQuestionTail(ASYNC_TAIL), "detect VAD tail clip");
assert(!isSplitQuestionTail(ASYNC_HEAD), "head is not a tail clip");
assert(isIncompleteDifferenceQuestion(ASYNC_HEAD), "async await head missing second compare side");
assert(!isIncompleteDifferenceQuestion(ASYNC_FULL), "merged async/sync question is complete");
assert(isTruncatedQuestion(ASYNC_HEAD), "partial difference ask is truncated");
assert(!isCompleteSpokenQuestion(ASYNC_HEAD), "do not treat async await head as complete");
assert(isCompleteSpokenQuestion(ASYNC_FULL), "merged async/sync ask is complete");
assert(
  isQuestionExtension(ASYNC_HEAD, ASYNC_FULL),
  "longer completion of the same difference question is an extension",
);
assert(
  isQuestionExtension(PYTHON_TYPES_CUT, PYTHON_TYPES_FULL),
  "python types comparison grows into the full ask",
);

const LISTS =
  "What is the difference between Python lists and tuple?";
const ABSTRACT =
  "What is the difference between an abstract class and an interface?";
assert(
  !isQuestionExtension(LISTS, ABSTRACT),
  "two difference questions are not the same ask growing",
);
assert(
  !isSameSpokenQuestion(ABSTRACT, LISTS),
  "abstract class vs interface is not the lists question",
);
assert(
  !isSameSpokenQuestion("What is the difference between", LISTS),
  "shared opener is not the previous question",
);
assert(isNewIndependentQuestion(ABSTRACT, LISTS), "next difference question starts a new ask");
assert(
  isUtteranceContinuation(ASYNC_HEAD, ASYNC_TAIL),
  "tail continues difference question head",
);
assert(
  mergeUtterance(ASYNC_HEAD, ASYNC_TAIL).includes("async await") &&
    mergeUtterance(ASYNC_HEAD, ASYNC_TAIL).includes("synchronous"),
  "merge keeps both sides of comparison",
);

const TAIL_HEAD =
  "Design a URL shortener. Users create a short link and";
const TAIL_NEXT =
  "create a short link and the service redirects back to the original URL. How would you design it?";
const stitched = stitchTailPreview(TAIL_HEAD, TAIL_NEXT);
assert(
  stitched?.startsWith("Design a URL shortener") && stitched.includes("original URL"),
  "sliding-window tail keeps the start of the question",
);
assert(
  stitchTailPreview(TAIL_HEAD, "What is a binary search tree?") === null,
  "unrelated tail does not get concatenated onto the question",
);
assert(
  stitchTailPreview(TAIL_HEAD, "Users create a short link") === TAIL_HEAD,
  "tail already inside the draft does not shrink it",
);

// Thread chain: same-topic follow-ups keep the original question; topic breaks stop the walk.
const threadCtx = buildThreadConversationContext([
  { question: "What is the time complexity?", answer: "Linear time with a hash map." },
  { question: "Can you optimize it?", answer: "Use a hash map for one pass." },
  { question: TWO_SUM, answer: "Clarify index base first." },
  { question: "Tell me about yourself", answer: "Backend engineer intro." },
]);
assert(threadCtx, "thread context built");
assert((threadCtx.match(/^Q:/gm) ?? []).length === 3, "thread chain caps/walks 3 same-thread pairs");
assert(threadCtx.indexOf(TWO_SUM) < threadCtx.indexOf("Can you optimize it?"), "thread renders oldest first (original kept)");
assert(!threadCtx.includes("Tell me about yourself"), "thread stops at topic break");
assert(/AI-generated answers/.test(threadCtx), "thread marks A as generated, not candidate speech");
assert(!buildThreadConversationContext([]), "empty thread → undefined");
const breakCtx = buildThreadConversationContext([
  { question: "Can you optimize it?", answer: "Use a hash map for one pass." },
  { question: TWO_SUM, answer: "Clarify index base first." },
  { question: "Tell me about yourself", answer: "Backend engineer intro." },
]);
assert(breakCtx && (breakCtx.match(/^Q:/gm) ?? []).length === 2, "topic break stops walk before cap");
assert(breakCtx && !breakCtx.includes("Tell me about yourself"), "broken topic excluded");

console.log("interviewSpeech.verify: all checks passed");

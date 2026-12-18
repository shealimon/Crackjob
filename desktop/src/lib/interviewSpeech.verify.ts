/**
 * Follow-up / conversation-context gates for screenshot → audio turns.
 * Run: npx tsx src/lib/interviewSpeech.verify.ts
 */
import { createDraftRefs, ingestSpeechDraft } from "./utteranceDraft";
import {
  isBareInterviewerAck,
  isCompleteSpokenQuestion,
  isConstraintAnswerTail,
  isFollowUpQuestion,
  isIncompleteCodingPrompt,
  isIncompleteDifferenceQuestion,
  isIncompleteNumericComparator,
  isDanglingComparatorPhrase,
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
  reconcileSttFragments,
  cleanSttDraft,
  isSttPhraseRevision,
  isIncompleteBetweenRange,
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

const PROJECT_CUT =
  "Tell me about the most complex project you are currently working on. What was your role, and what";
const PROJECT_FULL =
  "Tell me about the most complex project you are currently working on. What was your role and what problems did you personally solve.";
assert(isTruncatedQuestion(PROJECT_CUT), "role and what is still mid-question");
assert(!isTruncatedQuestion(PROJECT_FULL), "full project question is not truncated");
assert(!isCompleteSpokenQuestion(PROJECT_CUT), "cut project ask must not flush as complete");
assert(
  isUtteranceContinuation(PROJECT_CUT, "problems did you personally solve."),
  "problems clause continues the project question",
);
assert(
  mergeUtterance(PROJECT_CUT, "problems did you personally solve.")
    .toLowerCase()
    .includes("personally solve"),
  "merged project question keeps the ending",
);

assert(isTruncatedQuestion(TTS_TAIL), "STT ending at approach is truncated");
assert(!isTruncatedQuestion(TTS_FULL), "full coding prompt with write the code is not truncated");

const SQL_SALARY_DANGLING =
  "Write a query to retrieve all employees whose salary is greater than";
const SQL_SALARY_CUT =
  "Write a query to retrieve all employees whose salary is greater than 50";
const SQL_SALARY_FULL =
  "Write a query to retrieve all employees whose salary is greater than 50000";
assert(isDanglingComparatorPhrase(SQL_SALARY_DANGLING), "comparator without threshold");
assert(isTruncatedQuestion(SQL_SALARY_DANGLING), "dangling comparator is truncated");
assert(!isCompleteSpokenQuestion(SQL_SALARY_DANGLING), "do not flush before threshold");
assert(
  isUtteranceContinuation(SQL_SALARY_DANGLING, "50000"),
  "threshold digits continue dangling comparator",
);
assert(
  mergeUtterance(SQL_SALARY_DANGLING, "50000").includes("50000"),
  "merge keeps salary threshold",
);
assert(isIncompleteNumericComparator(SQL_SALARY_CUT), "salary threshold 50 is incomplete");
assert(!isIncompleteNumericComparator(SQL_SALARY_FULL), "full salary threshold is complete");
assert(isTruncatedQuestion(SQL_SALARY_CUT), "cut salary comparator is truncated");
assert(!isTruncatedQuestion(SQL_SALARY_FULL), "full salary ask is not truncated");
assert(!isCompleteSpokenQuestion(SQL_SALARY_CUT), "do not flush salary ask at 50");
assert(isCompleteSpokenQuestion(SQL_SALARY_FULL), "full salary sql ask is complete");
assert(
  isQuestionExtension(SQL_SALARY_CUT, SQL_SALARY_FULL),
  "50 → 50000 is same ask extension",
);

const NTH_CUT = "Find the nth highest salary without";
const NTH_FULL = "Find the Nth highest salary without using LIMIT";
assert(isTruncatedQuestion(NTH_CUT), "hanging 'without' is not a finished question");
assert(!isTruncatedQuestion(NTH_FULL), "full nth-salary ask is complete");
assert(isQuestionExtension(NTH_CUT, NTH_FULL), "using LIMIT continues the same ask");

const SALARY_REV1 = "Retrieve employees whose salary is between 40000";
const SALARY_REV2 = "Retrieve employees whose salary is between 40070";
const SALARY_RANGE_FULL =
  "Retrieve employees whose salary is between 40000 and 70000";
assert(isSttPhraseRevision(SALARY_REV1, SALARY_REV2), "detect full-phrase STT rewrite");
assert(
  reconcileSttFragments(SALARY_REV1, SALARY_REV2) === SALARY_REV2,
  "rewrite replaces instead of duplicating",
);
assert(
  !reconcileSttFragments(SALARY_REV1, SALARY_REV2).includes("40000 Retrieve"),
  "no duplicated question opener",
);
assert(isIncompleteBetweenRange(SALARY_REV1), "between X without and Y is incomplete");
assert(!isIncompleteBetweenRange(SALARY_RANGE_FULL), "full between range is complete");
assert(
  reconcileSttFragments(SALARY_REV2, "and 70000").includes("70000"),
  "upper bound appends to range",
);

const SALARY_GARBLED =
  "Retrieve employees whose salary is between 40,000 and 70,000 Retrieve employees whose salary is between 40070 thousand. Write query in or Write query in Oracle.";
const SALARY_CLEAN = cleanSttDraft(SALARY_GARBLED);
assert((SALARY_CLEAN.match(/Retrieve employees/gi) || []).length === 1, "one salary sentence");
assert(SALARY_CLEAN.includes("70,000") || SALARY_CLEAN.includes("70000"), "keeps upper salary bound");
assert(!SALARY_CLEAN.includes("40070"), "drops thousand mishear");
assert(/write query in oracle/i.test(SALARY_CLEAN), "keeps oracle clause");
assert(!/\bin or\b/i.test(SALARY_CLEAN), "drops cut-off 'in or'");
assert(
  (SALARY_CLEAN.match(/Write query/gi) || []).length === 1,
  "one write-query clause",
);
assert(
  cleanSttDraft(
    "Retrieve employees whose salary Retrieve employees whose salary is between 40,000 and 70,000.",
  ) === "Retrieve employees whose salary is between 40,000 and 70,000.",
  "repeated opening words collapse to one question",
);
assert(
  !cleanSttDraft("What is Python What is Python?").match(/what is python what is python/i),
  "short question is not pasted twice",
);
const TWO_DIFFERENCES =
  "What is the difference between lists and tuples? What is the difference between an abstract class and an interface?";
assert(
  cleanSttDraft(TWO_DIFFERENCES) === TWO_DIFFERENCES,
  "two different difference questions stay intact",
);

// Replay updates from the live socket and the silence take, not just the final string.
const setup = "You have an orders table";
const ask = "Find customers who placed more than 5 orders in the last month";
const punctuated = `${setup}. ${ask}.`;
const oneLine = `${setup} ${ask.toLowerCase()}.`;
const words = (s: string) => s.toLowerCase().replace(/[.,?!]/g, "").trim();
for (const events of [
  [setup, punctuated, oneLine, oneLine],
  [oneLine, punctuated, ask],
  [setup, ask, oneLine, punctuated],
]) {
  const result = events.reduce(reconcileSttFragments, "");
  assert(words(result) === words(oneLine), `one setup and one ask after replay: ${result}`);
}
const revised = reconcileSttFragments(punctuated.replace("5", "five"), oneLine);
assert(words(revised).replace("five", "5") === words(oneLine), "word revision across a moved sentence break");
const nextClause = "Include customers from every region.";
const longOverlap = `${ask}. ${nextClause}`;
assert(
  words(reconcileSttFragments(oneLine, longOverlap)) === words(`${oneLine} ${nextClause}`),
  "a long overlapping window only adds genuinely new words",
);
assert(
  words(stitchTailPreview(oneLine, longOverlap) ?? "") === words(`${oneLine} ${nextClause}`),
  "end-only previews use the same overlap even with punctuation",
);
const projectSpoken = "The release was late. Explain how you changed the rollout plan.";
assert(
  words(reconcileSttFragments(projectSpoken, projectSpoken.replace("late.", "late"))) === words(projectSpoken),
  "non-SQL punctuation revision does not repeat the follow-up",
);
assert(
  reconcileSttFragments("Include values above 1.5", "Include values above 15 only").includes("15 only"),
  "decimal points are not sentence breaks or formatting-only changes",
);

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

const POLY_HEAD = "What is polymorphism";
const POLY_TAIL = "and how is it implemented in Python";
const POLY_FULL = "What is polymorphism, and how is it implemented in Python";
assert(
  cleanSttDraft(POLY_FULL) === POLY_FULL,
  "compound what-is / and-how question is not split into the second clause",
);
assert(
  reconcileSttFragments(POLY_HEAD, POLY_TAIL).toLowerCase().includes("polymorphism") &&
    reconcileSttFragments(POLY_HEAD, POLY_TAIL).toLowerCase().includes("implemented in python"),
  "pause before and-how merges both clauses",
);
const pastedShort = cleanSttDraft("Why is c What is C#?");
assert(
  !/why is c what is/i.test(pastedShort),
  "two pasted short asks still collapse",
);
{
  const seen: string[] = [];
  const refs = createDraftRefs();
  const sink = {
    onUtterance: (text: string) => seen.push(text),
    onLiveQuestion: (text: string) => seen.push(text),
  };
  ingestSpeechDraft(refs, sink, POLY_HEAD, 1_000, "full", 0);
  ingestSpeechDraft(refs, sink, POLY_TAIL, 2_000, "tail", 0);
  ingestSpeechDraft(refs, sink, POLY_TAIL, 3_000, "full", 0);
  assert(
    refs.sentence.current.toLowerCase().includes("polymorphism") &&
      refs.sentence.current.toLowerCase().includes("implemented in python"),
    "vad tail does not replace the question head",
  );
  assert(
    (refs.sentence.current.match(/implemented in python/gi) || []).length === 1,
    "and-how clause is not appended twice",
  );
  const replaced = createDraftRefs();
  ingestSpeechDraft(replaced, sink, POLY_FULL, 1_000, "full", 0);
  assert(
    replaced.sentence.current.toLowerCase().includes("polymorphism") &&
      replaced.sentence.current.toLowerCase().includes("how is it implemented"),
    "one-shot transcript keeps the whole polymorphism question",
  );
  assert(
    isCompleteSpokenQuestion("Reduce repeated database load from shared API queries"),
    "imperative database task flushes an answer",
  );
  assert(
    isCompleteSpokenQuestion("Kafka pattern for timely financial transaction processing"),
    "kafka task title flushes an answer",
  );
  assert(
    isCompleteSpokenQuestion("Multi-tenant SaaS API design, tenant isolation, security, and performance"),
    "multi-tenant task title flushes an answer",
  );
  assert(
    isCompleteSpokenQuestion("Refactoring a legacy Angular and .NET 6 application safely"),
    "refactor task title flushes an answer",
  );
}

console.log("interviewSpeech.verify: all checks passed");

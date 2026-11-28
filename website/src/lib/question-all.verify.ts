/**
 * Question ALL extract / filter / Luna JSON parse — no model calls.
 * Run: npx tsx src/lib/question-all.verify.ts
 */
import {
  dedupeQuestionTexts,
  hasSttRepetitionLoop,
  isDefinitelyNotQuestion,
  isSameQuestion,
  isUnclearQuestion,
  needsQuestionPolish,
  stripSttRepetition,
} from "./question-clean";
import { extractRawQuestionTexts, parseKeepIndices, parsePolishResponse } from "./question-json";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const sample = JSON.stringify({
  date: "2026-11-14",
  sessions: [
    {
      entries: [
        { question: "What is React?", answer: "A library" },
        { question: "thanks" },
        { question: "explain the difference between" },
        { question: "thanks for watching" },
        { question: "" },
      ],
    },
  ],
});

const raw = extractRawQuestionTexts(sample);
assert(raw.includes("What is React?"), "keeps real question");
assert(raw.includes("thanks"), "extracts filler too (filter later)");
assert(raw.includes("explain the difference between"), "extracts unclear fragment");
assert(!raw.includes(""), "skips empty");
assert(raw.length === 4, `raw count ${raw.length}`);

assert(isDefinitelyNotQuestion("thanks"), "thanks is not a question");
assert(isDefinitelyNotQuestion("thanks for watching"), "captions dropped");
assert(isDefinitelyNotQuestion("okay"), "okay dropped");
assert(!isDefinitelyNotQuestion("explain the difference between"), "truncated may be recoverable");
assert(isUnclearQuestion("explain the difference between"), "truncated is unclear");
assert(!isUnclearQuestion("What is React?"), "clear question stays");
assert(!isDefinitelyNotQuestion("What is React?"), "clear question is a question");
assert(!needsQuestionPolish("What is React?"), "clean question skips Luna");
assert(
  needsQuestionPolish("What are the differences between lists? Tuples. sets, And dictionaries."),
  "broken punctuation is polished",
);
assert(
  needsQuestionPolish("Okay. So can you tell me something about solid principles? Hi, I'm here."),
  "filler mixed into a question is polished",
);

const loopTail =
  "So, in SQL tell me the difference between CTE versus table variable. Coding with Coding with Coding with Coding with Coding with Coding with Coding with";
assert(hasSttRepetitionLoop(loopTail), "detects phrase loop tail");
const stripped = stripSttRepetition(loopTail);
assert(!hasSttRepetitionLoop(stripped), "strip removes loop tail");
assert(stripped.includes("CTE versus table variable"), "strip keeps real ask");
assert(needsQuestionPolish(loopTail), "loop garbage is sent to Luna");

const parsed = parsePolishResponse(
  '```json\n["What is React?", "DROP", "Explain the difference between REST and GraphQL"]\n```',
  3,
);
assert(parsed[0] === "What is React?", "keeps cleaned");
assert(parsed[1] === null, "DROP → null");
assert(parsed[2]?.startsWith("Explain the difference") === true, "rewritten fragment");

const short = parsePolishResponse('["DROP"]', 2);
assert(short[0] === null && short[1] === null, "pads missing slots as drop");

assert(
  isSameQuestion("Can you walk me through your resume?", "Walk me through your resume"),
  "can-you prefix is the same ask",
);
assert(
  isSameQuestion("Tell me about yourself", "Can you tell me about yourself?"),
  "tell me about yourself variants",
);
assert(
  !isSameQuestion("What is REST?", "What is GraphQL?"),
  "different topics stay distinct",
);
const deduped = dedupeQuestionTexts([
  "Can you walk me through your resume?",
  "Walk me through your resume",
  "What is React?",
  "What is React?",
]);
assert(deduped.length === 2, `same-day repeats collapse (${deduped.length})`);

const keep = parseKeepIndices('{"keep":[1,3,4]}', 4);
assert(keep?.join(",") === "0,2,3", `1-based keep parsed (${keep?.join(",")})`);
const keepZero = parseKeepIndices('{"keep":[0,2]}', 3);
assert(keepZero?.join(",") === "0,2", "0-based keep parsed");

console.log("question-all.verify.ts: ok");

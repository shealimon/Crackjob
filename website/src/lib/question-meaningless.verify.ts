import assert from "node:assert/strict";
import { isMeaninglessQuestion } from "./question-clean";

const silenceSpam =
  "Please join me in a moment of silence for a moment of silence for a moment of silence. ".repeat(
    15,
  ) + "Please do the coding with Code.";

assert(isMeaninglessQuestion(silenceSpam), "silence repetition spam");
assert(isMeaninglessQuestion("The channel. Sorry, I didn't hear you."), "audio noise");
assert(
  !isMeaninglessQuestion("What changes would you make to support additional payment methods such as UPI?"),
  "real technical question",
);
assert(!isMeaninglessQuestion("What does FirstOrDefault do, and what happens if an exception occurs?"), "dotnet question");
assert(
  isMeaninglessQuestion(
    "Any example real-time example you answer perfectly or any real-time example you can You city was a stable variable. Why you use that?",
  ),
  "glued nonsense",
);

console.log("question-meaningless.verify.ts: ok");
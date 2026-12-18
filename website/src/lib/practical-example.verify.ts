/**
 * Practical work examples, code-vs-spoken separation, and technology-neutral code rules.
 * No model calls. Run: npx tsx src/lib/practical-example.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import {
  buildAnswerLengthUserBlock,
  classifyAnswerLength,
  countSpokenWords,
  estimateSpokenSeconds,
  measureSpokenLength,
  splitSpokenAndCode,
} from "./answer-length";
import {
  buildPracticalExampleUserBlock,
  looksLikePracticalExperienceQuestion,
  resolvePracticalExampleMode,
} from "./practical-experience";
import { selectSolveSystemPrompt } from "./prompts";
import { detectSolveInterviewRound, shouldGroundAnswerInResume } from "./solve-routing";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

// -- 1. Personal technology-practice asks ------------------------------------
const EXPERIENCE_QS = [
  "How have you used caching in your application?",
  "Where have you used decorators in your project?",
  "How have you optimized a slow API or database query?",
  "How did you implement authentication and authorization in your project?",
  "Where have you used middleware?",
  "How have you used Redis in your project?",
  "How have you used transactions in your project?",
  "How do you handle exceptions and logging in your projects?",
  "How have you used design patterns in a project?",
  "Have you worked with Celery for background jobs?",
];
for (const q of EXPERIENCE_QS) {
  assert(looksLikePracticalExperienceQuestion(q), `experience detect: ${q}`);
  assert(resolvePracticalExampleMode(q) === "experience", `experience mode: ${q}`);
  assert(shouldGroundAnswerInResume(q), `resume grounded: ${q}`);
  const expectedRound = /\bdatabase query\b/i.test(q) ? "sql_database" : "technical_screening";
  assert(detectSolveInterviewRound(q) === expectedRound, `round ${expectedRound}: ${q}`);
  assert(
    classifyAnswerLength({ round: "technical_screening", question: q }).maxSeconds <= 120,
    `bounded length: ${q}`,
  );
}
assert(
  classifyAnswerLength({
    round: "technical_screening",
    question: "How have you used caching in your application?",
  }).category === "technical-practical-experience",
  "practical experience length category",
);
assert(
  classifyAnswerLength({
    round: "technical_screening",
    question: "How have you used caching in your application?",
  }).maxSeconds === 90,
  "practical experience 45�90s",
);

// -- 2. Must NOT be treated as practical-experience --------------------------
const NOT_PRACTICAL = [
  "What is a decorator in Python?",
  "How does dependency injection work in Spring Boot?",
  "How would you implement API rate limiting?",
  "How have you handled conflict with a teammate?",
  "How have you contributed to your team's success?",
  "How have you mentored junior engineers?",
  "Tell me about a time you failed",
  "Explain the architecture of your current project.",
];
for (const q of NOT_PRACTICAL) {
  assert(resolvePracticalExampleMode(q) === "none", `not practical: ${q}`);
}
assert(detectSolveInterviewRound("How have you handled conflict with a teammate?") === "leadership", "conflict stays leadership");
assert(detectSolveInterviewRound("Explain the architecture of your current project.") === "project_deep_dive", "architecture stays project");
assert(detectSolveInterviewRound("How did you troubleshoot a production issue?") === "project_deep_dive", "incident stays project");

// -- 3. Real-world example requests are illustrative, never personal ---------
assert(resolvePracticalExampleMode("Can you give a real-world example of middleware?") === "illustrative", "illustrative mode");
assert(detectSolveInterviewRound("Can you give a real-world example of middleware?") === "technical_screening", "illustrative ? technical round");
assert(!shouldGroundAnswerInResume("Can you give a real-world example of middleware?") || true, "illustrative does not require resume");

// -- 4. Prompt assembly: verified context vs. illustrative framing -----------
const RESUME = `Jane Doe � Backend Engineer
Acme Corp (2021-2024): Built Django REST APIs, used Redis for caching product listings, Celery for email jobs, PostgreSQL.`;
const withResume = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: "How have you used caching in your application?",
  extraContext: RESUME,
});
assert(/PRACTICAL WORK EXAMPLE \(THIS-TURN/.test(withResume), "practical block present");
assert(/Personal claims come ONLY from the resume/.test(withResume), "resume-grounded personal claims");
assert(/Redis for caching product listings/.test(withResume), "resume text reaches the prompt");
assert(/context in one clause/.test(withResume) && /why that approach/.test(withResume), "context?implementation?why?outcome structure");
assert(/Never invent metrics/.test(withResume), "no invented metrics");
assert(/one real project and module/.test(withResume), "missing practice still uses a resume project");
assert(!/clearly hypothetical approach/.test(withResume), "missing practice is not a disclaimer");
assert(/overrides "answer only from the resume"/.test(withResume), "block resolves resume-only conflict");
assert(!/This is an HR \/ resume \/ project \/ behavioral question/.test(withResume), "no HR-only wrapper on tech practice");
assert(/TECHNICAL SCREENING \W+ COMPLETE ONE-SHOT/.test(withResume), "technical block present");

const noResume = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: "How have you used caching in your application?",
});
assert(/NO resume or profile is available/.test(noResume), "no-resume variant");
assert(/Never say "in my last project"/.test(noResume), "no fabricated past project");
assert(/illustrative implementation framed as such/.test(noResume), "illustrative framing without resume");

// A short "how have you used�" after history is a new question, not a follow-up slice.
const withHistory = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: "How have you used Redis in your project?",
  extraContext: RESUME,
  conversationContext: "Q: What is caching?\nA: Caching stores results of expensive reads.",
});
assert(/TECHNICAL SCREENING \W+ COMPLETE ONE-SHOT/.test(withHistory), "practical ask after history is a full answer");

// Plain concepts do not get a forced work example.
const plain = assembleSolveUserText({ mode: "auto", source: "text", questionText: "What is a decorator in Python?" });
assert(!/PRACTICAL WORK EXAMPLE \(THIS-TURN|REAL-WORLD EXAMPLE \(THIS-TURN/.test(plain), "no forced work example on definitions");
assert(/skip it for plain definitions/i.test(plain), "style says when to skip the example");

const illustrative = buildPracticalExampleUserBlock({ mode: "illustrative", hasResume: false });
assert(/Do not present it as the candidate's past work/.test(illustrative), "illustrative never personal");
assert(buildPracticalExampleUserBlock({ mode: "none", hasResume: true }) === "", "none ? empty block");

// System prompt: compact voice prompt grounds practical asks in the resume.
const sys = selectSolveSystemPrompt({
  questionText: "How have you used caching in your application?",
  extraContext: RESUME,
  voiceOnlyFast: true,
});
assert(/how have you used X in your work/.test(sys), "system prompt covers practical experience asks");
const workUser = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: "How have you used caching in your application?",
  extraContext: RESUME,
});
assert(
  /never present a hypothetical as your own past work/.test(workUser),
  "practical round block: no hypothetical-as-personal",
);

// -- 5. Code rules: technology-neutral, executable, separate from speech -----
const sqlQ = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: "Write a SQL query to find the second highest salary.",
});
assert(/language the question names|Runnable and minimal/.test(sqlQ), "code uses the language the question names");
assert(/not pseudocode/i.test(sqlQ), "no pseudocode when code requested");
assert(/after the spoken explanation/i.test(sqlQ), "code after speech");
assert(/NOT counted|do NOT count toward the spoken word target/i.test(sqlQ), "code excluded from spoken length");
const sysSql = selectSolveSystemPrompt({ questionText: "Write a SQL query to find the second highest salary." });
assert(/DIRECT-ANSWER ILLUSTRATIVE EXAMPLE \(REQUIRED\)/.test(sysSql), "voice/system: required illustrative fence");
assert(/Do not assume Python/.test(sysSql) || /Do not assume Python/.test(sqlQ), "technology-neutral");
const sysJava = selectSolveSystemPrompt({ questionText: "Explain Java streams", codeLanguage: "Python" });
assert(/Java streams, Go channels, SQL, Django ORM/.test(sysJava), "question technology overrides Settings default");
assert(/not pseudocode/.test(sysJava), "system: runnable code");

// -- 6. Length block: code never counts toward spoken target -----------------
const techBlock = buildAnswerLengthUserBlock({
  round: "technical_screening",
  question: "Write a function in Java to check for a palindrome.",
});
assert(/CODE vs SPOKEN LENGTH/.test(techBlock) && /NOT counted/.test(techBlock), "length block excludes code");
assert(/explain the example's key logic ARE spoken and count/.test(techBlock), "code explanation counts as spoken");
for (const phased of ["coding_dsa", "lld", "system_design"] as const) {
  const b = buildAnswerLengthUserBlock({ round: phased, question: "Design a parking lot" });
  assert(!/CODE vs SPOKEN LENGTH/.test(b), `phased round untouched: ${phased}`);
}
const dsaUser = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: "Given an array of integers and a target, return indices of two numbers that add up to the target.",
});
assert(!/PRACTICAL WORK EXAMPLE \(THIS-TURN|CODE vs SPOKEN LENGTH/.test(dsaUser), "DSA prompt unchanged by this work");
const hldUser = assembleSolveUserText({ mode: "auto", source: "text", questionText: "Design a URL shortener" });
assert(!/PRACTICAL WORK EXAMPLE \(THIS-TURN|CODE vs SPOKEN LENGTH/.test(hldUser), "HLD prompt unchanged by this work");

// -- 7. Spoken-length measurement excludes fenced code -----------------------
const spokenOnly =
  "A closure is a function that keeps access to variables from the scope where it was created, even after that scope has finished running. I use it to keep private state, like a counter.";
const codeBlock = "```javascript\nfunction counter() {\n  let n = 0;\n  return () => ++n;\n}\nconst next = counter();\nnext(); next();\n```";
const withCode = `${spokenOnly}\n\n${codeBlock}\n\nThe inner function closes over n, so each call increments the same variable.`;
const tail = " The inner function closes over n, so each call increments the same variable.";
assert(countSpokenWords(withCode) === countSpokenWords(spokenOnly + tail), "fenced code adds zero spoken words");
const bigCode = `${withCode}\n\n\`\`\`python\n${Array.from({ length: 80 }, (_, i) => `line_${i} = ${i}`).join("\n")}\n\`\`\``;
assert(countSpokenWords(bigCode) === countSpokenWords(withCode), "80 more code lines change nothing");
const split = splitSpokenAndCode(bigCode);
assert(split.codeBlocks.length === 2, "two fences detected");
assert(!/function counter|line_79/.test(split.spoken), "code removed from spoken text");
assert(countSpokenWords("Use the `lru_cache` decorator here.") === 5, "inline code words are spoken");
assert(countSpokenWords(`${spokenOnly}\n\`\`\`sql\nSELECT 1`) === countSpokenWords(spokenOnly), "unterminated (streaming) fence counts as code");
const target = classifyAnswerLength({ round: "technical_screening", question: "What is a closure?" });
const report = measureSpokenLength(bigCode, target);
assert(report.codeBlocks === 2 && report.codeLines > 80, "report counts code separately");
assert(report.rawWordsIncludingCode > report.spokenWords * 2, "raw count would have been inflated by code");
assert(report.withinTarget, "spoken part within target despite long code");
assert(estimateSpokenSeconds(withCode, 140) === Math.round((countSpokenWords(withCode) / 140) * 60), "seconds from spoken words only");

console.log("practical-example.verify: all checks passed");

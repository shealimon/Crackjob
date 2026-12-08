/**
 * Auto Answer — question detection, duplicate guards, and the endpoint state machine.
 * Run: npx tsx src/lib/autoAnswer.verify.ts
 */
import {
  AUTO_ANSWER_DETAIL,
  AUTO_ANSWER_TUNING,
  autoAnswerTimeout,
  classifyUtterance,
  contentSignature,
  createAutoAnswerState,
  isDuplicateAsk,
  noteAutoOutcome,
  noteAutoProgress,
  noteVoiceAnswered,
  settleMsFor,
  stepAutoAnswer,
  utteranceKey,
  type AutoAnswerFire,
  type AutoAnswerSnapshot,
  type AutoAnswerState,
  type QuestionConfidence,
  type UtteranceKind,
} from "./autoAnswer";

const failures: string[] = [];
function check(condition: unknown, message: string) {
  if (!condition) failures.push(message);
}

/* ------------------------------ classifier ------------------------------- */

type Case = {
  text: string;
  kind: UtteranceKind;
  confidence?: QuestionConfidence | QuestionConfidence[];
  prior?: string;
};

const PRIOR = "Write a function to reverse a linked list.";

const CASES: Case[] = [
  // From the spec: answer these.
  {
    text: "Can you explain the difference between list and tuple in Python?",
    kind: "question",
    confidence: "high",
  },
  {
    text: "How would you handle database transactions in a distributed system?",
    kind: "question",
    confidence: "high",
  },
  { text: "Tell me about your recent project.", kind: "question", confidence: "high" },
  // From the spec: do not answer / wait.
  { text: "Okay, that's good.", kind: "statement" },
  { text: "Let me explain the scenario first...", kind: "incomplete" },
  { text: "Let me explain the scenario first.", kind: "incomplete" },

  // Direct.
  { text: "What is a closure in JavaScript?", kind: "question", confidence: "high" },
  { text: "Is Python interpreted or compiled?", kind: "question", confidence: "high" },
  { text: "Does React re-render when props change?", kind: "question", confidence: "high" },
  // No question mark.
  { text: "What is the difference between a process and a thread", kind: "question" },
  { text: "Explain how garbage collection works in Java.", kind: "question", confidence: "high" },
  { text: "Describe the SOLID principles.", kind: "question" },
  { text: "Explain Python decorators", kind: "question", confidence: "low" },
  { text: "Explain Python decorators.", kind: "question", confidence: "low" },
  { text: "Can you explain Python decorators?", kind: "question", confidence: "high" },
  { text: "Explain closures.", kind: "question", confidence: "low" },
  // Conversational phrasing.
  {
    text: "So, um, I was wondering how you usually debug a memory leak in production.",
    kind: "question",
  },
  { text: "I'd like to hear about a time you disagreed with your manager.", kind: "question" },
  { text: "I want you to walk me through your current architecture.", kind: "question" },
  { text: "Okay, great. So what does the virtual DOM actually do?", kind: "question", confidence: "high" },
  { text: "Okay, that's good. Tell me about your recent project.", kind: "question", confidence: "high" },
  { text: "The next question is, how does indexing work in MySQL?", kind: "question", confidence: "high" },
  { text: "Next question, what is a deadlock?", kind: "question", confidence: "high" },
  { text: "I want to ask you about your experience with Kafka.", kind: "question" },
  { text: "Let's talk about your experience with microservices.", kind: "question" },
  // Coding.
  { text: "Write a function to reverse a linked list.", kind: "question", confidence: "high" },
  { text: "Implement an LRU cache in Python.", kind: "question", confidence: "high" },
  {
    text: "Given an array of integers and a target, return the indices of the two numbers that add up to the target.",
    kind: "question",
  },
  // SQL.
  {
    text: "Write a SQL query to find the second highest salary from the employees table.",
    kind: "question",
    confidence: "high",
  },
  { text: "Write a query using MySQL.", kind: "question" },
  {
    text: "Retrieve employees whose salary is between 40,000 and 70,000. Write query in MySQL.",
    kind: "question",
  },
  {
    text: "Retrieve employees whose salary is between 40,000 and 70,000.",
    kind: "question",
  },
  { text: "Write query in MySQL.", kind: "question" },
  {
    text: "Select employee name and salary from employees where salary is greater than 50000.",
    kind: "question",
  },
  {
    text: "Given an array of integers and a target, return the indices of the two numbers that add up to the target.",
    kind: "question",
  },
  {
    text: "Find the longest substring without repeating characters.",
    kind: "question",
  },
  {
    text: "Tell me about a time you disagreed with your manager and how you handled it.",
    kind: "question",
  },
  { text: "What is your notice period?", kind: "question", confidence: "high" },
  {
    text: "There is a table called orders with customer id and amount, write a query to get the top five customers by revenue.",
    kind: "question",
  },
  // System design.
  { text: "Design a URL shortener like Bitly.", kind: "question", confidence: "high" },
  { text: "How would you design a rate limiter for a public API?", kind: "question", confidence: "high" },
  // Behavioral / project.
  { text: "Tell me about a time you handled a production outage.", kind: "question", confidence: "high" },
  { text: "Why do you want to leave your current company?", kind: "question", confidence: "high" },
  { text: "Walk me through your resume.", kind: "question" },
  { text: "What was your role in that project?", kind: "question", confidence: "high" },
  { text: "Do you have any questions for us?", kind: "question" },
  // Scenario-based: one ask at the end.
  {
    text: "Suppose you have an e-commerce application and multiple users are trying to purchase the same product, how would you prevent overselling?",
    kind: "question",
    confidence: "high",
  },
  {
    text: "Suppose you have an e-commerce application. And multiple users are trying to purchase the same product. How would you prevent overselling?",
    kind: "question",
    confidence: "high",
  },
  // Scenario pieces on their own: wait.
  { text: "Suppose you have an e-commerce application", kind: "incomplete" },
  { text: "Suppose you have an e-commerce application.", kind: "incomplete" },
  {
    text: "Suppose you have an e-commerce application and multiple users are trying to purchase the same product",
    kind: "incomplete",
  },
  {
    text: "Suppose you have an e-commerce application and multiple users are trying to purchase the same product,",
    kind: "incomplete",
  },
  { text: "Imagine your team runs a payments service with ten million users.", kind: "incomplete" },
  // Unfinished asks: wait.
  { text: "Can you explain the difference between", kind: "incomplete" },
  { text: "What is the difference between list and", kind: "incomplete" },
  { text: "How would you", kind: "incomplete" },
  { text: "Tell me about", kind: "incomplete" },
  { text: "Tell me about the", kind: "incomplete" },
  { text: "Explain the difference", kind: "incomplete" },
  { text: "Write a query to find employees whose salary is greater than", kind: "incomplete" },
  { text: "So the question I want to ask is,", kind: "incomplete" },
  { text: "Let me ask you this.", kind: "incomplete" },
  { text: "I have a question for you.", kind: "incomplete" },
  { text: "Let's move on to system design.", kind: "incomplete" },
  { text: "How would you design a cache? Now suppose the cache node dies.", kind: "incomplete" },
  // Ask followed by a detail: still one question.
  { text: "How would you design a cache? It has to handle ten million keys.", kind: "question" },
  // Statements / acknowledgements / small talk.
  { text: "Okay.", kind: "statement" },
  { text: "Great, thanks.", kind: "statement" },
  { text: "Right, that makes sense.", kind: "statement" },
  { text: "That's a good answer.", kind: "statement" },
  { text: "We use Kafka and Postgres for most of our pipelines.", kind: "statement" },
  { text: "I think that's fine for now.", kind: "statement" },
  { text: "Should be fine.", kind: "statement" },
  { text: "Can you hear me?", kind: "statement" },
  { text: "How are you doing today?", kind: "statement" },
  { text: "Does that make sense?", kind: "statement" },
  { text: "List comprehensions are usually faster than loops.", kind: "statement" },
  { text: "When a user logs in we store the token in Redis.", kind: "statement" },
  { text: "There are about fifty engineers on the team.", kind: "incomplete" },
  { text: "You can use any language you like.", kind: "statement" },
  { text: "Design patterns are something we use a lot here.", kind: "statement" },
  { text: "I am going to paste the problem in the chat.", kind: "incomplete" },
  { text: "And then we deploy it to Kubernetes and build the images every night.", kind: "statement" },
  { text: "What?", kind: "statement" },
  { text: "Why?", kind: "statement" },
  // Unpunctuated asks that stop before their object.
  { text: "How do you handle", kind: "incomplete" },
  { text: "What happens when", kind: "incomplete" },
  { text: "Can you tell me about", kind: "incomplete" },
  { text: "Write a SQL query to", kind: "incomplete" },
  // Shorthand asks interviewers actually use.
  { text: "Difference between var let and const", kind: "question" },
  { text: "Any experience with Docker or Kubernetes?", kind: "question" },
  { text: "Rate yourself in SQL out of ten.", kind: "question" },
  { text: "What is polymorphism", kind: "question", confidence: "medium" },
  {
    text: "You have a table employees with id, name, salary and department. Write a query to get the highest paid employee in each department.",
    kind: "question",
    confidence: "high",
  },
  { text: "Your resume mentions Kafka. How did you use it?", kind: "question", confidence: "high" },
  // An ask buried several sentences back is the interviewer explaining, not asking.
  {
    text: "So what do we do? We add a queue. The queue feeds the workers. The workers write to the database.",
    kind: "statement",
  },
  // …but a real question that starts the same way is still a question.
  { text: "How are you going to handle retries in that service?", kind: "question", confidence: "high" },
  { text: "When would you use a NoSQL database?", kind: "question", confidence: "high" },
  // Noise.
  { text: "", kind: "noise" },
  { text: "Um", kind: "noise" },
  { text: "Thanks for watching", kind: "noise" },
  // Follow-ups (need the previous question for context).
  { text: "What about the time complexity?", kind: "question", prior: PRIOR },
  { text: "Can you do it without recursion?", kind: "question", confidence: "high", prior: PRIOR },
  { text: "And the space complexity?", kind: "question", prior: PRIOR },
  { text: "Now optimize it.", kind: "question", prior: PRIOR },
  { text: "Why?", kind: "question", prior: PRIOR },
  { text: "In Python.", kind: "question", confidence: "low", prior: PRIOR },
  { text: "Explain that.", kind: "question", confidence: "low", prior: PRIOR },
  // Stranded preposition: a finished question the strict truncation check dislikes.
  { text: "What are you looking for?", kind: "question", confidence: "low" },
  { text: "Which database did you migrate from?", kind: "question", confidence: "low" },
];

for (const item of CASES) {
  const verdict = classifyUtterance(item.text, item.prior ?? null);
  check(
    verdict.kind === item.kind,
    `classify(${JSON.stringify(item.text)}): expected ${item.kind}, got ${verdict.kind} (${verdict.reason})`,
  );
  if (item.confidence && verdict.kind === "question") {
    const allowed = Array.isArray(item.confidence) ? item.confidence : [item.confidence];
    check(
      verdict.confidence != null && allowed.includes(verdict.confidence),
      `classify(${JSON.stringify(item.text)}): expected confidence ${allowed.join("/")}, got ${verdict.confidence} (${verdict.reason})`,
    );
  }
}

/* ---------------------------- duplicate guards --------------------------- */

const answered = (text: string, at: number) => ({
  key: utteranceKey(text),
  signature: contentSignature(text),
  at,
});

check(
  utteranceKey("Explain Python decorators.") === utteranceKey("explain python   decorators"),
  "utteranceKey ignores punctuation, case and spacing",
);
check(
  isDuplicateAsk("Explain Python decorators.", answered("Explain Python decorators", 0), 1000),
  "punctuation-only revision is a duplicate",
);
check(
  isDuplicateAsk("Can you explain Python decorators?", answered("Explain Python decorators", 0), 1000),
  "re-worded copy with a politeness prefix is a duplicate",
);
check(
  isDuplicateAsk("Explain Python decorators", answered("Can you explain Python decorators?", 0), 1000),
  "shorter copy of the same ask is a duplicate",
);
check(
  !isDuplicateAsk(
    "Can you explain Python decorators with an example?",
    answered("Explain Python decorators", 0),
    1000,
  ),
  "follow-up that adds content is not a duplicate",
);
check(
  !isDuplicateAsk("Why would you use Python decorators?", answered("Explain Python decorators", 0), 1000),
  "follow-up with similar wording is not a duplicate",
);
check(
  !isDuplicateAsk("Explain Python generators", answered("Explain Python decorators", 0), 1000),
  "different topic is not a duplicate",
);
check(
  !isDuplicateAsk("Why?", answered("Explain Python decorators", 0), 1000),
  "bare follow-up is not a duplicate",
);
check(
  !isDuplicateAsk(
    "Can you explain Python decorators?",
    answered("Explain Python decorators", 0),
    AUTO_ANSWER_TUNING.duplicateWindowMs + 1,
  ),
  "duplicate window expires (other guards take over)",
);

/* ------------------------------ state machine ---------------------------- */

class Sim {
  state: AutoAnswerState = createAutoAnswerState();
  now = 1_000_000;
  fires: AutoAnswerFire[] = [];
  snap: Omit<AutoAnswerSnapshot, "now"> = {
    enabled: true,
    draftId: null,
    draftText: "",
    speaking: false,
    transcribing: false,
    analyzing: false,
    hold: null,
    priorQuestion: null,
  };

  set(patch: Partial<Omit<AutoAnswerSnapshot, "now">>) {
    this.snap = { ...this.snap, ...patch };
    return this;
  }

  /** Advance time in controller ticks. */
  run(ms: number) {
    const end = this.now + ms;
    while (this.now < end) {
      this.now += AUTO_ANSWER_TUNING.tickMs;
      this.tick();
    }
    return this;
  }

  tick() {
    const result = stepAutoAnswer(this.state, { ...this.snap, now: this.now });
    this.state = result.state;
    if (result.fire) {
      this.fires.push(result.fire);
      // What the session does on fire: the shared answer function marks the question answered.
      this.state = noteVoiceAnswered(this.state, {
        draftId: result.fire.draftId,
        question: result.fire.question,
        now: this.now,
      });
      // The draft becomes the answer entry — it is no longer an open draft.
      this.set({ draftId: null, draftText: "", analyzing: true });
    }
  }

  /** Interviewer says `text` over `ms`, transcript growing as they talk. */
  speak(draftId: string, text: string, ms = 1500) {
    const words = text.split(" ");
    const steps = Math.max(1, Math.round(ms / AUTO_ANSWER_TUNING.tickMs));
    for (let i = 1; i <= steps; i += 1) {
      const shown = words.slice(0, Math.max(1, Math.round((words.length * i) / steps))).join(" ");
      this.set({ speaking: true, draftId, draftText: shown });
      this.run(AUTO_ANSWER_TUNING.tickMs);
    }
    this.set({ speaking: false, draftText: text });
    return this;
  }

  finishAnswer(kind: "success" | "error" | "timeout" = "success") {
    this.state = noteAutoProgress(this.state, this.now);
    this.state = noteAutoOutcome(
      this.state,
      kind === "error" ? { kind, message: "Network error" } : { kind },
      this.now,
    );
    this.set({ analyzing: false });
    return this;
  }
}

const Q_LIST = "Can you explain the difference between list and tuple in Python?";
const Q_TXN = "How would you handle database transactions in a distributed system?";

// 1. Auto Answer OFF → never fires, whatever is said.
{
  const sim = new Sim().set({ enabled: false });
  sim.speak("d1", Q_LIST).run(10_000);
  check(sim.fires.length === 0, "1: OFF never fires");
  check(sim.state.status === "paused", "1: OFF reports paused");
}

// 2. ON, short question → exactly one answer, only after the pause.
{
  const sim = new Sim();
  sim.speak("d1", Q_LIST);
  check(sim.fires.length === 0, "2: does not fire while the interviewer is speaking");
  sim.run(settleMsFor("high", 11) - 300);
  check(sim.fires.length === 0, "2: does not fire before the pause is long enough");
  check(sim.state.status === "detecting", `2: shows detecting while waiting (got ${sim.state.status})`);
  sim.run(600);
  check(sim.fires.length === 1, `2: fires once after the pause (got ${sim.fires.length})`);
  check(sim.fires[0]?.question === Q_LIST, "2: answers the exact draft text");
  check(sim.state.status === "generating", "2: shows generating");
  sim.run(5_000);
  check(sim.fires.length === 1, "2: no second request while the answer is running");
  sim.finishAnswer().run(AUTO_ANSWER_TUNING.tickMs);
  check(sim.state.status === "ready", `2: shows answer ready (got ${sim.state.status})`);
  sim.run(20_000);
  check(sim.fires.length === 1, "2: stays at one answer");
  check(sim.state.status === "listening", "2: returns to listening");
}

// 3. ON, long question → one answer.
{
  const long =
    "We have a service that receives around fifty thousand requests per second from mobile clients, each request writes to a relational database and also publishes an event, and lately we see duplicated events when a node restarts, so how would you make the write and the publish atomic?";
  const sim = new Sim();
  sim.speak("d1", long, 9_000);
  check(sim.fires.length === 0, "3: long question does not fire mid-speech");
  sim.run(6_000);
  check(sim.fires.length === 1, `3: long question fires once (got ${sim.fires.length})`);
  check(sim.fires[0]?.question === long, "3: long question is sent whole");
}

// 4. Several incomplete segments with pauses → combined, one answer.
{
  const a = "Suppose you have an e-commerce application";
  const b = `${a} and multiple users are trying to purchase the same product`;
  const c = `${b}, how would you prevent overselling?`;
  const sim = new Sim();
  sim.speak("d1", a).run(3_500);
  check(sim.fires.length === 0, "4: scenario opener alone does not fire");
  check(
    sim.state.detail === AUTO_ANSWER_DETAIL.waiting,
    `4: tells the user it is waiting (got ${sim.state.detail})`,
  );
  sim.set({ speaking: true, draftText: b }).run(1_500);
  sim.set({ speaking: false }).run(3_500);
  check(sim.fires.length === 0, "4: scenario without an ask does not fire");
  sim.set({ speaking: true, draftText: c }).run(1_500);
  sim.set({ speaking: false }).run(4_000);
  check(sim.fires.length === 1, `4: combined question fires once (got ${sim.fires.length})`);
  check(sim.fires[0]?.question === c, "4: the combined text is what gets answered");
}

// 5. Normal statement → no answer.
{
  const sim = new Sim();
  sim.speak("d1", "Okay, that's good.", 900).run(15_000);
  check(sim.fires.length === 0, "5: acknowledgement is not answered");
  sim.speak("d1", "We use Kafka and Postgres for most of our pipelines.").run(15_000);
  check(sim.fires.length === 0, "5: plain statement is not answered");
}

// 6. Sequential questions → answered independently.
{
  const sim = new Sim();
  sim.speak("d1", Q_LIST).run(3_000);
  sim.finishAnswer().run(2_000);
  sim.speak("d2", Q_TXN).run(3_000);
  check(sim.fires.length === 2, `6: two questions → two answers (got ${sim.fires.length})`);
  check(sim.fires[1]?.question === Q_TXN, "6: second answer is for the second question");
}

// 6b. Second question asked while the first answer is still streaming → waits, then fires.
{
  const sim = new Sim();
  sim.speak("d1", Q_LIST).run(3_000);
  check(sim.fires.length === 1, "6b: first question fired");
  sim.speak("d2", Q_TXN).run(6_000);
  check(sim.fires.length === 1, "6b: does not interrupt the running answer");
  sim.finishAnswer().run(600);
  check(sim.fires.length === 2, `6b: fires once the running answer finishes (got ${sim.fires.length})`);
}

// 7. Duplicate transcription updates → one answer.
{
  const sim = new Sim();
  sim.set({ speaking: true, draftId: "d1", draftText: "Explain Python decorators" }).run(600);
  sim.set({ speaking: false }).run(900);
  sim.set({ draftText: "Explain Python decorators." }).run(600);
  sim.set({ draftText: "Can you explain Python decorators?" }).run(5_000);
  check(sim.fires.length === 1, `7: STT revisions of one draft → one answer (got ${sim.fires.length})`);
  check(
    sim.fires[0]?.question === "Can you explain Python decorators?",
    "7: the settled revision is what gets answered",
  );
  // Late transcript of the same audio arrives as a new draft: no new speech → ignored.
  sim.set({ draftId: "d2", draftText: "Explain Python decorators." }).run(8_000);
  check(sim.fires.length === 1, "7: late echo with no new speech is ignored");
  sim.finishAnswer().run(1_000);
  check(sim.fires.length === 1, "7: echo is still ignored after the answer finishes");
  // The interviewer asks the same question again: new speech, so it is answered.
  sim.speak("d3", "Explain Python decorators").run(6_000);
  check(sim.fires.length === 2, `7: same question spoken again is answered (got ${sim.fires.length})`);
  sim.finishAnswer().run(1_000);
  // A real follow-up with similar wording is answered.
  sim.speak("d4", "Can you explain Python decorators with an example?").run(4_000);
  check(sim.fires.length === 3, `7: follow-up with similar wording is answered (got ${sim.fires.length})`);
}

// 8. Ctrl+Enter while Auto Answer is about to fire → the manual request is the only one.
{
  const sim = new Sim();
  sim.speak("d1", Q_LIST).run(450);
  check(sim.fires.length === 0, "8: not fired yet");
  // Manual Ctrl+Enter answers the open draft through the shared function.
  sim.state = noteVoiceAnswered(sim.state, { draftId: "d1", question: Q_LIST, now: sim.now });
  sim.set({ analyzing: true }).run(600); // draft still visible for a moment
  sim.set({ draftId: null, draftText: "" }).run(6_000);
  sim.set({ analyzing: false }).run(6_000);
  check(sim.fires.length === 0, "8: Auto Answer does not duplicate a manual Ctrl+Enter");
}

// 9. Switch OFF mid-interview → no new automatic request; the running one is left alone.
{
  const sim = new Sim();
  sim.speak("d1", Q_LIST).run(450);
  sim.set({ enabled: false }).run(10_000);
  check(sim.fires.length === 0, "9: switching off cancels the pending automatic answer");

  const running = new Sim();
  running.speak("d1", Q_LIST).run(3_000);
  check(running.fires.length === 1, "9: fired before switching off");
  running.set({ enabled: false }).run(1_000);
  check(running.state.inFlight !== null, "9: running request is still tracked after switching off");
  check(running.state.status === "generating", "9: running request keeps its status");
  running.speak("d2", Q_TXN).run(10_000);
  check(running.fires.length === 1, "9: no new automatic request after switching off");
}

// 10. Switch ON mid-interview → only later questions are automatic.
{
  const sim = new Sim().set({ enabled: false });
  sim.speak("d1", Q_LIST).run(5_000);
  sim.set({ enabled: true }).run(10_000);
  check(sim.fires.length === 0, "10: question already on screen stays manual");
  sim.speak("d1", Q_TXN).run(4_000);
  check(sim.fires.length === 1, `10: next question is answered automatically (got ${sim.fires.length})`);
  check(sim.fires[0]?.question === Q_TXN, "10: answers the new question");
}

// 11. Ctrl+Enter while Auto Answer is off, then the toggle is turned on.
// The question already answered stays manual. The next one must auto-answer,
// including when its transcript arrives after the speaker has already stopped,
// and when the live draft id is reused.
{
  const sim = new Sim().set({ enabled: false });
  sim.tick();
  sim.set({ draftId: "d1", draftText: Q_LIST, speaking: false });
  sim.state = noteVoiceAnswered(sim.state, { draftId: "d1", question: Q_LIST, now: sim.now });
  sim.set({ draftId: null, draftText: "", analyzing: false });
  sim.now += 2_000;
  sim.set({ enabled: true });
  sim.tick();
  check(sim.fires.length === 0, "11: turning Auto Answer on does not re-answer");
  sim.set({ draftId: "d2", draftText: Q_TXN, speaking: false, transcribing: false });
  sim.run(8_000);
  check(sim.fires.length === 1, `11: next question auto-answers after the toggle (got ${sim.fires.length})`);
  check(sim.fires[0]?.question === Q_TXN, "11: answers the new question");
}

{
  const sim = new Sim().set({ enabled: false });
  sim.tick();
  sim.set({ draftId: "d1", draftText: Q_LIST, speaking: false });
  sim.state = noteVoiceAnswered(sim.state, { draftId: "d1", question: Q_LIST, now: sim.now });
  sim.now += 2_000;
  sim.set({ enabled: true, draftId: "d1", draftText: Q_LIST, speaking: false });
  sim.run(5_000);
  check(sim.fires.length === 0, "11b: the answered question stays manual");
  sim.set({ draftId: "d1", draftText: Q_TXN, speaking: false }).run(8_000);
  check(
    sim.fires.length === 1,
    `11b: new question on the same draft auto-answers (got ${sim.fires.length})`,
  );
  check(sim.fires[0]?.question === Q_TXN, "11b: answers the new question");
}

// 12. Follow-up after an answer is detected (context is added by the shared pipeline).
{
  const sim = new Sim();
  sim.speak("d1", "Write a function to reverse a linked list.").run(3_000);
  sim.finishAnswer().set({ priorQuestion: "Write a function to reverse a linked list." }).run(1_000);
  sim.speak("d2", "What about the time complexity?").run(4_000);
  check(sim.fires.length === 2, `12: follow-up question fires (got ${sim.fires.length})`);
}

// Failure: no automatic retry; restored draft waits for Ctrl+Enter; breaker after repeats.
{
  const sim = new Sim();
  sim.speak("d1", Q_LIST).run(3_000);
  sim.finishAnswer("error");
  // Session restores the question as a fresh draft so Ctrl+Enter can retry it.
  sim.set({ draftId: "d1-retry", draftText: Q_LIST }).run(AUTO_ANSWER_TUNING.tickMs);
  check(sim.state.status === "error", `error: status shows error (got ${sim.state.status})`);
  sim.run(20_000);
  check(sim.fires.length === 1, "error: failed question is never auto-retried");
  check(sim.state.detail === AUTO_ANSWER_DETAIL.retry, "error: points at Ctrl+Enter");

  const breaker = new Sim();
  const questions = [Q_LIST, Q_TXN, "What is a closure in JavaScript?", "What is a deadlock in a database?"];
  questions.slice(0, 3).forEach((question, index) => {
    breaker.speak(`d${index}`, question).run(3_000);
    breaker.finishAnswer("error").run(500);
  });
  check(breaker.fires.length === 3, `breaker: three attempts were made (got ${breaker.fires.length})`);
  breaker.speak("d9", questions[3]).run(6_000);
  check(breaker.fires.length === 3, "breaker: stops auto-firing after three failures in a row");
  breaker.run(AUTO_ANSWER_TUNING.cooldownMs);
  check(breaker.fires.length === 4, "breaker: resumes after the cool-down");
}

// Holds: a pending screenshot / typed question / exhausted quota owns the next answer.
{
  const sim = new Sim().set({ hold: "screenshot" });
  sim.speak("d1", Q_LIST).run(8_000);
  check(sim.fires.length === 0, "hold: pending screenshot blocks Auto Answer");
  check(sim.state.detail === AUTO_ANSWER_DETAIL.holdScreenshot, "hold: explains why");
  sim.set({ hold: null }).run(600);
  check(sim.fires.length === 1, "hold: fires once the hold clears");
}

// Slow STT: text keeps changing after the pause → waits for it to settle.
{
  const sim = new Sim();
  sim.speak("d1", "What is the difference between a process and a thread?");
  sim.set({ transcribing: true }).run(2_500);
  check(sim.fires.length === 0, "stt: does not fire while the transcript is still being finalized");
  sim.set({ transcribing: false, draftText: "What is the difference between a process and a thread in Linux?" });
  sim.run(300);
  check(sim.fires.length === 0, "stt: waits for the corrected text to stay put");
  sim.run(900);
  check(sim.fires.length === 1, "stt: fires on the corrected text");
  check(/in Linux\?$/.test(sim.fires[0]?.question ?? ""), "stt: sends the corrected text");
}

// Timeouts.
{
  let state = createAutoAnswerState();
  const snap: AutoAnswerSnapshot = {
    now: 0,
    enabled: true,
    draftId: "d1",
    draftText: Q_LIST,
    speaking: false,
    transcribing: false,
    analyzing: false,
    hold: null,
    priorQuestion: null,
  };
  state = stepAutoAnswer(state, { ...snap, draftId: null, draftText: "" }).state;
  state = stepAutoAnswer(state, { ...snap, now: 1_000 }).state;
  const fired = stepAutoAnswer(state, { ...snap, now: 10_000 });
  check(fired.fire !== null, "timeout: setup fired");
  state = fired.state;
  check(autoAnswerTimeout(state, 10_000 + 1_000, false) === null, "timeout: launch grace");
  check(
    autoAnswerTimeout(state, 10_000 + AUTO_ANSWER_TUNING.launchTimeoutMs, false) === "launch",
    "timeout: request that never started",
  );
  check(
    autoAnswerTimeout(state, 10_000 + AUTO_ANSWER_TUNING.stallTimeoutMs - 1, true) === null,
    "timeout: still inside the first-token budget",
  );
  check(
    autoAnswerTimeout(state, 10_000 + AUTO_ANSWER_TUNING.stallTimeoutMs, true) === "stall",
    "timeout: no first token",
  );
  state = noteAutoProgress(state, 40_000);
  check(autoAnswerTimeout(state, 60_000, true) === null, "timeout: streaming answer is not cut off");
  check(
    autoAnswerTimeout(state, 40_000 + AUTO_ANSWER_TUNING.stallTimeoutMs, true) === "stall",
    "timeout: stream that stopped moving",
  );
  state = noteAutoOutcome(state, { kind: "timeout" }, 90_000);
  check(state.inFlight === null && state.notice?.status === "error", "timeout: reported as an error");
}

if (failures.length) {
  throw new Error(
    `autoAnswer.verify: ${failures.length} check(s) failed\n${failures.map((failure) => `  ✗ ${failure}`).join("\n")}`,
  );
}
console.log("autoAnswer.verify: all checks passed");

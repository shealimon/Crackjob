/**
 * Run: npx tsx src/lib/direct-answer-example.verify.ts
 */
import { assembleSolveUserText } from "./ai";
import {
  buildDirectAnswerExampleBlock,
  resolveDirectAnswerExampleKind,
  resolveIllustrativeCodeLanguage,
  shouldAttachDirectAnswerExample,
} from "./direct-answer-example";

function assert(c: unknown, msg: string): asserts c {
  if (!c) throw new Error(msg);
}

assert(
  resolveDirectAnswerExampleKind("Write a SQL query to find the second highest salary.", "technical_screening") ===
    "sql",
  "sql write",
);
assert(resolveDirectAnswerExampleKind("Explain polymorphism in OOP.", "technical_screening") === "oop", "oop");
assert(
  resolveDirectAnswerExampleKind("What is a closure in JavaScript?", "technical_screening") === "code",
  "code concept",
);
assert(
  resolveDirectAnswerExampleKind("What is the difference between TCP and UDP?", "technical_screening") === "code",
  "comparison gets snippet",
);
assert(resolveDirectAnswerExampleKind("What is your notice period?", "hr_screening") === "none", "HR logistics skip");
assert(
  !shouldAttachDirectAnswerExample("coding_dsa", "Given an array return two sum"),
  "DSA phased skip",
);
assert(
  shouldAttachDirectAnswerExample("technical_screening", "Explain inheritance in Java."),
  "tech direct + oop",
);

const sqlUser = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: "Write a SQL query to find employees earning more than their department average.",
});
assert(/DIRECT-ANSWER ILLUSTRATIVE EXAMPLE \(THIS-TURN/.test(sqlUser), "sql prompt block");
assert(/REQUIRED/.test(sqlUser) && /MUST/.test(sqlUser), "example mandatory in prompt");
assert(/do NOT count toward the spoken word target/i.test(sqlUser), "outside spoken length");
assert(/```sql/i.test(sqlUser) || /sql fence/i.test(sqlUser), "sql fence hint");

const oopUser = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: "What is encapsulation in object-oriented programming?",
});
assert(/DIRECT-ANSWER ILLUSTRATIVE EXAMPLE \(THIS-TURN/.test(oopUser), "oop block");
assert(/```python/.test(oopUser) && /Use Python from Settings/.test(oopUser), "OOP default fence is Settings Python");

const hrUser = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: "Tell me about yourself",
});
assert(!/DIRECT-ANSWER ILLUSTRATIVE EXAMPLE \(THIS-TURN/.test(hrUser), "HR intro no illustrative fence block");

assert(buildDirectAnswerExampleBlock("none") === "", "none empty");

assert(
  resolveIllustrativeCodeLanguage("What are SOLID principles?", "Python") === "Python",
  "language-neutral OOP uses Settings Python",
);
assert(
  resolveIllustrativeCodeLanguage("What are SOLID principles?", "Java") === "Java",
  "language-neutral OOP uses Settings Java",
);
assert(
  resolveIllustrativeCodeLanguage("Explain inheritance in Java.", "Python") === "Java",
  "question-named Java beats Settings Python",
);

const solidPython = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: "What are SOLID principles?",
  codeLanguage: "Python",
});
assert(/```python/.test(solidPython), "SOLID + Settings Python → python fence");
assert(/Use Python from Settings/.test(solidPython), "SOLID + Settings Python → Settings rule");
assert(!/e\.g\. java/.test(solidPython), "SOLID must not hint Java");

const inheritJava = assembleSolveUserText({
  mode: "auto",
  source: "text",
  questionText: "Explain inheritance in Java.",
  codeLanguage: "Python",
});
assert(/```java/.test(inheritJava), "question-named Java keeps java fence");
assert(/because the question named it/.test(inheritJava), "question-named language is explicit");

console.log("direct-answer-example.verify: all checks passed");

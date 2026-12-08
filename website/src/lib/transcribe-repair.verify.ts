/**
 * Run: npx tsx src/lib/transcribe-repair.verify.ts
 */
import { formatInterviewTechNames, polishTranscript, repairInterviewHomophones } from "./stt-polish";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

assert(
  repairInterviewHomophones("What is the difference between a sink and a wake?") ===
    "What is the difference between async and await?",
  "a sink and a wake is async and await",
);
assert(
  repairInterviewHomophones("What is the difference between a sync and a wait?") ===
    "What is the difference between async and await?",
  "a sync and a wait is async and await",
);
assert(
  repairInterviewHomophones("What is the difference between async and await?") ===
    "What is the difference between async and await?",
  "already-correct async and await stays",
);
assert(
  !/async/.test(repairInterviewHomophones("We filled the kitchen sink and woke up early.")),
  "a real sink sentence is not rewritten",
);
assert(
  repairInterviewHomophones("Explain poly morphism in one minute.") ===
    "Explain polymorphism in one minute.",
  "a split term is joined from the vocabulary, not a special case",
);
assert(
  repairInterviewHomophones("How does postgre SQL store a row?") ===
    "How does PostgreSQL store a row?",
  "postgre SQL is PostgreSQL",
);
assert(
  repairInterviewHomophones("What is the difference between a list and a tuple?") ===
    "What is the difference between a list and a tuple?",
  "ordinary words stay ordinary",
);
assert(repairInterviewHomophones("I was awake early.") === "I was awake early.", "awake alone is not await");

assert(
  polishTranscript("Can you explain how async and await work in C sharp dot net?") ===
    "Can you explain how async and await work in C# .NET?",
  "C sharp / dot net become C# .NET",
);
assert(
  formatInterviewTechNames("How does dependency injection work in ASP dot net core?") ===
    "How does dependency injection work in ASP.NET Core?",
  "ASP dot net core becomes ASP.NET Core",
);
assert(
  formatInterviewTechNames("Explain the difference between is and double equals in Python.") ===
    "Explain the difference between is and double equals in Python.",
  "naming the double equals operator stays natural language",
);
assert(
  formatInterviewTechNames("Explain the difference between greater than and less than.") ===
    "Explain the difference between greater than and less than.",
  "naming comparison operators stays natural language",
);
assert(
  formatInterviewTechNames("Use double equals to compare the values.") ===
    "Use == to compare the values.",
  "code-use double equals becomes ==",
);
assert(
  formatInterviewTechNames("Select rows where salary is greater than 50000.") ===
    "Select rows where salary is > 50000.",
  "code-use greater than becomes >",
);
assert(
  polishTranscript("Write a Node js function that uses employee underscore id.") ===
    "Write a Node.js function that uses employee_id.",
  "Node.js and underscore identifiers",
);

console.log("transcribe-repair.verify: all checks passed");

/**
 * Run: npx tsx src/lib/transcribe-repair.verify.ts
 */
import { repairInterviewHomophones } from "./transcribe";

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

console.log("transcribe-repair.verify: all checks passed");

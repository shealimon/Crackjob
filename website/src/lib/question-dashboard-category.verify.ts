import assert from "node:assert/strict";
import { classifyDashboardQuestionCategory } from "./question-dashboard-category";

assert(
  classifyDashboardQuestionCategory("Given an array and a target, return two indices") ===
    "coding_dsa",
  "DSA routes to coding",
);
assert(
  classifyDashboardQuestionCategory("Design a URL shortener at scale") === "system_design",
  "HLD",
);
assert(
  classifyDashboardQuestionCategory("Design the classes for a parking lot") === "lld",
  "LLD",
);
assert(
  classifyDashboardQuestionCategory("Write a SQL query to find the second highest salary") === "sql",
  "SQL query",
);
assert(
  classifyDashboardQuestionCategory("Explain async/await in C# and .NET") === "dotnet",
  ".NET",
);
assert(classifyDashboardQuestionCategory("What is a Python decorator?") === "python", "Python");
assert(
  classifyDashboardQuestionCategory("How does garbage collection work in the JVM?") === "java",
  "Java",
);
assert(
  classifyDashboardQuestionCategory("What is the virtual DOM in React?") === "javascript",
  "JS",
);
assert(
  classifyDashboardQuestionCategory("Tell me about a time you had a conflict at work") ===
    "behavioral",
  "behavioral",
);

console.log("question-dashboard-category.verify.ts: ok");
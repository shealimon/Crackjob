/**
 * Self-check for the scoring code and the reference dataset. No network.
 *   npx --yes tsx benchmarks/stt-accuracy/metrics.verify.ts
 */
import assert from "node:assert/strict";
import { LENGTH_BUCKET_LABEL, QUESTIONS, lengthBucket, wordCount, type LengthBucket } from "./dataset";
import { scoreTranscript } from "./metrics";
import { normalizeText } from "./normalize";

const failures: string[] = [];
function errorsBetween(a: string, b: string) {
  const score = scoreTranscript({ reference: a, hypothesis: b });
  return score.substitutions + score.deletions + score.insertions;
}
function same(a: string, b: string) {
  if (errorsBetween(a, b) !== 0 || errorsBetween(b, a) !== 0) {
    failures.push(`expected same: "${a}" [${normalizeText(a)}] vs "${b}" [${normalizeText(b)}]`);
  }
}
function differs(a: string, b: string) {
  if (errorsBetween(a, b) === 0) {
    failures.push(`expected different: "${a}" vs "${b}" [${normalizeText(b)}]`);
  }
}

// Formatting only — must not count as an error.
same("What is C#?", "what is c sharp");
same("What is .NET?", "What is dot net?");
same("ASP.NET Core", "asp dot net core");
same("ASP.NET Core", "ASP. Net Core");
same("C++ and Rust", "c plus plus and rust");
same("Node.js", "node js");
same("Node.js", "NodeJS");
same("CI/CD pipeline", "C I C D pipeline");
same("CI/CD pipeline", "CICD pipeline");
same("10,000 requests", "ten thousand requests");
same("10 million records", "ten million records");
same("10 million records", "10,000,000 records");
same("1,500 requests", "fifteen hundred requests");
same("1,500 requests", "one thousand five hundred requests");
same("99.99 percent", "99.99%");
same("99.99 percent", "ninety nine point nine nine percent");
same("15,999.50", "fifteen thousand nine hundred ninety nine point five zero");
same("Use == to compare", "use double equals to compare");
same("x >= 10", "x greater than or equal to ten");
same("A + B", "a plus b");
same("employee_id", "employee underscore id");
same("192.168.1.10", "192 dot 168 dot 1 dot 10");
same("minus 40 degrees", "-40 degrees");
same("negative 273.15", "-273.15");
same("2,000 dollars", "$2,000");
same("O(log n)", "O of log n");
same("e-commerce", "ecommerce");
same("e-commerce", "e commerce");
same("three projects", "3 projects");
same("Python 3.11", "python three point eleven");
same("optimise the query", "optimize the query");
same("port 8080", "port 8080.");
same("twenty three", "23");
same("two thousand twenty four", "2024");

// Real recognition errors — must stay different.
differs("10,000 requests", "1,000 requests");
differs("15 minutes", "50 minutes");
differs("99.99 percent", "99.9 percent");
differs("What is C#?", "What is C?");
differs("What is Java?", "What is JavaScript?");
differs("Python 2", "Python 3");
differs("PostgreSQL", "MySQL");
differs("192.168.1.10", "192.168.1.1");
differs("left join", "left joint");
differs("not equal to 0", "equal to 0");
differs("port 443", "port 4 4 3 3");

assert.deepEqual(failures, [], failures.join("\n"));

// Scoring.
{
  const score = scoreTranscript({
    reference: "Design a rate limiter that can handle 10,000 requests per second.",
    hypothesis: "design a rate limiter that can handle ten thousand requests per second",
    critical: [{ kind: "number", text: "10,000" }],
  });
  assert.equal(score.wer, 0);
  assert.equal(score.cer, 0);
  assert.equal(score.criticalRecognised, 1);
  assert.equal(score.critical[0]!.written, false, "written form 10,000 is absent");
  assert.equal(score.pass, true);
}
{
  const score = scoreTranscript({
    reference: "Design a rate limiter that can handle 10,000 requests per second.",
    hypothesis: "Design a rate limiter that can handle 1,000 requests per second.",
    critical: [{ kind: "number", text: "10,000" }],
  });
  assert.equal(score.substitutions, 1);
  assert.equal(score.criticalRecognised, 0);
  assert.equal(score.pass, false, "a wrong number fails even at low WER");
}
{
  const score = scoreTranscript({
    reference: "What is the difference between a process and a thread?",
    hypothesis: "the difference between a process and a thread?",
  });
  assert.equal(score.deletions, 2);
  assert.equal(score.startPreserved, false);
  assert.equal(score.complete, false);
  assert.equal(score.pass, false);
}
{
  const score = scoreTranscript({
    reference: "How do you scale the back end?",
    hypothesis: "How do you scale the backend?",
  });
  assert.equal(score.wer, 0, "compound split is not an error");
}
{
  const score = scoreTranscript({
    reference: "What is Java?",
    hypothesis: "What is JavaScript?",
    critical: [{ kind: "language", text: "Java" }],
  });
  assert.equal(score.criticalRecognised, 0, "Java must not match inside JavaScript");
  assert.equal(score.pass, false);
}
{
  const score = scoreTranscript({ reference: "Why?", hypothesis: "" });
  assert.equal(score.wer, 1);
  assert.equal(score.pass, false);
}
{
  const score = scoreTranscript({
    reference: "Explain polymorphism.",
    hypothesis: "Explain polymorphism. Explain polymorphism.",
  });
  assert.equal(score.insertions, 2, "repeated words count as insertions");
  assert.equal(score.pass, false);
}
{
  const score = scoreTranscript({
    reference: "um so what is uh a deadlock",
    hypothesis: "So what is a deadlock?",
    options: { dropFillers: true },
  });
  assert.equal(score.wer, 0);
}

// Dataset: ids unique, every critical token is present in its own reference,
// and the TTS text carries the same words as the reference.
const ids = new Set<string>();
const buckets: Record<LengthBucket, number> = { very_short: 0, short: 0, medium: 0, long: 0, very_long: 0, extended: 0 };
for (const question of QUESTIONS) {
  assert.ok(!ids.has(question.id), `duplicate id ${question.id}`);
  ids.add(question.id);
  const words = wordCount(question.reference);
  assert.ok(words >= 1 && words <= 100, `${question.id} has ${words} words`);
  buckets[lengthBucket(words)] += 1;

  const self = scoreTranscript({
    reference: question.reference,
    hypothesis: question.reference,
    critical: question.critical,
  });
  assert.equal(self.wer, 0, `${question.id} self WER`);
  for (const item of self.critical) {
    assert.ok(item.recognised, `${question.id}: critical "${item.text}" not found in its own reference`);
  }
  if (question.spoken) {
    const spoken = scoreTranscript({
      reference: question.reference,
      hypothesis: question.spoken,
      critical: question.critical,
    });
    assert.equal(spoken.wer, 0, `${question.id}: spoken form differs: ${spoken.errors.join(" ")}`);
    assert.equal(spoken.criticalRecognised, spoken.criticalTotal, `${question.id}: spoken form loses a critical token`);
  }
}
for (const bucket of Object.keys(buckets) as LengthBucket[]) {
  assert.ok(buckets[bucket] >= 5, `${LENGTH_BUCKET_LABEL[bucket]} has only ${buckets[bucket]} questions`);
}

console.log(`metrics.verify OK — ${QUESTIONS.length} questions`);
for (const bucket of Object.keys(buckets) as LengthBucket[]) {
  console.log(`  ${LENGTH_BUCKET_LABEL[bucket]}: ${buckets[bucket]}`);
}

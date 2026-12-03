/**
 * Multi Screenshot must be direct-answer, never DSA/HLD/LLD phased,
 * and must stitch every frame before choosing an answer shape.
 * Run: npx tsx src/lib/multi-screenshot-direct.verify.ts
 */
import {
  assembleSolveUserText,
  dedupeScreenshotPayloads,
  multiScreenshotFrameLabel,
  multiScreenshotLeadText,
} from "./ai";
import { selectSolveSystemPrompt } from "./prompts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const multi = assembleSolveUserText({
  mode: "auto",
  source: "screenshot",
  imageBase64: "a",
  imageBase64s: ["a", "b"],
  companyType: "service",
});
const single = assembleSolveUserText({
  mode: "auto",
  source: "screenshot",
  imageBase64: "x",
  companyType: "service",
});

assert(/MULTI SCREENSHOT — DIRECT FULL ANSWER/.test(multi), "multi: direct-answer block");
assert(!/ON-SCREEN CODING/.test(multi), "multi: no service DSA screen block");
assert(!/CODING \/ DSA — CANDIDATE-LED OPENING/.test(multi), "multi: no product DSA opening");
assert(/please share/i.test(multi), "multi: forbids please-share phrasing");
assert(/Step 1: Approach/.test(multi), "multi: forbids DSA step headings");
assert(!/MULTI SCREENSHOT — DIRECT FULL ANSWER/.test(single), "single: no multi direct block");
assert(/ON-SCREEN CODING/.test(single), "single service: DSA screen block unchanged");

const sys = selectSolveSystemPrompt({
  imageBase64: "a",
  imageBase64s: ["a", "b"],
  companyType: "service",
});
assert(/MULTI SCREENSHOT TURN/.test(sys), "system: multi calibration");
assert(!/six step headings/.test(sys), "system multi: no DSA six-step router");
assert(!/ask only the essential questions/.test(sys), "system: no product DSA clarify lead");

const sysSingle = selectSolveSystemPrompt({
  imageBase64: "x",
  companyType: "service",
});
assert(/service-based DSA strategy/.test(sysSingle), "system single service: DSA lead kept");

assert(!/empty-list issue/.test(multi), "multi: no payroll empty-list template");
assert(!/highest-paid/.test(multi), "multi: no payroll highest-paid template");
assert(!/process_payroll/.test(multi), "multi: no payroll method template");
assert(!/This is NOT a Coding\/DSA round/.test(multi), "multi: coding tasks are still answered");

const rules: Array<[RegExp, string]> = [
  [/continues on the next image/, "code may continue on the next screenshot"],
  [/including the last one/, "the task may appear only on the last screenshot"],
  [/Exact duplicate frames/, "duplicate frames are the same content"],
  [/preserve its business rules/, "existing business rules stay"],
  [/Do not drop behavior/, "do not remove behavior to shorten the answer"],
  [/every explicit requirement is covered/, "requirement coverage before the reply"],
  [/Do not invent the missing part/, "unreadable content is not invented"],
  [/Do not force code/, "non-coding tasks are not forced into code"],
  [/calculation that produces the result/, "numeric tasks show the calculation"],
  [/WHERE versus HAVING/, "SQL checks joins, filters, and grouping"],
  [/Do not invent columns/, "SQL does not invent schema"],
  [/walk the query against those rows/, "SQL is checked against visible sample rows"],
  [/HTTP methods/, "API details are copied as shown"],
  [/API or database contracts/, "existing API contracts stay"],
  [/Design or architecture/, "design questions get a design answer"],
  [/find bugs/, "debugging names the root cause"],
  [/smallest fix/, "debugging keeps the smallest correct change"],
  [/concurrency, locks, idempotency, or security when the task is about those/, "concurrency only when the task needs it"],
  [/must describe the same behavior/, "explanation matches the solution"],
  [/Do not claim you ran or tested the code/, "no false claim that code was executed"],
  [/Keep indentation/, "code structure is preserved across frames"],
];
for (const [pattern, label] of rules) {
  assert(pattern.test(multi), `multi rule: ${label}`);
  assert(!pattern.test(single), `single unchanged: ${label}`);
}

const multiSql = assembleSolveUserText({
  mode: "auto",
  source: "screenshot",
  imageBase64: "a",
  imageBase64s: ["a", "b", "c"],
  companyType: "service",
  databaseLanguage: "PostgreSQL",
});
assert(/Settings database language is PostgreSQL/.test(multiSql), "multi SQL: settings engine when screens name none");
assert(
  /only when the combined task is SQL or database work/.test(multiSql),
  "multi SQL: settings engine does not apply to non-SQL tasks",
);
const singleSql = assembleSolveUserText({
  mode: "auto",
  source: "screenshot",
  imageBase64: "x",
  companyType: "service",
  databaseLanguage: "PostgreSQL",
});
assert(!/Settings database language is PostgreSQL/.test(singleSql), "single: database settings line not added");
assert(/ON-SCREEN CODING/.test(singleSql), "single service with database setting: DSA screen block unchanged");

const interactiveSingle = assembleSolveUserText({
  mode: "auto",
  source: "screenshot",
  imageBase64: "x",
  interactiveHandsOn: true,
  companyType: "service",
});
assert(!/ONE COMBINED TASK/.test(interactiveSingle), "interactive single: no multi instruction");
const interactiveMulti = assembleSolveUserText({
  mode: "auto",
  source: "screenshot",
  imageBase64: "a",
  imageBase64s: ["a", "b"],
  interactiveHandsOn: true,
  companyType: "service",
});
assert(/ONE COMBINED TASK/.test(interactiveMulti), "interactive multi: stitching instruction");
assert(!/ON-SCREEN CODING/.test(interactiveMulti), "interactive multi: no DSA screen block");

assert(
  dedupeScreenshotPayloads(["a", "a", "b", "a"]).join(",") === "a,b",
  "dedupe: first-seen order, exact duplicates dropped",
);
assert(
  dedupeScreenshotPayloads(["shot-1", "shot-2"]).join(",") === "shot-1,shot-2",
  "dedupe: distinct frames stay in capture order",
);

const label = multiScreenshotFrameLabel(2, 4);
assert(/IMAGE 3 of 4/.test(label), "frame label: 1-based capture order");
assert(/continue code, schema, data, or instructions/.test(label), "frame label: continuation");
assert(/only frame that states the task/.test(label), "frame label: task may be on this frame");

const lead = multiScreenshotLeadText("BODY", 3, 2);
assert(lead.startsWith("BODY\n\nThere are 2 attached images"), "lead: unique frames announced");
assert(/3 captured, 2 unique/.test(lead), "lead: exact duplicates called out");
assert(/Do not stop after IMAGE 1/.test(lead), "lead: do not answer from the first frame");
const leadAll = multiScreenshotLeadText("BODY", 2, 2);
assert(!/omitted/.test(leadAll), "lead: no duplicate note when every frame is unique");

assert(/last image/.test(sys), "system multi: last image can hold the task");
assert(/Do not force code/.test(sys), "system multi: do not force code");
assert(/smallest correct change/.test(sys), "system multi: preserve existing behavior");
assert(!/empty-list/.test(sys), "system multi: no payroll template");
assert(!/six step headings/.test(sys), "system multi: no DSA six-step router");

console.log("multi-screenshot-direct.verify: all checks passed");

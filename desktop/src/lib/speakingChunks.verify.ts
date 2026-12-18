/**
 * Run: npx tsx src/lib/speakingChunks.verify.ts
 */
import { stripUnspeakableLead, toSpeakingChunks } from "./speakingChunks";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const RAW = `The question is "What are solid principles", which in a software interview almost always means SOLID principles in object-oriented design. I'll answer that.

SOLID is a set of five object-oriented design principles that help keep code maintainable and easy to extend.

Single Responsibility means a class should have one reason to change.

\`\`\`python
class Order:
    pass
\`\`\`

Here Order depends on the abstraction.`;

const cleaned = stripUnspeakableLead(RAW);
assert(!/the question is/i.test(cleaned), "question restatement is removed");
assert(!/i'll answer that/i.test(cleaned), "I'll answer that is removed");
assert(cleaned.startsWith("SOLID is a set"), "first kept line is the answer");
assert(cleaned.includes("class Order"), "code example stays");
assert(cleaned.includes("Here Order depends"), "line after the example stays");

const behavioral = stripUnspeakableLead(
  "I will answer the on-call page within five minutes. Then I tell the team what broke.",
);
assert(behavioral.startsWith("I will answer the on-call"), "a real spoken sentence stays");

const shown = toSpeakingChunks(RAW).filter((chunk) => chunk.kind === "prose").map((chunk) => chunk.text);
assert(shown[0]?.startsWith("SOLID is a set"), "screen starts on the spoken answer");
assert(!shown.some((line) => /the question is/i.test(line)), "screen never shows the question line");

// ── Numbered step headings are section headers whatever their length ──────────
const STEPS = `**Step 1: Approach / Logic**

I scan the array once with a hash map.

**Step 2: Optimized / Brute Force Code**

**Approach Type: Optimized Solution**`;
const stepSections = toSpeakingChunks(STEPS).filter((chunk) => chunk.kind === "section").map((chunk) => chunk.label);
assert(
  JSON.stringify(stepSections) ===
    JSON.stringify(["STEP 1: APPROACH / LOGIC", "STEP 2: APPROACH TYPE: OPTIMIZED SOLUTION"]),
  "Step 2 merges with the approach label into one section header",
);
const bothApproaches = toSpeakingChunks(`**Step 2: Optimized / Brute Force Code**

**Approach Type: Brute Force Solution**

**Approach Type: Optimized Solution**`)
  .filter((chunk) => chunk.kind === "section")
  .map((chunk) => chunk.label);
assert(
  JSON.stringify(bothApproaches) ===
    JSON.stringify(["STEP 2: APPROACH TYPE: BRUTE FORCE SOLUTION", "STEP 2: APPROACH TYPE: OPTIMIZED SOLUTION"]),
  "both-solutions: each approach label becomes its own Step 2 header",
);
assert(
  !toSpeakingChunks(STEPS).some((chunk) => chunk.kind === "prose" && chunk.text.includes("**Step")),
  "no step heading is left as a bold prose line",
);
assert(
  toSpeakingChunks("**This is a long bold sentence that is not a heading at all**")[0]?.kind === "prose",
  "a long bold line that is not a step stays prose",
);

// ── Markdown tables (dry-run traces) ──────────────────────────────────────────
const DRY_RUN = `**Step 3: Dry Run**

Input: \`nums = [2, 7, 11]\`, \`target = 9\`.

| i | complement | seen | Action |
|---|---:|---|---|
| 0 | 7 | \`{}\` | Store 2 |
| 1 | 2 | \`{2: 0}\` | Return \`[0, 1]\` |

Output: \`[0, 1]\`.`;
const dry = toSpeakingChunks(DRY_RUN);
const table = dry.find((chunk) => chunk.kind === "table");
assert(table, "a pipe table becomes a table chunk");
assert(JSON.stringify(table.header) === JSON.stringify(["i", "complement", "seen", "Action"]), "table header cells");
assert(table.rows?.length === 2, "divider row is not a body row");
assert(JSON.stringify(table.rows?.[1]) === JSON.stringify(["1", "2", "`{2: 0}`", "Return `[0, 1]`"]), "table body cells keep inline code");
assert(dry.some((chunk) => chunk.kind === "prose" && chunk.text.startsWith("Input:")), "line before the table stays prose");
assert(dry.some((chunk) => chunk.kind === "prose" && chunk.text.startsWith("Output:")), "line after the table stays prose");
assert(!dry.some((chunk) => chunk.kind !== "table" && chunk.text.includes("|")), "no table row leaks into prose");

// No blank line around the table, and no divider row.
const tight = toSpeakingChunks("Input: n = 9.\n| divisor | Action |\n| 2 | continue |\n| 3 | return false |\nOutput: false.");
assert(tight.map((chunk) => chunk.kind).join(",") === "prose,table,prose", "table is split from adjacent lines");
assert(tight[1].header?.[0] === "divisor" && tight[1].rows?.length === 2, "table without a divider keeps its first row as header");

// Pipes inside code, escaped pipes, and "||" stay inside their cell.
const piped = toSpeakingChunks("| check | Action |\n|---|---|\n| `a | b` | bitwise |\n| x \\| y | escaped |\n| a || b | logical |").find(
  (chunk) => chunk.kind === "table",
);
assert(piped?.rows?.[0]?.[0] === "`a | b`", "pipe inside inline code stays in the cell");
assert(piped?.rows?.[1]?.[0] === "x | y", "escaped pipe stays in the cell");
assert(piped?.rows?.[2]?.[0] === "a || b" && piped.rows[2].length === 2, "logical OR stays in the cell");

// Ordinary prose with a pipe is not a table.
const pipeProse = toSpeakingChunks("In bash I chain commands like ps aux | grep java. The logical OR is a || b.");
assert(pipeProse.every((chunk) => chunk.kind !== "table"), "a pipe inside a sentence is not a table");
assert(toSpeakingChunks("| just one odd line").every((chunk) => chunk.kind !== "table"), "one stray pipe line is not a table");
assert(
  toSpeakingChunks("| a | b |\n| only one cell here").every((chunk) => chunk.kind !== "table"),
  "ragged pipe lines without a divider are not a table",
);

// Streaming: at every prefix, table rows are a table — never a raw "| … |" prose line.
const streamText = DRY_RUN;
for (let cut = 1; cut <= streamText.length; cut += 1) {
  for (const prefix of [streamText.slice(0, cut), streamText.slice(0, cut).trim()]) {
    const partial = toSpeakingChunks(prefix, true);
    assert(
      !partial.some((chunk) => chunk.kind !== "table" && chunk.kind !== "gap" && chunk.text.trim().startsWith("|")),
      `streaming prefix ${cut} shows no raw table row`,
    );
    assert(
      !partial.some((chunk) => chunk.kind === "table" && (chunk.rows ?? []).some((row) => row.every((cell) => /^:?-*:?$/.test(cell)))),
      `streaming prefix ${cut} shows no divider as a body row`,
    );
  }
}

// Dotted names in a CV intro must stay on their sentence, not start a new line.
const INTRO = `I am a Full Stack .NET Developer, currently working as a Software Developer at Focus Softnet Private Limited. I build and maintain enterprise applications, including retail and restaurant point-of-sale systems, using C#, ASP.NET Core, ASP.NET MVC, SQL Server, React, and TypeScript.

My work spans backend APIs and data access, responsive frontend components, and SQL query and stored procedure optimization. I also contribute to code reviews, testing, deployment, debugging, and production support with Agile teams. I apply OOP and SOLID principles to keep solutions reusable and maintainable, and I have mentored junior developers.

I hold a B.Sc. in Computers from Osmania University, and I am interested in continuing to build reliable full-stack applications while taking ownership across development and delivery.`;
const introLines = toSpeakingChunks(INTRO)
  .filter((chunk) => chunk.kind === "prose")
  .map((chunk) => chunk.text);
assert(introLines.length === 6, `CV intro stays six sentences (got ${introLines.length})`);
assert(introLines[0]?.includes("Full Stack .NET Developer"), ".NET stays in the opening sentence");
assert(introLines[1]?.includes("ASP.NET Core, ASP.NET MVC"), "ASP.NET stays in the stack sentence");
assert(introLines[5]?.startsWith("I hold a B.Sc. in Computers"), "B.Sc. stays in the education sentence");
assert(
  !introLines.some((line) => /^(?:NET\b|Sc\.|in Computers)/.test(line)),
  "no line starts on a broken .NET or B.Sc. fragment",
);

const jsLines = toSpeakingChunks(
  "I use Node.js and React. I also use Vue.js. Both ship in production.",
)
  .filter((chunk) => chunk.kind === "prose")
  .map((chunk) => chunk.text);
assert(
  JSON.stringify(jsLines) ===
    JSON.stringify(["I use Node.js and React.", "I also use Vue.js.", "Both ship in production."]),
  "Node.js does not split the sentence",
);

const degreeLines = toSpeakingChunks("I have a B.Sc. I also have an M.Sc. Both are from Osmania University.")
  .filter((chunk) => chunk.kind === "prose")
  .map((chunk) => chunk.text);
assert(
  JSON.stringify(degreeLines) ===
    JSON.stringify(["I have a B.Sc.", "I also have an M.Sc.", "Both are from Osmania University."]),
  "a degree at the end of a sentence still starts the next sentence",
);

const usLines = toSpeakingChunks("I worked with a U.S. team. I shipped the API. The stores call it at checkout.")
  .filter((chunk) => chunk.kind === "prose")
  .map((chunk) => chunk.text);
assert(usLines[0] === "I worked with a U.S. team.", "U.S. stays inside the sentence");
assert(usLines[1] === "I shipped the API.", "the next sentence after U.S. still breaks");

const vsLines = toSpeakingChunks("A list vs. Redis grows differently. Then we stop. That is the tradeoff.")
  .filter((chunk) => chunk.kind === "prose")
  .map((chunk) => chunk.text);
assert(vsLines[0] === "A list vs. Redis grows differently.", "vs. stays inside the sentence");

console.log("speakingChunks.verify: all checks passed");

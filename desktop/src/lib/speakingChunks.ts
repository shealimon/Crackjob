/** Split answer text into short speakable visual chunks for live interview reading. */

export type SpeakingChunkKind =
  | "prose"
  | "bullet"
  | "example"
  | "followup"
  | "gap"
  | "section"
  | "table";

export type SpeakingChunk = {
  kind: SpeakingChunkKind;
  text: string;
  /** Optional lead-in shown above example body (e.g. "Example") */
  label?: string;
  /** Table only: header cells (empty when the table has no header row). */
  header?: string[];
  /** Table only: body rows, one array of cells per row. */
  rows?: string[][];
};

/** Interview section label names (DSA / system design / LLD / backend). */
const SECTION_NAMES =
  "UNDERSTANDING|RESTATEMENT|APPROACH|IMPLEMENTATION|SOLUTION|CODE|PSEUDOCODE|WALKTHROUGH|BRUTE\\s*FORCE|OPTIMAL(?:\\s+APPROACH)?|TIME\\s*COMPLEXITY|SPACE\\s*COMPLEXITY|WHY(?:\\s+[A-Z][\\w\\s/+-]{0,40})?|COMPLEXITY|EDGE\\s*CASES?|DRY\\s*RUN|FOLLOW[- ]?UPS?|INTERVIEW\\s+FOLLOW[- ]?UPS?|INTERVIEW\\s+NOTES?|REQUIREMENTS|USE\\s*CASES?|ASSUMPTIONS|CAPACITY|API|APIS|DATA\\s*MODEL|ARCHITECTURE|HIGH[- ]?LEVEL(?:\\s+ARCHITECTURE)?|COMPONENTS|DATA\\s*FLOW|DATABASE|STORAGE|SCALING|SCALABILITY|RELIABILITY|TRADE[- ]?OFFS?|BOTTLENECKS?|CORE\\s*ENTITIES|ENTITIES|CLASSES(?:\\s*&\\s*RESPONSIBILITIES)?|RESPONSIBILITIES|KEY\\s*APIS?(?:\\s*\\/?\\s*METHODS)?|METHODS|RELATIONSHIPS|MAIN\\s*FLOWS?|FLOWS?|EXTENSIONS|DIRECT\\s+ANSWER|EXPLANATION|EXAMPLE|CAVEAT|IMPORTANT\\s+TRADE[- ]?OFF|GOTCHA|WHEN\\s+I(?:'?D| WOULD)\\s+PICK|WHEN\\s+TO\\s+USE|WHEN\\s+I(?:'?D| WOULD)\\s+(?:CHOOSE|USE)|SUMMARY|KEY\\s+DIFFERENCE|KEY\\s+DIFFERENCES";

/** Whole-line heading, optional trailing colon (no body on same line). */
const SECTION_HEADING_ONLY = new RegExp(`^(${SECTION_NAMES})\\s*:?\\s*$`, "i");

/** Heading with body after a required colon. */
const SECTION_HEADING_INLINE = new RegExp(`^(${SECTION_NAMES})\\s*:\\s+(.+)$`, "i");

/** Words that look like sentence openers — never treat as topic headings. */
const TOPIC_OPENER_BLOCK =
  /^(I|I'm|I've|I'd|So|Yes|No|Well|And|But|Or|The|A|An|It|It's|We|We're|You|This|That|Here|There|Also|Then|Next|First|Second|Third|Finally|For|If|When|While|Because|Since|Actually|Basically|Basically,|Okay|Ok|Right|Now|In|On|At|To|With|From|My|Our)\b/i;

const LEGACY_SECTION_LABEL =
  /^(Say first|Theory|Example|Gotcha|When|Follow-up|Why|Time\s*\/\s*space|Time:|Space:|Edges|Voice)\s*:\s*(.*)$/i;

const EXAMPLE_START =
  /^(for example|for instance|say (?:we(?:'re| are)|you|i)|an easy way to think|a simple example|one example|consider (?:this|a)|imagine|take (?:the case|a case)|suppose)\b/i;

const EXAMPLE_LABEL_PREFIX = /^(?:\*{0,2}example\*{0,2}|ex)\s*[:—–-]\s*/i;

const TRANSITION_START =
  /^(first|second|third|finally|next|then|also|after that|on the other hand|by contrast|in contrast|whereas|meanwhile|conversely|the main|another|optimized|brute force|edge case|the (?:main )?lesson|so (?:the|we|i)|that (?:way|allowed|gave|means))\b/i;

/** Leading term used to detect A-vs-B sentences mashed into one paragraph. */
const LEADING_TERM =
  /^(?:[-•*]\s+)?(?:the\s+)?(?:\*\*([^*]+)\*\*|`([^`]+)`|([A-Z][A-Z0-9_]{1,24})\b)/i;

const SENTENCE_RE = /[^.!?]+(?:[.!?]+["']?|$)/g;

/** Stands in for a period that belongs to a name (".NET", "B.Sc."), not a sentence end. */
const KEPT_DOT = "\uE000";

/**
 * Words that start a new spoken sentence after an initialism.
 * "U.S. Army" stays one line; "U.S. I also…" still breaks.
 */
const NEW_SENTENCE_START =
  "I|We|They|He|She|It|The|This|That|These|Those|Then|So|And|But|My|Our|His|Her|Their|After|When|If|Yes|No";

const SECTION_DISPLAY: Record<string, string> = {
  understanding: "UNDERSTANDING",
  restatement: "UNDERSTANDING",
  approach: "APPROACH",
  implementation: "IMPLEMENTATION",
  solution: "SOLUTION",
  code: "CODE",
  pseudocode: "PSEUDOCODE",
  walkthrough: "WALKTHROUGH",
  "brute force": "BRUTE FORCE",
  optimal: "OPTIMAL",
  "optimal approach": "OPTIMAL",
  "time complexity": "TIME COMPLEXITY",
  "space complexity": "SPACE COMPLEXITY",
  complexity: "COMPLEXITY",
  "edge cases": "EDGE CASES",
  "edge case": "EDGE CASES",
  "dry run": "DRY RUN",
  "follow-up": "FOLLOW-UP",
  "follow-ups": "FOLLOW-UP",
  followups: "FOLLOW-UP",
  "interview follow-up": "FOLLOW-UP",
  "interview follow-ups": "FOLLOW-UP",
  "interview notes": "FOLLOW-UP",
  requirements: "REQUIREMENTS",
  "use cases": "USE CASES",
  "use case": "USE CASES",
  assumptions: "ASSUMPTIONS",
  capacity: "CAPACITY",
  api: "API",
  apis: "API",
  "data model": "DATA MODEL",
  architecture: "ARCHITECTURE",
  "high-level": "ARCHITECTURE",
  "high-level architecture": "ARCHITECTURE",
  "high level": "ARCHITECTURE",
  "high level architecture": "ARCHITECTURE",
  components: "COMPONENTS",
  "data flow": "DATA FLOW",
  database: "STORAGE",
  storage: "STORAGE",
  scaling: "SCALING",
  scalability: "SCALING",
  reliability: "RELIABILITY",
  "trade-offs": "TRADE-OFFS",
  "trade-off": "TRADE-OFFS",
  tradeoffs: "TRADE-OFFS",
  bottlenecks: "BOTTLENECKS",
  bottleneck: "BOTTLENECKS",
  "core entities": "CORE ENTITIES",
  entities: "CORE ENTITIES",
  classes: "CLASSES",
  "classes & responsibilities": "CLASSES",
  responsibilities: "RESPONSIBILITIES",
  "key apis": "KEY APIS",
  "key api": "KEY APIS",
  "key apis / methods": "KEY APIS",
  "key methods": "KEY APIS",
  methods: "KEY APIS",
  relationships: "RELATIONSHIPS",
  "main flows": "MAIN FLOWS",
  "main flow": "MAIN FLOWS",
  flows: "MAIN FLOWS",
  flow: "MAIN FLOWS",
  extensions: "EXTENSIONS",
  "direct answer": "DIRECT ANSWER",
  explanation: "EXPLANATION",
  example: "EXAMPLE",
  caveat: "CAVEAT",
  "important trade-off": "CAVEAT",
  gotcha: "GOTCHA",
  "when i'd pick": "WHEN I'D PICK",
  "when id pick": "WHEN I'D PICK",
  "when i would pick": "WHEN I'D PICK",
  "when to use": "WHEN TO USE",
  "when i'd choose": "WHEN I'D PICK",
  "when i would choose": "WHEN I'D PICK",
  "when i'd use": "WHEN TO USE",
  "when i would use": "WHEN TO USE",
  summary: "SUMMARY",
  "key difference": "KEY DIFFERENCE",
  "key differences": "KEY DIFFERENCES",
};

/** "Step 2: Optimized / Brute Force Code" — a numbered step heading, whatever its word count. */
const STEP_HEADING_LABEL = /^step\s+\d+\s*[:.–—-]\s*\S/i;

/** Service DSA Step 2 generic heading before the approach-specific label (overlay merges the pair). */
const STEP2_CODE_HEADING = /^STEP 2:\s*OPTIMIZED\s*\/\s*BRUTE FORCE CODE$/i;
const APPROACH_TYPE_HEADING = /^APPROACH TYPE:\s*.+$/i;
const STEP2_APPROACH_MERGED = /^STEP 2:\s*APPROACH TYPE:\s*.+$/i;

function titleCaseWords(text: string): string {
  return text
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.replace(/^\w/, (c) => c.toUpperCase()))
    .join(" ");
}

/** One overlay heading: "Step 2: Approach Type: Optimized Solution" (from the approach label line). */
function mergeStep2ApproachSectionLabel(approachLabel: string): string {
  const rest = approachLabel.replace(/^APPROACH TYPE:\s*/i, "").trim();
  return normalizeSectionLabel(`Step 2: Approach Type: ${titleCaseWords(rest)}`);
}

/** Drop the redundant Step-2 + Approach-Type pair; prefix lone approach labels with Step 2. */
function mergeStep2ApproachHeadings(chunks: SpeakingChunk[]): SpeakingChunk[] {
  const out: SpeakingChunk[] = [];
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    if (chunk.kind !== "section" || !chunk.label) {
      out.push(chunk);
      continue;
    }
    if (STEP2_APPROACH_MERGED.test(chunk.label)) {
      out.push(chunk);
      continue;
    }
    if (STEP2_CODE_HEADING.test(chunk.label)) {
      let j = i + 1;
      while (j < chunks.length && chunks[j].kind === "gap") j += 1;
      const next = chunks[j];
      if (next?.kind === "section" && next.label && APPROACH_TYPE_HEADING.test(next.label)) {
        const merged = mergeStep2ApproachSectionLabel(next.label);
        out.push({ kind: "section", text: merged, label: merged });
        i = j;
        continue;
      }
    }
    if (APPROACH_TYPE_HEADING.test(chunk.label)) {
      const merged = mergeStep2ApproachSectionLabel(chunk.label);
      out.push({ kind: "section", text: merged, label: merged });
      continue;
    }
    out.push(chunk);
  }
  return out;
}

/** Detect comparison / topic headings the model puts on their own line (TCP, List, REST…). */
function detectTopicHeading(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed || /^[-•*]\s+/.test(trimmed)) return null;

  const boldOnly = trimmed.match(/^\*\*([^*]+)\*\*:?\s*$/);
  if (boldOnly) {
    const label = boldOnly[1].replace(/\s+/g, " ").trim();
    if (label && wordCount(label) <= 6) return label;
    if (label.length <= 72 && STEP_HEADING_LABEL.test(label)) return label;
  }

  const mdHeading = trimmed.match(/^#{1,6}\s+(.+?)\s*:?\s*$/);
  if (mdHeading) {
    const label = mdHeading[1].replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
    if (label && wordCount(label) <= 6) return label;
  }

  // "TCP:" or "REST API:" with no body on the same line
  const titleColon = trimmed.match(/^([A-Za-z0-9][\w+#./\s&'-]{0,40}?):\s*$/);
  if (titleColon) {
    const label = titleColon[1].replace(/\s+/g, " ").trim();
    if (label && wordCount(label) <= 5 && !TOPIC_OPENER_BLOCK.test(label)) {
      return label;
    }
  }

  // Short standalone topic line: LIST / TCP / Hash Map (no sentence punctuation)
  if (
    wordCount(trimmed) <= 4 &&
    trimmed.length <= 36 &&
    !/[.!?…]["']?$/.test(trimmed) &&
    !/[,;:]/.test(trimmed) &&
    !TOPIC_OPENER_BLOCK.test(trimmed) &&
    /^[A-Za-z0-9`]/.test(trimmed)
  ) {
    const cleaned = trimmed.replace(/^`|`$/g, "").replace(/\*\*/g, "").trim();
    const words = cleaned.split(/\s+/).filter(Boolean);
    // Every word must look like a title token (ALL CAPS, Title Case, or code-ish) —
    // rejects mid-stream fragments like "Lists over-allocate so".
    const titleish = words.every((word) =>
      /^(?:[A-Z]{2,}|\d+[A-Za-z]?|[A-Z][a-z0-9+#./'-]*|[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)+)$/.test(
        word,
      ),
    );
    if (cleaned && titleish && !SECTION_HEADING_ONLY.test(cleaned)) {
      return cleaned;
    }
  }

  return null;
}

function normalizeSectionLabel(raw: string): string {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  const key = cleaned.toLowerCase();
  if (SECTION_DISPLAY[key]) return SECTION_DISPLAY[key];
  if (/^why\b/i.test(cleaned)) {
    return cleaned.toUpperCase();
  }
  return cleaned.toUpperCase();
}

function leadingTerm(sentence: string): string | null {
  const match = sentence.trim().match(LEADING_TERM);
  if (!match) return null;
  return (match[1] || match[2] || match[3] || "").trim().toLowerCase() || null;
}

function wordCount(text: string) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function stripBulletPrefix(line: string) {
  return line.trim().replace(/^[-•*]\s+/, "").trim();
}

/** True when a "- " line is a real list/step, not a speakable sentence the model wrongly bulleted. */
function isListStyleBullet(rawLine: string): boolean {
  const trimmed = rawLine.trim();
  if (!/^[-•*]\s+/.test(trimmed)) return false;
  const t = stripBulletPrefix(trimmed);
  if (/^(step\s*\d+|first|second|third|fourth|finally|then|next)\b/i.test(t)) return true;
  if (/^(approach|complexity|edge cases?|trade[- ]?offs?|testing|optimization)\s*:/i.test(t)) {
    return true;
  }
  if (
    /^(I['']m|I am|I['']d|I will|I have|I work|I worked|Currently|So,|Well,|My |After |Before |Now |The )/i.test(
      t,
    )
  ) {
    return false;
  }
  if (wordCount(t) >= 14) return false;
  if (/[.!?]["']?$/.test(t) && wordCount(t) >= 6) return false;
  return wordCount(t) <= 8;
}

/** Model narration the candidate must not say. Reading it aloud gets them rejected. */
function isUnspeakableLead(sentence: string): boolean {
  const s = sentence.trim();
  if (!s) return false;
  if (/^(?:so )?(?:the|this) question (?:is|was|asks|says|means)\b/i.test(s)) return true;
  if (/^(?:they(?:'re| are)|what they(?:'re| are)) asking\b/i.test(s)) return true;
  if (/^i(?:'ll| will| am going to) answer (?:that|this|it)\b/i.test(s)) return true;
  return false;
}

/** Drop a leading "The question is… I'll answer that." The first kept sentence is the answer. */
export function stripUnspeakableLead(text: string): string {
  const fenceAt = text.indexOf("```");
  const head = fenceAt === -1 ? text : text.slice(0, fenceAt);
  const tail = fenceAt === -1 ? "" : text.slice(fenceAt);
  const sentences = splitSentences(head);
  let index = 0;
  while (index < sentences.length && isUnspeakableLead(sentences[index] ?? "")) index += 1;
  if (index === 0) return text;
  const kept = sentences.slice(index).join(" ").trim();
  return [kept, tail.trim()].filter(Boolean).join("\n\n");
}

/** Hide periods inside names so ".NET" / "ASP.NET" / "B.Sc." are not sentence breaks. */
function shieldNamePeriods(text: string): string {
  let out = text;
  // ".NET" after a space or punctuation ("Full Stack .NET", "( .NET").
  out = out.replace(/(^|[^A-Za-z0-9])\.NET\b/g, `$1${KEPT_DOT}NET`);
  // Periods inside a token: ASP.NET, Node.js, B.Sc, Ph.D, 3.5, e.g, i.e.
  out = out.replace(/([A-Za-z0-9])\.(?=[A-Za-z0-9])/g, `$1${KEPT_DOT}`);
  // Closing period before a lowercase word: "B.Sc. in", "e.g. the", "B.Sc., and".
  out = out.replace(/([A-Za-z])\.(?=(?:[,;])?\s+[a-z])/g, `$1${KEPT_DOT}`);
  // Titles and "vs." / "e.g." / "i.e." stay attached when the next word is capitalized.
  out = out.replace(
    new RegExp(`\\b(vs|e${KEPT_DOT}g|i${KEPT_DOT}e|Mr|Mrs|Ms|Dr|Prof|Sr|Jr)\\.(?=\\s+[A-Z])`, "g"),
    `$1${KEPT_DOT}`,
  );
  // Single-letter chains: "U.S. Army", "B.E. Computers". A following "I" / "The" still ends the sentence.
  out = out.replace(
    new RegExp(
      `\\b((?:[A-Za-z]${KEPT_DOT})+[A-Za-z])\\.(?=\\s+(?!${NEW_SENTENCE_START}\\b))`,
      "g",
    ),
    `$1${KEPT_DOT}`,
  );
  return out;
}

function splitSentences(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const shielded = shieldNamePeriods(trimmed);
  const matches = shielded.match(SENTENCE_RE);
  if (!matches) return [trimmed];
  return matches.map((s) => s.replace(/\uE000/g, ".").trim()).filter(Boolean);
}

/** Group sentences into short speakable beats (usually 1 sentence / ~8–22 words). */
function chunkSentences(sentences: string[]): string[] {
  if (sentences.length <= 1) return sentences;

  const out: string[] = [];
  let buf: string[] = [];
  let words = 0;

  const flush = () => {
    if (!buf.length) return;
    out.push(buf.join(" ").replace(/\s+/g, " ").trim());
    buf = [];
    words = 0;
  };

  for (const sentence of sentences) {
    const w = wordCount(sentence);
    const wouldBeLong = words + w > 26 && buf.length >= 1;
    const softCap = words >= 18 && buf.length >= 1;
    const hardCap = buf.length >= 2;
    const transitionBreak =
      buf.length >= 1 && TRANSITION_START.test(sentence) && words >= 8;
    const exampleBreak =
      buf.length >= 1 && (EXAMPLE_START.test(sentence) || EXAMPLE_LABEL_PREFIX.test(sentence));

    // "The WHERE … The HAVING …" style — keep each side as its own glanceable line
    const prevTerm = buf.length ? leadingTerm(buf[0]) : null;
    const nextTerm = leadingTerm(sentence);
    const contrastBreak =
      buf.length >= 1 &&
      Boolean(prevTerm && nextTerm && prevTerm !== nextTerm) &&
      words >= 6;

    if (wouldBeLong || softCap || hardCap || transitionBreak || exampleBreak || contrastBreak) {
      flush();
    }

    buf.push(sentence);
    words += w;

    // One sentence per glance. Joining sentences turns the answer into a paragraph to read.
    if (/[.!?]["']?$/.test(sentence)) {
      flush();
    }
  }

  flush();
  return out;
}

function stripExampleLabel(text: string): { label?: string; body: string } {
  const match = text.match(EXAMPLE_LABEL_PREFIX);
  if (match) {
    return { label: "Example", body: text.slice(match[0].length).trim() };
  }
  return { body: text };
}

function isExampleParagraph(text: string) {
  if (EXAMPLE_LABEL_PREFIX.test(text)) return true;
  if (EXAMPLE_START.test(text)) return true;
  return false;
}

function normalizeRawLines(text: string): string[] {
  return text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""));
}

function expandDenseParagraph(paragraph: string): string[] {
  const trimmed = paragraph.trim();
  if (!trimmed) return [];

  const sentences = splitSentences(trimmed);
  if (sentences.length <= 1) return [trimmed];

  // Contrast pairs ("The WHERE… The HAVING…") must stay as separate glance lines
  // even when the whole block is still under the usual short-paragraph limit.
  if (sentences.length >= 2) {
    const firstTerm = leadingTerm(sentences[0]);
    const hasContrast = sentences.some(
      (sentence, index) =>
        index > 0 &&
        Boolean(firstTerm) &&
        Boolean(leadingTerm(sentence)) &&
        leadingTerm(sentence) !== firstTerm,
    );
    if (hasContrast) {
      return chunkSentences(sentences);
    }
  }

  // Keep short / already-speakable blocks intact
  if (sentences.length <= 1 && wordCount(trimmed) <= 28) {
    return [trimmed];
  }

  if (sentences.length <= 2 && wordCount(trimmed) <= 22) {
    return [trimmed];
  }

  return chunkSentences(sentences);
}

/** Cells of one "| a | b |" row. Pipes inside `code`, escaped pipes, and "||" stay in the cell. */
function splitTableRow(line: string): string[] {
  let row = line.trim();
  if (row.startsWith("|")) row = row.slice(1);
  if (row.endsWith("|") && !row.endsWith("\\|") && !row.endsWith("||")) row = row.slice(0, -1);

  const cells: string[] = [];
  let cell = "";
  let inCode = false;
  for (let k = 0; k < row.length; k += 1) {
    const ch = row[k];
    if (ch === "\\" && row[k + 1] === "|") {
      cell += "|";
      k += 1;
    } else if (ch === "`") {
      inCode = !inCode;
      cell += ch;
    } else if (ch === "|" && !inCode && row[k + 1] === "|") {
      cell += "||";
      k += 1;
    } else if (ch === "|" && !inCode) {
      cells.push(cell.trim());
      cell = "";
    } else {
      cell += ch;
    }
  }
  cells.push(cell.trim());
  return cells;
}

/** "|---|:--:|" — the rule between a table's header and its body (may still be streaming in). */
function isTableDivider(line: string): boolean {
  return /^\|?[\s:|-]*-[\s:|-]*$/.test(line.trim());
}

function looksLikeTableRow(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith("|") && trimmed.indexOf("|", 1) !== -1;
}

/**
 * Read a markdown pipe table starting at `start`. A table is two or more consecutive
 * "| … |" lines with a divider under the header, or the same column count on every line.
 * While streaming, a single trailing "| …" line is the first row of a table still arriving.
 */
function readTableAt(
  lines: string[],
  start: number,
  streaming: boolean,
): { chunk: SpeakingChunk; next: number } | null {
  const first = lines[start]?.trim() ?? "";
  if (!first.startsWith("|")) return null;

  let end = start;
  while (end < lines.length) {
    const line = lines[end].trim();
    const partialLastLine = streaming && end === lines.length - 1 && line.startsWith("|");
    if (!looksLikeTableRow(line) && !partialLastLine) break;
    end += 1;
  }
  const block = lines.slice(start, end).map((line) => line.trim());
  // Still arriving when the table runs to the end of the text so far (a lone trailing
  // newline does not close it; a blank line does).
  const reachesEnd =
    streaming && (end === lines.length || (end === lines.length - 1 && lines[end] === ""));
  if (block.length === 0) return null;
  if (block.length === 1 && !reachesEnd) return null;

  // A row that has only just started ("|") shows nothing yet; under the header it is the divider arriving.
  const barelyStarted = (line: string) => /^\|[\s:|-]*$/.test(line);
  if (reachesEnd && block.length > 2 && barelyStarted(block[block.length - 1])) block.pop();
  const hasDivider =
    block.length >= 2 &&
    (isTableDivider(block[1]) || (reachesEnd && block.length === 2 && barelyStarted(block[1])));
  const rows = block.filter((_, index) => !(hasDivider && index === 1)).map(splitTableRow);
  if (!hasDivider && !reachesEnd) {
    const width = rows[0].length;
    if (width < 2 || rows.some((row) => row.length !== width)) return null;
  }

  const [header, ...body] = rows;
  return {
    chunk: {
      kind: "table",
      text: rows.map((row) => row.join(" | ")).join("\n"),
      header,
      rows: body,
    },
    next: end,
  };
}

function pushSectionHeading(chunks: SpeakingChunk[], rawLabel: string) {
  const label = normalizeSectionLabel(rawLabel);
  // Avoid duplicate consecutive headings while streaming
  const last = chunks[chunks.length - 1];
  if (last?.kind === "section" && last.label === label) return;
  if (last?.kind === "gap") {
    chunks.pop();
  }
  chunks.push({ kind: "section", text: label, label });
}

/**
 * Turn raw AI answer text into short visual speaking chunks.
 * Preserves intentional blank-line / line breaks; only reflows dense blocks.
 * When streaming, the trailing incomplete line is left unsplit to reduce layout jump.
 */
export function toSpeakingChunks(text: string, streaming = false): SpeakingChunk[] {
  const lines = normalizeRawLines(stripUnspeakableLead(text));
  const chunks: SpeakingChunk[] = [];

  const pushPiece = (piece: string, forceExample = false) => {
    const trimmed = piece.trim();
    if (!trimmed) return;

    if (forceExample || isExampleParagraph(trimmed)) {
      const { label, body } = stripExampleLabel(trimmed);
      chunks.push({
        kind: "example",
        text: body,
        // Only show chrome label when the source used "Example:" — not for "For example,…"
        label,
      });
      return;
    }

    chunks.push({
      kind: "prose",
      text: stripBulletPrefix(trimmed),
    });
  };

  const pushBullet = (rawLine: string) => {
    const text = stripBulletPrefix(rawLine);
    if (!text) return;
    chunks.push({ kind: "bullet", text });
  };

  const pushProse = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;

    const headingOnly = trimmed.match(SECTION_HEADING_ONLY);
    const headingInline = headingOnly ? null : trimmed.match(SECTION_HEADING_INLINE);
    const heading = headingOnly ?? headingInline;
    if (heading) {
      const rest = (headingInline?.[2] ?? "").trim();
      pushSectionHeading(chunks, heading[1]);
      if (rest) {
        const labelKey = heading[1].toLowerCase();
        if (/follow[- ]?up|interview\s+notes/.test(labelKey)) {
          chunks.push({
            kind: "followup",
            text: rest.replace(/^["']|["']$/g, ""),
          });
          return;
        }
        if (/^example$/i.test(heading[1])) {
          for (const piece of expandDenseParagraph(rest)) {
            const { body } = stripExampleLabel(piece);
            chunks.push({ kind: "example", text: body, label: "Example" });
          }
          return;
        }
        if (/^[-•*]\s+/.test(rest)) {
          if (isListStyleBullet(rest)) {
            pushBullet(rest);
          } else {
            pushPiece(rest);
          }
          return;
        }
        for (const piece of expandDenseParagraph(rest)) {
          pushPiece(piece);
        }
      }
      return;
    }

    const topicLabel = detectTopicHeading(trimmed);
    if (topicLabel) {
      pushSectionHeading(chunks, topicLabel);
      return;
    }

    const legacy = trimmed.match(LEGACY_SECTION_LABEL);
    if (legacy) {
      const label = legacy[1].toLowerCase();
      const rest = legacy[2].trim();
      if (label === "follow-up" && rest) {
        chunks.push({
          kind: "followup",
          text: rest.replace(/^["']|["']$/g, ""),
        });
        return;
      }
      if (label === "example" && rest) {
        for (const piece of expandDenseParagraph(rest)) {
          const { body } = stripExampleLabel(piece);
          chunks.push({ kind: "example", text: body, label: "Example" });
        }
        return;
      }
      if (rest) {
        for (const piece of expandDenseParagraph(rest)) {
          pushPiece(piece);
        }
      }
      return;
    }

    if (/^[-•*]\s+/.test(trimmed)) {
      if (isListStyleBullet(trimmed)) {
        pushBullet(trimmed);
      } else {
        pushPiece(trimmed);
      }
      return;
    }

    const forceExample = EXAMPLE_LABEL_PREFIX.test(trimmed);
    for (const piece of expandDenseParagraph(trimmed)) {
      pushPiece(piece, forceExample);
    }
  };

  // Blank lines = paragraph breaks; merge consecutive prose/narrative lines into one block.
  let i = 0;
  while (i < lines.length) {
    if (!lines[i].trim()) {
      if (chunks.length && chunks[chunks.length - 1].kind !== "gap") {
        chunks.push({ kind: "gap", text: "" });
      }
      while (i < lines.length && !lines[i].trim()) i += 1;
      continue;
    }

    const table = readTableAt(lines, i, streaming);
    if (table) {
      chunks.push(table.chunk);
      i = table.next;
      continue;
    }

    const line = lines[i];
    const trimmedLine = line.trim();
    const isLastLine = i === lines.length - 1;
    const leaveUnsplit =
      streaming && isLastLine && !/[.!?…]["']?\s*$/.test(trimmedLine);

    if (/^[-•*]\s+/.test(trimmedLine) && isListStyleBullet(trimmedLine)) {
      pushBullet(trimmedLine);
      i += 1;
      continue;
    }

    const headingOnly = trimmedLine.match(SECTION_HEADING_ONLY);
    const topicOnly = headingOnly ? null : detectTopicHeading(trimmedLine);
    if (headingOnly || topicOnly) {
      if (leaveUnsplit) {
        if (headingOnly) pushSectionHeading(chunks, headingOnly[1]);
        else if (topicOnly) pushSectionHeading(chunks, topicOnly);
        i += 1;
        continue;
      }
      pushProse(line);
      i += 1;
      continue;
    }

    if (leaveUnsplit) {
      if (isExampleParagraph(trimmedLine)) {
        const { label, body } = stripExampleLabel(trimmedLine);
        chunks.push({ kind: "example", text: body, label });
      } else {
        chunks.push({
          kind: "prose",
          text: stripBulletPrefix(trimmedLine),
        });
      }
      i += 1;
      continue;
    }

    const proseParts: string[] = [];
    while (i < lines.length && lines[i].trim()) {
      const t = lines[i].trim();
      if (/^[-•*]\s+/.test(t) && isListStyleBullet(t)) break;
      if (t.match(SECTION_HEADING_ONLY) || detectTopicHeading(t)) break;
      if (proseParts.length && readTableAt(lines, i, streaming)) break;
      proseParts.push(stripBulletPrefix(t));
      i += 1;
    }
    if (proseParts.length) {
      pushProse(proseParts.join(" "));
    }
  }

  // Drop leading/trailing gaps
  while (chunks.length && chunks[0].kind === "gap") chunks.shift();
  while (chunks.length && chunks[chunks.length - 1].kind === "gap") chunks.pop();

  return mergeStep2ApproachHeadings(chunks);
}

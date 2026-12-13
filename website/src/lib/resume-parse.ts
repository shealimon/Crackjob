import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import WordExtractor from "word-extractor";
import { MAX_RESUME_BYTES, RESUME_TEXT_MAX } from "@/lib/request-limits";

export { RESUME_TEXT_MAX };
export const RESUME_FILE_MAX_BYTES = MAX_RESUME_BYTES;

/** Interview-shared docs (PDF/DOCX/API specs) — separate from the profile resume ceiling. */
export const DOCUMENT_TEXT_MAX = 20000;

const require = createRequire(import.meta.url);

type PdfJsWorkerGlobal = {
  pdfjsWorker?: { WorkerMessageHandler: unknown };
};

export type ResumeParseResult = {
  text: string;
  truncated: boolean;
  /** Set when storage or OCR had to stop early. */
  warning?: string;
  pages: number | null;
  method: string;
};

type Extracted = {
  text: string;
  pages: number | null;
  method: string;
  /** OCR stopped before the last page. */
  pageTruncated?: boolean;
};

const SUPPORTED_EXTENSIONS = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".txt",
  ".md",
  ".markdown",
  ".rtf",
  ".odt",
  ".png",
  ".jpg",
  ".jpeg",
]);

/** Below this, a PDF text layer is not a resume — try OCR, then fail instead of saving a name fragment. */
const PDF_MIN_MEANINGFUL = 40;
const PDF_OCR_TRIGGER = 80;
const OCR_PAGE_CAP = 15;

const RTF_SKIP_DESTINATIONS = new Set([
  "fonttbl",
  "colortbl",
  "stylesheet",
  "info",
  "pict",
  "object",
  "datastore",
  "themedata",
  "colorschememapping",
  "latentstyles",
  "generator",
  "listtable",
  "listoverridetable",
  "revtbl",
  "rsidtbl",
  "xmlnstbl",
  "wgrffmtfilter",
  "pgdsctbl",
  "filetbl",
  "pnseclvl",
  "nonshppict",
  "shppict",
  "background",
  "operator",
]);

const WIN1252: Record<number, string> = {
  0x80: "€",
  0x82: "‚",
  0x83: "ƒ",
  0x84: "„",
  0x85: "…",
  0x86: "†",
  0x87: "‡",
  0x88: "ˆ",
  0x89: "‰",
  0x8a: "Š",
  0x8b: "‹",
  0x8c: "Œ",
  0x8e: "Ž",
  0x91: "‘",
  0x92: "’",
  0x93: "“",
  0x94: "”",
  0x95: "•",
  0x96: "–",
  0x97: "—",
  0x98: "˜",
  0x99: "™",
  0x9a: "š",
  0x9b: "›",
  0x9c: "œ",
  0x9e: "ž",
  0x9f: "Ÿ",
};

let pdfWorkerConfigured = false;
let pdfDomPolyfillsReady = false;

type OcrWorker = {
  recognize: (image: Buffer) => Promise<{ data: { text?: string } }>;
  setParameters: (params: Record<string, string>) => Promise<unknown>;
  terminate: () => Promise<unknown>;
};

let ocrWorkerPromise: Promise<OcrWorker> | null = null;
let ocrQueue: Promise<unknown> = Promise.resolve();

export function resumeExtension(filename: string) {
  const dot = filename.lastIndexOf(".");
  return dot >= 0 ? filename.slice(dot).toLowerCase() : "";
}

export function isSupportedResumeFilename(filename: string) {
  return SUPPORTED_EXTENSIONS.has(resumeExtension(filename));
}

export const isSupportedDocumentFilename = isSupportedResumeFilename;

export function unsupportedResumeTypeMessage() {
  return "Unsupported file type. Upload PDF, DOC, DOCX, TXT, MD, RTF, ODT, or a PNG/JPG image of a resume.";
}

export function toResumeUserError(error: unknown, fallback: string): Error {
  const name =
    error && typeof error === "object" && "name" in error
      ? String((error as { name: unknown }).name)
      : "";
  const message = error instanceof Error ? error.message.trim() : "";
  if (name === "PasswordException" || /password/i.test(message)) {
    return new Error(
      "This PDF is password-protected. Remove the password and upload it again.",
    );
  }
  if (
    name === "InvalidPDFException" ||
    /invalid pdf|invalid pdf structure/i.test(message)
  ) {
    return new Error("This file looks corrupted or is not a valid PDF.");
  }
  if (/compound document|unable to read this type of file/i.test(message)) {
    return new Error("This file looks corrupted or is not a valid Word document.");
  }
  if (/cannot find module|ERR_MODULE_NOT_FOUND|ERR_PACKAGE_PATH_NOT_EXPORTED/i.test(message)) {
    return new Error(fallback);
  }
  if (
    error instanceof Error &&
    message &&
    message.length < 240 &&
    !message.includes("node_modules") &&
    !message.includes("\\")
  ) {
    return error;
  }
  return new Error(fallback);
}

export function normalizeResumeText(text: string, maxChars = RESUME_TEXT_MAX) {
  const cleaned = text
    .replace(/\r\n/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/\f/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (cleaned.length <= maxChars) return cleaned;
  let end = maxChars;
  const code = cleaned.charCodeAt(end - 1);
  if (code >= 0xd800 && code <= 0xdbff) end -= 1;
  return cleaned.slice(0, end);
}

function meaningfulChars(text: string) {
  return text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
}

function safeFileName(filename: string) {
  return filename.replace(/[\r\n\t]/g, " ").slice(0, 120);
}

function logResumeParse(info: {
  fileName: string;
  format: string;
  bytes: number;
  method: string;
  pages: number | null;
  chars: number;
  ok: boolean;
  ms: number;
  error?: string;
}) {
  const error = info.error ? ` error=${info.error.replace(/[\r\n]/g, " ").slice(0, 180)}` : "";
  console.info(
    `[resume-parse] file=${safeFileName(info.fileName)} format=${info.format} bytes=${info.bytes} method=${info.method} pages=${info.pages ?? "-"} chars=${info.chars} ok=${info.ok} ms=${info.ms}${error}`,
  );
}

function packageFileCandidates(specifier: string) {
  const pkgName = specifier.startsWith("@")
    ? specifier.split("/").slice(0, 2).join("/")
    : specifier.split("/")[0];
  const rest = specifier.slice(pkgName.length).replace(/^\//, "");
  const starts = [path.dirname(fileURLToPath(import.meta.url)), process.cwd()];
  const files: string[] = [];
  for (const start of starts) {
    let current = start;
    for (let i = 0; i < 8; i++) {
      files.push(path.join(current, "node_modules", pkgName, rest));
      const parent = path.dirname(current);
      if (parent === current) break;
      current = parent;
    }
  }
  return files;
}

function resolvePackage(specifier: string) {
  try {
    return require.resolve(specifier);
  } catch {
    // Vercel runs the function from /var/task/website, which is not always
    // the directory that contains node_modules.
  }
  try {
    const fromCwd = createRequire(path.join(process.cwd(), "package.json"));
    return fromCwd.resolve(specifier);
  } catch {
    // Same deploy layout: keep walking parent folders below.
  }
  for (const file of packageFileCandidates(specifier)) {
    if (fs.existsSync(file)) return file;
  }
  throw new Error(`Cannot find module '${specifier}'`);
}

/** CMap / font files are optional. A text PDF still parses without them. */
function pdfjsAssetUrl(subdir: string) {
  let root: string;
  try {
    root = path.dirname(resolvePackage("pdfjs-dist/package.json"));
  } catch {
    return undefined;
  }
  const dir = path.join(root, subdir);
  if (!fs.existsSync(dir)) return undefined;
  let href = pathToFileURL(dir).href;
  if (!href.endsWith("/")) href += "/";
  return href;
}

/** pdfjs-dist expects browser DOM types; @napi-rs/canvas supplies them in Node/Next. */
async function ensurePdfDomPolyfills() {
  if (pdfDomPolyfillsReady) return;
  pdfDomPolyfillsReady = true;
  if (typeof globalThis.DOMMatrix === "undefined") {
    await import("@napi-rs/canvas");
  }
}

/** Next/Turbopack breaks dynamic `import(workerSrc)` — preload handler on globalThis. */
async function ensurePdfWorker() {
  if (pdfWorkerConfigured) return;
  pdfWorkerConfigured = true;
  const g = globalThis as PdfJsWorkerGlobal;
  if (!g.pdfjsWorker?.WorkerMessageHandler) {
    const worker = await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
    g.pdfjsWorker = { WorkerMessageHandler: worker.WorkerMessageHandler };
  }
}

function detachedBytes(buffer: Buffer) {
  const copy = new Uint8Array(buffer.byteLength);
  copy.set(buffer);
  return copy;
}

type PdfTextItem = {
  str?: string;
  transform?: number[];
  width?: number;
};

function layoutPdfItems(items: unknown[]) {
  const glyphs: { x: number; y: number; str: string; width: number }[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object" || !("str" in item)) continue;
    const rec = item as PdfTextItem;
    const str = rec.str ?? "";
    if (!str) continue;
    const transform = rec.transform ?? [1, 0, 0, 1, 0, 0];
    glyphs.push({
      x: transform[4] ?? 0,
      y: transform[5] ?? 0,
      str,
      width: rec.width ?? str.length * 4,
    });
  }
  glyphs.sort((a, b) => (Math.abs(b.y - a.y) > 2 ? b.y - a.y : a.x - b.x));

  const lines: string[] = [];
  let line: typeof glyphs = [];
  const flush = () => {
    if (!line.length) return;
    line.sort((a, b) => a.x - b.x);
    let text = "";
    let prev: (typeof glyphs)[number] | null = null;
    for (const glyph of line) {
      if (!prev) {
        text = glyph.str;
      } else {
        const gap = glyph.x - (prev.x + prev.width);
        if (gap > 12) text += `\t${glyph.str}`;
        else if (gap > 0.8 && !text.endsWith(" ") && !glyph.str.startsWith(" ")) {
          text += ` ${glyph.str}`;
        } else text += glyph.str;
      }
      prev = glyph;
    }
    const trimmed = text.trim();
    if (trimmed) lines.push(trimmed);
    line = [];
  };

  for (const glyph of glyphs) {
    if (line.length && Math.abs(line[0].y - glyph.y) > 3) flush();
    line.push(glyph);
  }
  flush();
  return lines.join("\n");
}

type PdfPage = {
  getTextContent: () => Promise<{ items: unknown[] }>;
  getViewport: (params: { scale: number }) => { width: number; height: number };
  render: (params: {
    canvasContext: unknown;
    viewport: { width: number; height: number };
    canvas: unknown;
  }) => { promise: Promise<void> };
  cleanup: () => void;
};

type PdfCanvas = {
  canvas: { toBuffer: (mime: "image/png") => Buffer };
  context: unknown;
};

type PdfDocument = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPage>;
  destroy: () => Promise<void>;
  canvasFactory?: {
    create: (width: number, height: number) => PdfCanvas;
    destroy?: (canvas: PdfCanvas) => void;
  };
};

async function openPdf(buffer: Buffer, disableFontFace: boolean) {
  await ensurePdfDomPolyfills();
  await ensurePdfWorker();
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const cMapUrl = pdfjsAssetUrl("cmaps");
  const standardFontDataUrl = pdfjsAssetUrl("standard_fonts");
  const task = pdfjs.getDocument({
    data: detachedBytes(buffer),
    ...(cMapUrl ? { cMapUrl, cMapPacked: true } : {}),
    ...(standardFontDataUrl ? { standardFontDataUrl } : {}),
    useSystemFonts: true,
    disableFontFace,
    isEvalSupported: false,
    verbosity: 0,
  });
  return (await task.promise) as unknown as PdfDocument;
}

function needsPdfOcr(text: string, pages: number) {
  const count = meaningfulChars(text);
  if (count >= 200) return false;
  return count < Math.max(PDF_OCR_TRIGGER, pages * PDF_MIN_MEANINGFUL);
}

async function ocrLangDirectory() {
  const root = path.dirname(resolvePackage("@tesseract.js-data/eng/package.json"));
  return path.join(root, "4.0.0_best_int");
}

async function getOcrWorker() {
  if (!ocrWorkerPromise) {
    ocrWorkerPromise = (async () => {
      const tesseract = await import("tesseract.js");
      const worker = await tesseract.createWorker("eng", tesseract.OEM.LSTM_ONLY, {
        langPath: await ocrLangDirectory(),
        gzip: true,
        cachePath: path.join(os.tmpdir(), "crack-tesseract"),
        errorHandler: (err: unknown) => {
          const message = err instanceof Error ? err.message : String(err);
          console.info(`[resume-parse] ocr-worker ${message.replace(/[\r\n]/g, " ").slice(0, 180)}`);
        },
      });
      await worker.setParameters({
        preserve_interword_spaces: "1",
        tessedit_pageseg_mode: tesseract.PSM.AUTO,
      });
      return worker as OcrWorker;
    })().catch((error) => {
      ocrWorkerPromise = null;
      throw error;
    });
  }
  return ocrWorkerPromise;
}

async function ocrImage(image: Buffer) {
  const run = ocrQueue.then(async () => {
    const worker = await getOcrWorker();
    const result = await worker.recognize(image);
    return result.data.text ?? "";
  });
  ocrQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function ocrPdfDocument(doc: PdfDocument) {
  const factory = doc.canvasFactory;
  if (!factory) {
    throw new Error("Could not render this PDF for OCR.");
  }
  const pageCount = Math.min(doc.numPages, OCR_PAGE_CAP);
  const chunks: string[] = [];
  for (let i = 1; i <= pageCount; i++) {
    const page = await doc.getPage(i);
    let canvas: PdfCanvas | null = null;
    try {
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(2, 2000 / Math.max(base.width, 1));
      const viewport = page.getViewport({ scale });
      canvas = factory.create(viewport.width, viewport.height);
      await page.render({
        canvasContext: canvas.context,
        viewport,
        canvas: canvas.canvas,
      }).promise;
      const png = canvas.canvas.toBuffer("image/png");
      const text = await ocrImage(png);
      if (text.trim()) chunks.push(text.trim());
    } finally {
      page.cleanup();
      if (canvas) factory.destroy?.(canvas);
    }
  }
  return {
    text: chunks.join("\n\n"),
    pageTruncated: doc.numPages > OCR_PAGE_CAP,
  };
}

async function parsePdf(buffer: Buffer): Promise<Extracted> {
  let doc: PdfDocument;
  try {
    doc = await openPdf(buffer, false);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/font/i.test(message) && !/password/i.test(message)) {
      doc = await openPdf(buffer, true);
    } else {
      throw toResumeUserError(error, "This file looks corrupted or is not a valid PDF.");
    }
  }

  try {
    const pageTexts: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      try {
        const content = await page.getTextContent();
        const text = layoutPdfItems(content.items);
        if (text.trim()) pageTexts.push(text);
      } finally {
        page.cleanup();
      }
    }
    let text = pageTexts.join("\n\n");
    let method = "pdf-text";
    let pageTruncated = false;
    if (needsPdfOcr(text, doc.numPages)) {
      try {
        const ocr = await ocrPdfDocument(doc);
        if (meaningfulChars(ocr.text) >= PDF_MIN_MEANINGFUL && meaningfulChars(ocr.text) > meaningfulChars(text) + 30) {
          text = ocr.text;
          method = "pdf-ocr";
          pageTruncated = ocr.pageTruncated;
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "ocr failed";
        console.info(`[resume-parse] pdf-ocr-failed ${message.replace(/[\r\n]/g, " ").slice(0, 180)}`);
      }
    }
    if (meaningfulChars(text) < PDF_MIN_MEANINGFUL) {
      throw new Error(
        "Only a few characters could be read from this PDF. It may be scanned, image-based, or use fonts that could not be decoded. Export it as DOCX or TXT and upload that instead.",
      );
    }
    return { text, pages: doc.numPages, method, pageTruncated };
  } finally {
    await doc.destroy().catch(() => undefined);
  }
}

function decodeXml(value: string) {
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => safeCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => safeCodePoint(Number.parseInt(dec, 10)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function safeCodePoint(code: number) {
  if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return "";
  try {
    return String.fromCodePoint(code);
  } catch {
    return "";
  }
}

function stripXmlBlocks(xml: string, tag: string) {
  const pattern = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?</${tag}>`, "gi");
  return xml.replace(pattern, "");
}

/** Drop VML fallbacks when the modern drawing already contains the same text. */
function stripDuplicateOoxmlFallback(xml: string) {
  return xml.replace(/<mc:AlternateContent\b[\s\S]*?<\/mc:AlternateContent>/gi, (block) => {
    if (!/<mc:Choice\b/i.test(block)) return block;
    return block.replace(/<mc:Fallback\b[\s\S]*?<\/mc:Fallback>/gi, "");
  });
}

/**
 * Every `w:t` run, including text boxes inside drawings.
 * word-extractor's getBody() discards those runs, which is how a designed
 * resume collapsed to the short leftover in the main story (often just a name).
 */
function docxXmlToText(xml: string) {
  let src = stripDuplicateOoxmlFallback(xml);
  src = stripXmlBlocks(src, "w:del");
  src = stripXmlBlocks(src, "w:instrText");
  src = src
    .replace(/<w:tab\b[^>]*\/>/gi, "\t")
    .replace(/<w:br\b[^>]*\/>/gi, "\n")
    .replace(/<w:cr\b[^>]*\/>/gi, "\n")
    .replace(/<\/w:tc>/gi, "\t")
    .replace(/<\/w:tr>/gi, "\n")
    .replace(/<\/w:p>/gi, "\n");
  src = src.replace(/<[^>]+>/g, "");
  return decodeXml(src);
}

function odtXmlToText(xml: string) {
  let src = stripXmlBlocks(xml, "office:annotation");
  src = src
    .replace(/<text:tab\b[^>]*\/>/gi, "\t")
    .replace(/<text:line-break\b[^>]*\/>/gi, "\n")
    .replace(/<text:s\b([^>]*)\/>/gi, (_, attrs: string) => {
      const count = /text:c="(\d+)"/i.exec(attrs);
      const n = count ? Math.min(Number.parseInt(count[1], 10) || 1, 40) : 1;
      return " ".repeat(n);
    })
    .replace(/<\/table:table-cell>/gi, "\t")
    .replace(/<\/table:table-row>/gi, "\n")
    .replace(/<\/text:p>/gi, "\n")
    .replace(/<\/text:h>/gi, "\n");
  src = src.replace(/<[^>]+>/g, "");
  return decodeXml(src);
}

type ZipFile = {
  dir: boolean;
  async: (kind: "string") => Promise<string>;
};

type ZipArchive = {
  files: Record<string, ZipFile>;
  file: (name: string) => ZipFile | null;
};

async function loadZip(buffer: Buffer): Promise<ZipArchive> {
  const loaded = await import("jszip");
  const JSZip = loaded.default;
  return JSZip.loadAsync(buffer) as Promise<ZipArchive>;
}

function zipNames(zip: ZipArchive, pattern: RegExp) {
  return Object.keys(zip.files)
    .filter((name) => pattern.test(name) && !zip.files[name]?.dir)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

async function zipText(zip: ZipArchive, name: string) {
  const file = zip.file(name);
  if (!file || file.dir) return "";
  return file.async("string");
}

async function parseDocxZip(zip: ZipArchive): Promise<Extracted> {
  const document = await zipText(zip, "word/document.xml");
  if (!document) {
    throw new Error("This file looks corrupted or is not a valid Word document.");
  }
  const parts: string[] = [];
  for (const name of zipNames(zip, /^word\/header\d+\.xml$/i)) {
    parts.push(docxXmlToText(await zipText(zip, name)));
  }
  parts.push(docxXmlToText(document));
  for (const name of zipNames(zip, /^word\/footer\d+\.xml$/i)) {
    parts.push(docxXmlToText(await zipText(zip, name)));
  }
  for (const name of ["word/footnotes.xml", "word/endnotes.xml"]) {
    const xml = await zipText(zip, name);
    if (xml) parts.push(docxXmlToText(xml));
  }
  return { text: parts.filter((part) => part.trim()).join("\n\n"), pages: null, method: "docx" };
}

async function parseOdtZip(zip: ZipArchive): Promise<Extracted> {
  const content = await zipText(zip, "content.xml");
  if (!content) {
    throw new Error("This file looks corrupted or is not a valid OpenDocument file.");
  }
  return { text: odtXmlToText(content), pages: null, method: "odt" };
}

async function parseZip(buffer: Buffer): Promise<Extracted> {
  let zip: ZipArchive;
  try {
    zip = await loadZip(buffer);
  } catch {
    throw new Error("This file looks corrupted or is not a valid Word or OpenDocument file.");
  }
  if (zip.file("word/document.xml")) return parseDocxZip(zip);
  if (zip.file("content.xml")) return parseOdtZip(zip);
  throw new Error("This file looks corrupted or is not a valid Word or OpenDocument file.");
}

async function parseLegacyDoc(buffer: Buffer): Promise<Extracted> {
  try {
    const extractor = new WordExtractor();
    const doc = await extractor.extract(buffer);
    const options = { filterUnicode: false as const };
    const parts = [
      doc.getHeaders(options),
      doc.getBody(options),
      doc.getFootnotes(options),
      doc.getEndnotes(options),
      doc.getTextboxes(options),
    ];
    return {
      text: parts.filter((part) => part?.trim()).join("\n\n"),
      pages: null,
      method: "doc",
    };
  } catch (error) {
    throw toResumeUserError(error, "This file looks corrupted or is not a valid Word document.");
  }
}

function decodeWin1252(byte: number) {
  if (byte >= 0x80 && byte <= 0x9f) return WIN1252[byte] ?? "";
  return String.fromCharCode(byte);
}

function peekRtfDestination(source: string, index: number) {
  let i = index;
  while (source[i] === "\r" || source[i] === "\n") i += 1;
  if (source[i] !== "\\") return false;
  i += 1;
  if (source[i] === "*") return true;
  let j = i;
  while (j < source.length && /[a-zA-Z]/.test(source[j] ?? "")) j += 1;
  return RTF_SKIP_DESTINATIONS.has(source.slice(i, j).toLowerCase());
}

function parseRtf(buffer: Buffer): Extracted {
  const source = buffer.toString("latin1");
  if (!source.trimStart().startsWith("{\\rtf")) {
    throw new Error("This file looks corrupted or is not a valid RTF document.");
  }

  const out: string[] = [];
  const ucStack = [1];
  const skipStack = [false];
  let codepage = 1252;
  let i = 0;
  const skipping = () => skipStack[skipStack.length - 1] === true;

  const pushBytes = (bytes: number[]) => {
    if (!bytes.length || skipping()) return;
    if (codepage === 65001) {
      out.push(Buffer.from(bytes).toString("utf8"));
      return;
    }
    for (const byte of bytes) out.push(decodeWin1252(byte));
  };

  while (i < source.length) {
    const ch = source[i] ?? "";
    if (ch === "{") {
      ucStack.push(ucStack[ucStack.length - 1] ?? 1);
      skipStack.push(skipping() || peekRtfDestination(source, i + 1));
      i += 1;
      continue;
    }
    if (ch === "}") {
      if (skipStack.length > 1) skipStack.pop();
      if (ucStack.length > 1) ucStack.pop();
      i += 1;
      continue;
    }
    if (ch === "\\") {
      i += 1;
      const next = source[i] ?? "";
      if (next === "\\") {
        if (!skipping()) out.push("\\");
        i += 1;
        continue;
      }
      if (next === "{") {
        if (!skipping()) out.push("{");
        i += 1;
        continue;
      }
      if (next === "}") {
        if (!skipping()) out.push("}");
        i += 1;
        continue;
      }
      if (next === "'") {
        const bytes: number[] = [];
        while (source[i] === "'") {
          const hex = source.slice(i + 1, i + 3);
          if (!/^[0-9a-fA-F]{2}$/.test(hex)) break;
          bytes.push(Number.parseInt(hex, 16));
          i += 3;
          if (source[i] !== "\\" || source[i + 1] !== "'") break;
          i += 1;
        }
        pushBytes(bytes);
        continue;
      }
      if (next === "*") {
        skipStack[skipStack.length - 1] = true;
        i += 1;
        continue;
      }
      if (next === "\n" || next === "\r") {
        i += 1;
        continue;
      }
      if (next === "~") {
        if (!skipping()) out.push(" ");
        i += 1;
        continue;
      }
      if (next === "-" || next === "_") {
        if (!skipping()) out.push("-");
        i += 1;
        continue;
      }
      if (/[a-zA-Z]/.test(next)) {
        let j = i;
        while (j < source.length && /[a-zA-Z]/.test(source[j] ?? "")) j += 1;
        const word = source.slice(i, j).toLowerCase();
        let negative = false;
        if (source[j] === "-") {
          negative = true;
          j += 1;
        }
        let numStr = "";
        while (j < source.length && /[0-9]/.test(source[j] ?? "")) {
          numStr += source[j];
          j += 1;
        }
        if (source[j] === " ") j += 1;
        i = j;
        const num = numStr ? (negative ? -Number.parseInt(numStr, 10) : Number.parseInt(numStr, 10)) : undefined;
        if (word === "uc" && num !== undefined) {
          ucStack[ucStack.length - 1] = num;
          continue;
        }
        if (word === "ansicpg" && num !== undefined) {
          codepage = num;
          continue;
        }
        if (word === "bin" && num !== undefined && num > 0) {
          i += num;
          continue;
        }
        if (skipping()) continue;
        if (word === "par" || word === "line" || word === "row") {
          out.push("\n");
          continue;
        }
        if (word === "cell" || word === "tab") {
          out.push("\t");
          continue;
        }
        if (word === "bullet") {
          out.push("•");
          continue;
        }
        if (word === "emdash") {
          out.push("—");
          continue;
        }
        if (word === "endash") {
          out.push("–");
          continue;
        }
        if (word === "lquote") {
          out.push("‘");
          continue;
        }
        if (word === "rquote") {
          out.push("’");
          continue;
        }
        if (word === "ldblquote") {
          out.push("“");
          continue;
        }
        if (word === "rdblquote") {
          out.push("”");
          continue;
        }
        if (word === "u" && num !== undefined) {
          let code = num < 0 ? num + 65536 : num;
          out.push(safeCodePoint(code));
          const skipCount = ucStack[ucStack.length - 1] ?? 1;
          let skipped = 0;
          while (skipped < skipCount && i < source.length) {
            if (source[i] === "\\" && source[i + 1] === "'") {
              i += 4;
              skipped += 1;
              continue;
            }
            if (source[i] === "{" || source[i] === "}" || source[i] === "\\") break;
            i += 1;
            skipped += 1;
          }
        }
        continue;
      }
      i += 1;
      continue;
    }
    if (ch === "\r" || ch === "\n") {
      i += 1;
      continue;
    }
    if (!skipping()) out.push(ch);
    i += 1;
  }

  return { text: out.join(""), pages: null, method: "rtf" };
}

function parsePlainText(buffer: Buffer): Extracted {
  let text: string;
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    text = buffer.toString("utf16le").replace(/^\uFEFF/, "");
  } else if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    const swapped = Buffer.alloc(Math.max(0, buffer.length - 2));
    for (let i = 2; i + 1 < buffer.length; i += 2) {
      swapped[i - 2] = buffer[i + 1]!;
      swapped[i - 1] = buffer[i]!;
    }
    text = swapped.toString("utf16le");
  } else {
    text = buffer.toString("utf8");
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  }
  return { text, pages: null, method: "text" };
}

async function parseImage(buffer: Buffer): Promise<Extracted> {
  let text = "";
  try {
    text = await ocrImage(buffer);
  } catch {
    throw new Error(
      "Could not read text from this image. Use a clearer scan, or upload a PDF, DOCX, or TXT resume.",
    );
  }
  if (meaningfulChars(text) < PDF_MIN_MEANINGFUL) {
    throw new Error(
      "Could not read text from this image. Use a clearer scan, or upload a PDF, DOCX, or TXT resume.",
    );
  }
  return { text, pages: 1, method: "ocr" };
}

function isZip(buffer: Buffer) {
  return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
}

function isPdf(buffer: Buffer) {
  return buffer.length >= 5 && buffer.subarray(0, 5).toString("latin1") === "%PDF-";
}

function isOle(buffer: Buffer) {
  return buffer.length >= 4 && buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;
}

function isRtf(buffer: Buffer) {
  return buffer.length >= 5 && buffer.subarray(0, 5).toString("latin1") === "{\\rtf";
}

function isPng(buffer: Buffer) {
  return buffer.length >= 4 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
}

function isJpeg(buffer: Buffer) {
  return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
}

async function extractRaw(buffer: Buffer, filename: string): Promise<Extracted> {
  if (buffer.length > MAX_RESUME_BYTES) {
    throw new Error("This file is too large (max 8 MB).");
  }
  const ext = resumeExtension(filename);
  if (!SUPPORTED_EXTENSIONS.has(ext)) {
    throw new Error(unsupportedResumeTypeMessage());
  }
  if (buffer.length === 0) {
    throw new Error("This file has no readable text.");
  }

  if (isPdf(buffer)) return parsePdf(buffer);
  if (isOle(buffer)) return parseLegacyDoc(buffer);
  if (isZip(buffer)) return parseZip(buffer);
  if (isRtf(buffer)) return parseRtf(buffer);
  if (isPng(buffer) || isJpeg(buffer)) return parseImage(buffer);
  if (ext === ".pdf") return parsePdf(buffer);
  if (ext === ".doc") return parseLegacyDoc(buffer);
  if (ext === ".docx" || ext === ".odt") return parseZip(buffer);
  if (ext === ".rtf") return parseRtf(buffer);
  if (ext === ".png" || ext === ".jpg" || ext === ".jpeg") return parseImage(buffer);
  return parsePlainText(buffer);
}

function finishExtract(raw: Extracted, maxChars: number): ResumeParseResult {
  const unlimited = normalizeResumeText(raw.text, Number.MAX_SAFE_INTEGER);
  if (!unlimited || meaningfulChars(unlimited) === 0) {
    throw new Error("This file has no readable text.");
  }
  const text = normalizeResumeText(unlimited, maxChars);
  const charTruncated = unlimited.length > text.length;
  const truncated = charTruncated || Boolean(raw.pageTruncated);
  let warning: string | undefined;
  if (charTruncated) {
    warning = `Only the first ${maxChars.toLocaleString()} characters were saved.`;
  } else if (raw.pageTruncated) {
    warning = `Only the first ${OCR_PAGE_CAP} scanned pages were read.`;
  }
  return {
    text,
    truncated,
    warning,
    pages: raw.pages,
    method: raw.method,
  };
}

async function parseBuffer(buffer: Buffer, filename: string, maxChars: number) {
  const started = Date.now();
  const ext = resumeExtension(filename) || "unknown";
  try {
    const extracted = await extractRaw(buffer, filename);
    const result = finishExtract(extracted, maxChars);
    logResumeParse({
      fileName: filename,
      format: ext,
      bytes: buffer.length,
      method: result.method,
      pages: result.pages,
      chars: result.text.length,
      ok: true,
      ms: Date.now() - started,
    });
    return result;
  } catch (error) {
    const userError = toResumeUserError(
      error,
      "Could not read this resume. The file may be corrupted or in an unsupported layout.",
    );
    logResumeParse({
      fileName: filename,
      format: ext,
      bytes: buffer.length,
      method: "failed",
      pages: null,
      chars: 0,
      ok: false,
      ms: Date.now() - started,
      error: userError.message,
    });
    throw userError;
  }
}

export async function parseResumeFile(buffer: Buffer, filename: string): Promise<ResumeParseResult> {
  return parseBuffer(buffer, filename, RESUME_TEXT_MAX);
}

/** Shared interview docs — PDF / DOCX / specs (not stored on the profile resume). */
export async function parseDocumentFile(buffer: Buffer, filename: string): Promise<ResumeParseResult> {
  return parseBuffer(buffer, filename, DOCUMENT_TEXT_MAX);
}

/** Release the OCR worker so short-lived scripts can exit. The server keeps it open. */
export async function closeResumeParser() {
  const pending = ocrWorkerPromise;
  ocrWorkerPromise = null;
  ocrQueue = Promise.resolve();
  if (!pending) return;
  const worker = await pending.catch(() => null);
  if (!worker) return;
  await worker.terminate().catch(() => undefined);
}

/**
 * Resume upload extraction — full text, not a short fragment.
 * Run: npx tsx src/lib/resume-parse.verify.ts
 */
import { createCanvas } from "@napi-rs/canvas";
import JSZip from "jszip";
import WordExtractor from "word-extractor";
import { RESUME_TEXT_MAX } from "./request-limits";
import {
  closeResumeParser,
  isSupportedResumeFilename,
  parseResumeFile,
  toResumeUserError,
  unsupportedResumeTypeMessage,
} from "./resume-parse";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function rejects(run: () => Promise<unknown>, pattern: RegExp, label: string) {
  try {
    const value = await run();
    const preview =
      value && typeof value === "object" && "text" in value
        ? String((value as { text: string }).text).slice(0, 80)
        : "";
    throw new Error(`${label}: expected failure, got ${preview}`);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith(`${label}:`)) throw error;
    const message = error instanceof Error ? error.message : String(error);
    assert(pattern.test(message), `${label}: ${message}`);
  }
}

function escapePdfText(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function buildTextPdf(pages: string[]): Buffer {
  const streams = pages.map((page) => {
    const lines = page.split("\n");
    const commands = ["BT", "/F1 11 Tf", "72 740 Td", "14 TL"];
    lines.forEach((line, index) => {
      const shown = `(${escapePdfText(line)}) Tj`;
      commands.push(index === 0 ? shown : `T* ${shown}`);
    });
    commands.push("ET");
    return commands.join("\n");
  });

  const objects: { id: number; body: string }[] = [
    { id: 1, body: "<< /Type /Catalog /Pages 2 0 R >>" },
    { id: 3, body: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>" },
  ];
  const kids: string[] = [];
  let nextId = 4;
  for (const stream of streams) {
    const contentId = nextId++;
    const pageId = nextId++;
    objects.push({
      id: contentId,
      body: `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    });
    objects.push({
      id: pageId,
      body: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentId} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`,
    });
    kids.push(`${pageId} 0 R`);
  }
  objects.push({
    id: 2,
    body: `<< /Type /Pages /Count ${streams.length} /Kids [${kids.join(" ")}] >>`,
  });
  objects.sort((a, b) => a.id - b.id);

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets[obj.id] = Buffer.byteLength(pdf);
    pdf += `${obj.id} 0 obj\n${obj.body}\nendobj\n`;
  }
  const xrefStart = Buffer.byteLength(pdf);
  const size = objects.length + 1;
  pdf += `xref\n0 ${size}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < size; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${size} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return Buffer.from(pdf);
}

function buildImagePdf(jpeg: Buffer, width: number, height: number) {
  const content = Buffer.from(`q\n${width} 0 0 ${height} 0 0 cm\n/Im1 Do\nQ\n`, "latin1");
  const parts: Buffer[] = [Buffer.from("%PDF-1.4\n", "latin1")];
  const offsets: number[] = [0];
  const push = (id: number, body: Buffer) => {
    offsets[id] = parts.reduce((total, part) => total + part.length, 0);
    parts.push(Buffer.from(`${id} 0 obj\n`, "latin1"), body, Buffer.from("\nendobj\n", "latin1"));
  };
  push(1, Buffer.from("<< /Type /Catalog /Pages 2 0 R >>", "latin1"));
  push(2, Buffer.from("<< /Type /Pages /Count 1 /Kids [3 0 R] >>", "latin1"));
  push(
    3,
    Buffer.from(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> >> >>`,
      "latin1",
    ),
  );
  push(
    4,
    Buffer.concat([
      Buffer.from(`<< /Length ${content.length} >>\nstream\n`, "latin1"),
      content,
      Buffer.from("endstream", "latin1"),
    ]),
  );
  push(
    5,
    Buffer.concat([
      Buffer.from(
        `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
        "latin1",
      ),
      jpeg,
      Buffer.from("\nendstream", "latin1"),
    ]),
  );
  const xrefStart = parts.reduce((total, part) => total + part.length, 0);
  let xref = "xref\n0 6\n0000000000 65535 f \n";
  for (let i = 1; i <= 5; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  parts.push(Buffer.from(xref, "latin1"));
  return Buffer.concat(parts);
}

async function buildDesignedDocx() {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
</Types>`,
  );
  zip.file(
    "word/header1.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:r><w:t>HEADER_ONLY Staff Engineer</w:t></w:r></w:p>
</w:hdr>`,
  );
  zip.file(
    "word/footer1.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:r><w:t>FOOTER_ONLY PMP certification</w:t></w:r></w:p>
</w:ftr>`,
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">
  <w:body>
    <w:p><w:r><w:t>Jane Candidate</w:t></w:r></w:p>
    <w:p><w:r>
      <mc:AlternateContent>
        <mc:Choice Requires="wps">
          <w:drawing>
            <w:txbxContent>
              <w:p><w:r><w:t>TEXTBOX_ONLY Built the Northwind billing platform.</w:t></w:r></w:p>
              <w:p><w:r><w:t>Café — naïve • 日本語</w:t></w:r></w:p>
              <w:tbl><w:tr>
                <w:tc><w:p><w:r><w:t>Skills</w:t></w:r></w:p></w:tc>
                <w:tc><w:p><w:r><w:t>TypeScript, PostgreSQL</w:t></w:r></w:p></w:tc>
              </w:tr></w:tbl>
              <w:p><w:r><w:t>• Led the billing migration</w:t></w:r></w:p>
              <w:p><w:r><w:t>AT&amp;T network upgrade</w:t></w:r></w:p>
            </w:txbxContent>
          </w:drawing>
        </mc:Choice>
        <mc:Fallback>
          <w:p><w:r><w:t>FALLBACK_ONLY duplicate that must not be repeated.</w:t></w:r></w:p>
        </mc:Fallback>
      </mc:AlternateContent>
    </w:r></w:p>
  </w:body>
</w:document>`,
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

async function buildOdt() {
  const zip = new JSZip();
  zip.file("mimetype", "application/vnd.oasis.opendocument.text");
  zip.file(
    "content.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0">
  <office:body><office:text>
    <text:h>ODT_HEAD Jane Candidate</text:h>
    <text:p>Senior Engineer at Northwind.</text:p>
    <text:p>Caf&#233; — naïve • 日本語</text:p>
    <table:table><table:table-row>
      <table:table-cell><text:p>Skills</text:p></table:table-cell>
      <table:table-cell><text:p>TypeScript, PostgreSQL</text:p></table:table-cell>
    </table:table-row></table:table>
    <text:p>ODT_END PMP certification</text:p>
  </office:text></office:body>
</office:document-content>`,
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

function resumeScanImage() {
  const width = 1400;
  const height = 520;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#000000";
  ctx.font = "64px Arial";
  ctx.fillText("Jane Candidate", 80, 140);
  ctx.fillText("Senior Engineer", 80, 250);
  ctx.fillText("Northwind Billing Platform", 80, 360);
  return {
    png: canvas.toBuffer("image/png"),
    jpeg: canvas.toBuffer("image/jpeg", 95),
    width,
    height,
  };
}

const password = toResumeUserError(
  Object.assign(new Error("No password given"), { name: "PasswordException" }),
  "fallback",
);
assert(/password-protected/.test(password.message), "password-protected PDF is explained");
const missingModule = toResumeUserError(
  new Error("Cannot find module 'pdfjs-dist/package.json'"),
  "Could not read this resume.",
);
assert(missingModule.message === "Could not read this resume.", "module paths stay off the alert");

assert(!isSupportedResumeFilename("resume.exe"), "exe is rejected");
assert(isSupportedResumeFilename("cv.ODT"), "odt is accepted");
assert(isSupportedResumeFilename("scan.JPEG"), "jpeg is accepted");
assert(/ODT/.test(unsupportedResumeTypeMessage()), "unsupported message names ODT");

async function main() {
await rejects(
  () => parseResumeFile(Buffer.from("not a resume"), "resume.exe"),
  /Unsupported file type/,
  "exe upload",
);
await rejects(
  () => parseResumeFile(Buffer.from("   \n\n"), "empty.txt"),
  /no readable text/,
  "empty txt",
);
await rejects(
  () => parseResumeFile(Buffer.from("%PDF-1.4\n%%EOF"), "broken.pdf"),
  /corrupted|not a valid PDF|few characters|Could not read/,
  "corrupt pdf",
);
await rejects(
  () => parseResumeFile(Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0]), Buffer.alloc(128)]), "bad.doc"),
  /corrupted|not a valid Word|no readable text|Could not read/,
  "corrupt doc",
);

{
  const special = "Café — naïve • 日本語\nSkills\tTypeScript, PostgreSQL\n• Led the billing migration";
  const parsed = await parseResumeFile(Buffer.from(special, "utf8"), "resume.txt");
  assert(parsed.text.includes("Café — naïve • 日本語"), "txt keeps unicode");
  assert(parsed.text.includes("TypeScript, PostgreSQL"), "txt keeps the skills line");
  assert(parsed.text.includes("• Led the billing migration"), "txt keeps the bullet");
  assert(parsed.method === "text", "txt method");
  assert(!parsed.truncated, "txt is not truncated");
  const again = await parseResumeFile(Buffer.from(special, "utf8"), "resume.txt");
  assert(again.text === parsed.text, "re-upload returns the same text");
}

{
  const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("Café Northwind 日本語", "utf16le")]);
  const parsed = await parseResumeFile(utf16, "resume.txt");
  assert(parsed.text.includes("Café"), "utf-16 txt keeps Café");
  assert(parsed.text.includes("日本語"), "utf-16 txt keeps Japanese");
  assert(parsed.text.includes("Northwind"), "utf-16 txt keeps the employer");
}

{
  const markdown = "# Jane Candidate\n\n- Built the billing platform at Northwind\n- TypeScript, PostgreSQL\n";
  const parsed = await parseResumeFile(Buffer.from(markdown, "utf8"), "resume.md");
  assert(parsed.text.includes("Northwind"), "markdown keeps the employer");
  assert(parsed.text.includes("PostgreSQL"), "markdown keeps the skill");
}

{
  const rtf = String.raw`{\rtf1\ansi\ansicpg1252\uc1
{\fonttbl{\f0 Arial;}}
\f0 Jane Candidate\par
Senior Engineer at Northwind\par
Caf\'e9\emdash na\'efve\par
\bullet\tab TypeScript, PostgreSQL\cell\row
\u26085?\u26412?\u35486?\par
RTF_END PMP certification\par
}`;
  const parsed = await parseResumeFile(Buffer.from(rtf, "latin1"), "resume.rtf");
  assert(parsed.text.includes("Jane Candidate"), "rtf name");
  assert(parsed.text.includes("Northwind"), "rtf employer");
  assert(parsed.text.includes("Café"), "rtf hex accent");
  assert(parsed.text.includes("—"), "rtf emdash");
  assert(parsed.text.includes("•"), "rtf bullet");
  assert(parsed.text.includes("TypeScript, PostgreSQL"), "rtf skills");
  assert(parsed.text.includes("日本語"), "rtf unicode");
  assert(parsed.text.includes("RTF_END PMP certification"), "rtf ending");
  assert(!parsed.text.includes("fonttbl") && !parsed.text.includes("Arial"), "rtf skips the font table");
  assert(parsed.method === "rtf", "rtf method");
}

{
  const docx = await buildDesignedDocx();
  const legacy = await new WordExtractor().extract(docx);
  const legacyBody = legacy.getBody();
  assert(!legacyBody.includes("TEXTBOX_ONLY"), `legacy Word reader drops drawing text (got ${legacyBody.slice(0, 180)})`);
  assert(!legacyBody.includes("HEADER_ONLY"), "legacy Word reader drops the header");
  assert(legacyBody.includes("Jane Candidate"), "legacy reader keeps the short body name");
  assert(legacyBody.trim().length < 200, `legacy body stayed a short fragment (${legacyBody.trim().length})`);

  const parsed = await parseResumeFile(docx, "resume.docx");
  assert(parsed.text.includes("Jane Candidate"), "docx name");
  assert(parsed.text.includes("HEADER_ONLY Staff Engineer"), "docx header");
  assert(parsed.text.includes("TEXTBOX_ONLY Built the Northwind billing platform."), "docx text box");
  assert(parsed.text.split("TEXTBOX_ONLY").length - 1 === 1, "docx does not repeat the fallback copy");
  assert(!parsed.text.includes("FALLBACK_ONLY"), "docx drops the fallback duplicate");
  assert(parsed.text.includes("Café — naïve • 日本語"), "docx unicode");
  assert(parsed.text.includes("TypeScript, PostgreSQL"), "docx table");
  assert(parsed.text.includes("• Led the billing migration"), "docx bullet");
  assert(parsed.text.includes("AT&T network upgrade"), "docx entity");
  assert(parsed.text.includes("FOOTER_ONLY PMP certification"), "docx footer");
  assert(parsed.text.length > legacyBody.trim().length + 40, "docx is not the 12-character body fragment");
  assert(parsed.method === "docx", "docx method");

  const mislabeled = await parseResumeFile(docx, "resume.doc");
  assert(mislabeled.text.includes("TEXTBOX_ONLY"), "zip-based .doc is read as docx");
}

{
  const odt = await buildOdt();
  const parsed = await parseResumeFile(odt, "resume.odt");
  assert(parsed.text.includes("ODT_HEAD Jane Candidate"), "odt heading");
  assert(parsed.text.includes("Northwind"), "odt employer");
  assert(parsed.text.includes("Café — naïve • 日本語"), "odt unicode");
  assert(parsed.text.includes("TypeScript, PostgreSQL"), "odt table");
  assert(parsed.text.includes("ODT_END PMP certification"), "odt ending");
  assert(parsed.method === "odt", "odt method");
}

{
  const pdf = buildTextPdf([
    "PAGE_ONE_ALPHA\nJane Candidate\nSenior Engineer at Northwind\nSkills\tTypeScript, PostgreSQL\n- Led the billing migration",
    "PAGE_TWO_OMEGA\nEducation\nPMP certification\nCERT_END Kubernetes",
  ]);
  const slab = Buffer.alloc(pdf.length + 128, 0x20);
  pdf.copy(slab, 64);
  const pooled = slab.subarray(64, 64 + pdf.length);
  assert(pooled.byteOffset !== 0, "fixture buffer is a pooled view");
  const parsed = await parseResumeFile(pooled, "resume.pdf");
  assert(parsed.text.includes("PAGE_ONE_ALPHA"), "pdf first page");
  assert(parsed.text.includes("Northwind"), "pdf middle");
  assert(parsed.text.includes("TypeScript, PostgreSQL"), "pdf table line");
  assert(parsed.text.includes("PAGE_TWO_OMEGA"), "pdf second page");
  assert(parsed.text.includes("CERT_END Kubernetes"), "pdf last section");
  assert(parsed.pages === 2, `pdf page count (got ${parsed.pages})`);
  assert(parsed.method === "pdf-text", `pdf used the text layer (got ${parsed.method})`);
  assert(!parsed.truncated, "multi-page pdf is not truncated");
}

{
  const shortPdf = buildTextPdf(["Jane Candidate"]);
  await rejects(
    () => parseResumeFile(shortPdf, "fragment.pdf"),
    /few characters|no readable text/,
    "12-character pdf is not stored as the resume",
  );
}

{
  const line = "Experience line with TypeScript and PostgreSQL at Northwind.\n";
  const large = `START_KEEP\n${line.repeat(400)}MIDDLE_KEEP\n${line.repeat(400)}END_KEEP`;
  assert(large.length > 8000 && large.length < RESUME_TEXT_MAX, "fixture sits above the old 8000 cap");
  const parsed = await parseResumeFile(Buffer.from(large, "utf8"), "large.txt");
  assert(parsed.text.includes("START_KEEP"), "large resume keeps the start");
  assert(parsed.text.includes("MIDDLE_KEEP"), "large resume keeps the middle");
  assert(parsed.text.includes("END_KEEP"), "large resume keeps the end");
  assert(parsed.text.length === large.trim().length, "large resume is not clipped");
  assert(!parsed.truncated, "large resume under the ceiling is complete");
}

{
  const huge = `START_KEEP ${"word ".repeat(30_000)}END_DROP`;
  assert(huge.length > RESUME_TEXT_MAX, "over-cap fixture");
  const parsed = await parseResumeFile(Buffer.from(huge, "utf8"), "huge.txt");
  assert(parsed.truncated, "over-cap resume reports truncation");
  assert(parsed.warning?.includes("100,000"), "over-cap resume explains the ceiling");
  assert(parsed.text.includes("START_KEEP"), "over-cap resume keeps the start");
  assert(!parsed.text.includes("END_DROP"), "over-cap resume drops the tail explicitly");
  assert(parsed.text.length === RESUME_TEXT_MAX, `stored length is the ceiling (got ${parsed.text.length})`);
}

{
  const scan = resumeScanImage();
  const png = await parseResumeFile(scan.png, "resume.png");
  assert(/northwind/i.test(png.text), `png ocr reads the employer (got ${png.text.slice(0, 120)})`);
  assert(png.method === "ocr", "png uses OCR");
  assert(png.text.length > 20, "png ocr is not a 12-character fragment");

  const jpegPdf = buildImagePdf(scan.jpeg, scan.width, scan.height);
  const scanned = await parseResumeFile(jpegPdf, "scanned.pdf");
  assert(/northwind/i.test(scanned.text), `scanned pdf ocr reads the employer (got ${scanned.text.slice(0, 160)})`);
  assert(scanned.method === "pdf-ocr", `scanned pdf uses OCR (got ${scanned.method})`);
  assert(scanned.text.length > 20, "scanned pdf is not a 12-character fragment");
}

await closeResumeParser();
console.log("resume-parse.verify: ok");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

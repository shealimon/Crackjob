import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";

const desktopRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(desktopRoot, "..");
const tauriConfPath = path.join(desktopRoot, "src-tauri", "tauri.conf.json");
const outDir = path.join(
  desktopRoot,
  "src-tauri",
  "target",
  "release",
  "bundle",
  "msi",
);
const downloadsDir = path.join(repoRoot, "website", "public", "downloads");

function msiReleaseName(version) {
  return `CrackJobSetup-x64-${version}.msi`;
}

const websiteConstantsPath = path.join(
  repoRoot,
  "website",
  "src",
  "lib",
  "constants.ts",
);

const WINDOWS_DOWNLOAD_FILENAME_RE =
  /export const WINDOWS_APP_DOWNLOAD_FILENAME\s*=\s*"([^"]+)"\s*;/;

function syncWebsiteDownloadFilename(version) {
  const filename = msiReleaseName(version);
  const expectedLine = `export const WINDOWS_APP_DOWNLOAD_FILENAME = "${filename}";`;
  let content = readFileSync(websiteConstantsPath, "utf8");
  const current = WINDOWS_DOWNLOAD_FILENAME_RE.exec(content);
  if (current?.[1] === filename) {
    console.log(`Website download filename already ${filename}`);
    return;
  }
  if (!current) {
    throw new Error(
      "Could not find WINDOWS_APP_DOWNLOAD_FILENAME in website/src/lib/constants.ts",
    );
  }
  const next = content.replace(WINDOWS_DOWNLOAD_FILENAME_RE, expectedLine);
  const tmp = `${websiteConstantsPath}.${randomUUID()}.tmp`;
  try {
    writeFileSync(tmp, next);
    renameSync(tmp, websiteConstantsPath);
  } finally { rmSync(tmp, { force: true }); }
  console.log(
    `Website download filename: ${current[1]} → ${filename}`,
  );
}

function sha256(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex").toUpperCase();
}

function promote(source, dest, expectedHash) {
  const temp = `${dest}.${randomUUID()}.tmp`;
  try {
    copyFileSync(source, temp);
    if (sha256(temp) !== expectedHash) throw new Error("MSI changed during publication.");
    renameSync(temp, dest);
  } finally { rmSync(temp, { force: true }); }
}

const tauriConf = JSON.parse(readFileSync(tauriConfPath, "utf8"));
const version = tauriConf.version;
const releaseName = msiReleaseName(version);
const receipt = process.argv[2];
if (!receipt || !existsSync(receipt)) throw new Error("No verified MSI receipt from this build.");
const { path: sourceMsi, sha256: expectedHash } = JSON.parse(readFileSync(receipt, "utf8"));
if (!path.isAbsolute(sourceMsi) || path.extname(sourceMsi).toLowerCase() !== ".msi" || sha256(sourceMsi) !== expectedHash) {
  throw new Error("MSI does not match the signing receipt.");
}

mkdirSync(outDir, { recursive: true });
const destMsi = path.join(outDir, releaseName);
const signedDir = path.resolve(outDir, "../signed", version);
mkdirSync(signedDir, { recursive: true });
const hostTemp = path.join(signedDir, `${randomUUID()}.tmp`);
try {
  const verification = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-File",
    path.join(repoRoot, "scripts/sign-windows.ps1"), "-VerifyOnly", "-Path", sourceMsi,
    "-ExportServiceHost", hostTemp], { stdio: "inherit" });
  if (verification.status !== 0) throw new Error("Release MSI or its payload failed verification.");
  renameSync(hostTemp, path.join(signedDir, `${tauriConf.mainBinaryName}.exe`));
} finally { rmSync(hostTemp, { force: true }); }

if (path.resolve(sourceMsi) !== path.resolve(destMsi)) {
  promote(sourceMsi, destMsi, expectedHash);
}

mkdirSync(downloadsDir, { recursive: true });
const downloadMsi = path.join(downloadsDir, releaseName);
promote(destMsi, downloadMsi, expectedHash);
syncWebsiteDownloadFilename(version);

for (const name of readdirSync(downloadsDir)) {
  if (!name.toLowerCase().endsWith(".msi")) continue;
  if (name === releaseName) continue;
  if (
    /^Host Process for (Windows|Crackjob) Services_/i.test(name) ||
    /^Crackjob-Setup-/i.test(name) ||
    /^CrackJobSetup-/i.test(name)
  ) {
    unlinkSync(path.join(downloadsDir, name));
  }
}

console.log(`MSI released as: ${destMsi}`);
console.log(`Website download: ${downloadMsi}`);

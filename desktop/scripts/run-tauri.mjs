import { spawn, spawnSync } from "node:child_process";
import { homedir, tmpdir } from "node:os";
import { mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const desktopRoot = path.resolve(scriptsDir, "..");

const cargoBin = path.join(homedir(), ".cargo", "bin");
const env = { ...process.env };
const pathKey = env.Path ? "Path" : "PATH";
const current = env[pathKey] ?? "";
if (!current.toLowerCase().includes(cargoBin.toLowerCase())) {
  env.Path = `${cargoBin}${path.delimiter}${current}`;
  env.PATH = env.Path;
}

const args = process.argv.slice(2);
const command = args[0];
const skipBump =
  process.env.CRACK_SKIP_VERSION_BUMP === "1" ||
  args.includes("--no-bump");
const bumpScript = path.join(scriptsDir, "bump-msi-version.mjs");

function signingConfigured() {
  const pin = env.WINDOWS_CODE_SIGNING_CERT_THUMBPRINT || env.CRACK_CODE_SIGN_THUMBPRINT || "";
  const pfx = env.WINDOWS_CODE_SIGNING_CERT_PATH || env.CRACK_CODE_SIGN_PFX || "";
  return Boolean(pin.trim() || pfx.trim());
}

const cli = path.join(desktopRoot, "node_modules", "@tauri-apps", "cli", "tauri.js");
const tauriArgs = args.filter((arg) => arg !== "--no-bump");
const release = process.platform === "win32" && command === "build" &&
  !args.some((arg) => ["--no-bundle", "--debug", "-d", "--help", "-h"].includes(arg));
const ciRelease = args.includes("--ci") || env.CI === "true" || env.CI === "1";
if (release) {
  if (args.includes("--no-sign")) throw new Error("Cannot publish an unsigned Windows release.");
  if (!signingConfigured() && !ciRelease) {
    env.CRACK_ALLOW_UNSIGNED = "1";
    console.warn("No code-signing certificate configured. Building a local unsigned MSI (not published).");
  }
}
const signedRelease = release && env.CRACK_ALLOW_UNSIGNED !== "1";
if (signedRelease) {
  const check = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-File",
    path.resolve(desktopRoot, "../scripts/sign-windows.ps1"), "-Preflight"], { stdio: "inherit", env });
  if (check.status !== 0) process.exit(check.status ?? 1);
  const receiptDir = mkdtempSync(path.join(tmpdir(), "crackjob-release-"));
  env.CRACK_SIGNING_RECEIPT_DIR = receiptDir;
  process.on("exit", () => rmSync(receiptDir, { recursive: true, force: true }));
}

const child = spawn(process.execPath, [cli, ...tauriArgs], {
  stdio: "inherit",
  env,
  cwd: desktopRoot,
  windowsHide: false,
});

let shuttingDown = false;

function shutdown(signal = "SIGTERM") {
  if (shuttingDown || child.killed) return;
  shuttingDown = true;
  child.kill(signal);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

child.on("exit", (code) => {
  if (code === 0 && signedRelease) {
    const publish = spawnSync(
      process.execPath,
      [path.join(scriptsDir, "publish-msi.mjs"), path.join(env.CRACK_SIGNING_RECEIPT_DIR, "msi.json")],
      {
        stdio: "inherit",
        env,
        cwd: desktopRoot,
        windowsHide: false,
      },
    );
    if (publish.status !== 0) {
      process.exit(publish.status ?? 1);
      return;
    }
    // Patch bump (1.0.1 → 1.0.2 → …) after publish so the MSI matches version files first.
    if (!skipBump) {
      const bump = spawnSync(process.execPath, [bumpScript], {
        stdio: "inherit",
        env,
        cwd: desktopRoot,
        windowsHide: false,
      });
      if (bump.status !== 0) {
        process.exit(bump.status ?? 1);
        return;
      }
    }
    process.exit(0);
    return;
  }
  process.exit(code ?? 1);
});

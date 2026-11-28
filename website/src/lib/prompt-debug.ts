import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

type UserContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string; detail?: string } };

export function isPromptLoggingEnabled(): boolean {
  const v = process.env.CRACK_LOG_PROMPTS?.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

function formatUserContentForLog(
  userContent: string | UserContentPart[],
): { text: string; hasImage: boolean; imageDetail?: string } {
  if (typeof userContent === "string") {
    return { text: userContent, hasImage: false };
  }
  const textParts = userContent
    .filter((p): p is { type: "text"; text: string } => p.type === "text")
    .map((p) => p.text);
  const imagePart = userContent.find(
    (p): p is { type: "image_url"; image_url: { url: string; detail?: string } } =>
      p.type === "image_url",
  );
  const url = imagePart?.image_url?.url ?? "";
  const approxKb =
    url.startsWith("data:") ? Math.round((url.length * 3) / 4 / 1024) : undefined;
  const imageNote = imagePart
    ? `[image attached: detail=${imagePart.image_url.detail ?? "auto"}${approxKb !== undefined ? `, ~${approxKb} KB base64 omitted` : ""}]`
    : "";
  const text = [...textParts, imageNote].filter(Boolean).join("\n\n");
  return {
    text,
    hasImage: Boolean(imagePart),
    imageDetail: imagePart?.image_url?.detail,
  };
}

export type SolvePromptLogInput = {
  label: string;
  model: string;
  taskCategory?: string;
  maxOut?: number;
  system: string;
  userContent: string | UserContentPart[];
};

/** Dev-only: log full prompts when CRACK_LOG_PROMPTS=1 (never enable in production). */
export async function logSolvePrompt(input: SolvePromptLogInput): Promise<void> {
  if (!isPromptLoggingEnabled()) return;

  const user = formatUserContentForLog(input.userContent);
  const header = `[prompt] ${input.label} model=${input.model} task=${input.taskCategory ?? "—"} maxOut=${input.maxOut ?? "—"} systemChars=${input.system.length} userChars=${user.text.length}${user.hasImage ? " +image" : ""}`;

  console.info(header);
  console.info("----- SYSTEM -----\n" + input.system);
  console.info("----- USER -----\n" + user.text);

  try {
    const dir = path.join(process.cwd(), ".debug");
    await mkdir(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const body = [
      header,
      "",
      "===== SYSTEM =====",
      input.system,
      "",
      "===== USER =====",
      user.text,
      "",
    ].join("\n");
    await writeFile(path.join(dir, "prompt-last.txt"), body, "utf8");
    await writeFile(
      path.join(dir, `prompt-${stamp}.txt`),
      body,
      "utf8",
    );
  } catch (err) {
    console.warn("[prompt] failed to write .debug file:", err);
  }
}

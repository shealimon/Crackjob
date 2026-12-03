/**
 * Temporary multi-screenshot collection for Multiple Screenshot Mode.
 * Isolated per solve request; ordering is capture order.
 * Single-screenshot mode never uses this module's state.
 */
import { isValidCapturePayload } from "./interactiveCapture";

/** Configurable cap — keep request size and vision cost bounded. */
export const MAX_MULTI_SCREENSHOTS = 10;

export type MultiScreenshotItem = {
  id: string;
  imageBase64: string;
};

export function createMultiScreenshotCollection(): MultiScreenshotItem[] {
  return [];
}

function newItemId(): string {
  return `ms-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export type AppendMultiScreenshotResult =
  | { ok: true; items: MultiScreenshotItem[] }
  | { ok: false; items: MultiScreenshotItem[]; reason: "invalid" | "limit" };

/**
 * Append one capture. Failures leave prior items untouched.
 */
export function appendMultiScreenshot(
  items: MultiScreenshotItem[],
  imageBase64: string,
  max = MAX_MULTI_SCREENSHOTS,
): AppendMultiScreenshotResult {
  if (!isValidCapturePayload(imageBase64)) {
    return { ok: false, items, reason: "invalid" };
  }
  if (items.length >= max) {
    return { ok: false, items, reason: "limit" };
  }
  return {
    ok: true,
    items: [...items, { id: newItemId(), imageBase64 }],
  };
}

export function removeMultiScreenshot(
  items: MultiScreenshotItem[],
  id: string,
): MultiScreenshotItem[] {
  return items.filter((item) => item.id !== id);
}

export function clearMultiScreenshots(): MultiScreenshotItem[] {
  return createMultiScreenshotCollection();
}

/** Seed from an existing single-slot capture when enabling the mode. */
export function seedMultiScreenshotFromLatest(
  imageBase64: string | null | undefined,
  max = MAX_MULTI_SCREENSHOTS,
): MultiScreenshotItem[] {
  if (!isValidCapturePayload(imageBase64)) {
    return createMultiScreenshotCollection();
  }
  const result = appendMultiScreenshot([], imageBase64!, max);
  return result.ok ? result.items : [];
}

export function multiScreenshotImages(
  items: MultiScreenshotItem[],
): string[] {
  return items.map((item) => item.imageBase64);
}

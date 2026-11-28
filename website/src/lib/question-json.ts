const DROP = "DROP";

/** Pull every `question` string from a day JSON blob — no filtering. */
export function extractRawQuestionTexts(questionJson: string): string[] {
  try {
    const parsed = JSON.parse(questionJson) as {
      sessions?: Array<{
        entries?: Array<{ question?: string }>;
      }>;
    };
    const raw: string[] = [];
    for (const session of parsed.sessions ?? []) {
      for (const entry of session.entries ?? []) {
        const q = entry.question?.trim();
        if (q) raw.push(q);
      }
    }
    return raw;
  } catch {
    return [];
  }
}

/** Parse Luna JSON (array of strings, optional markdown fence). */
export function parsePolishResponse(content: string, count: number): Array<string | null> {
  const trimmed = content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
  const start = trimmed.indexOf("[");
  const end = trimmed.lastIndexOf("]");
  if (start < 0 || end <= start) {
    return Array.from({ length: count }, () => null);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed.slice(start, end + 1));
  } catch {
    return Array.from({ length: count }, () => null);
  }
  if (!Array.isArray(parsed)) {
    return Array.from({ length: count }, () => null);
  }
  return Array.from({ length: count }, (_, i) => {
    const item = parsed[i];
    const text =
      typeof item === "string"
        ? item
        : item && typeof item === "object" && "q" in item && typeof item.q === "string"
          ? item.q
          : "";
    const value = text.trim();
    if (!value || value.toUpperCase() === DROP) return null;
    return value;
  });
}

function extractJsonValue(content: string): unknown {
  const trimmed = content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
  const objStart = trimmed.indexOf("{");
  const objEnd = trimmed.lastIndexOf("}");
  if (objStart >= 0 && objEnd > objStart) {
    try {
      return JSON.parse(trimmed.slice(objStart, objEnd + 1));
    } catch {
      // fall through to array
    }
  }
  const arrStart = trimmed.indexOf("[");
  const arrEnd = trimmed.lastIndexOf("]");
  if (arrStart >= 0 && arrEnd > arrStart) {
    try {
      return JSON.parse(trimmed.slice(arrStart, arrEnd + 1));
    } catch {
      return null;
    }
  }
  return null;
}

/** 0-based keep indices from Luna similarity JSON. */
export function parseKeepIndices(content: string, count: number): number[] | null {
  if (count <= 0) return [];
  const parsed = extractJsonValue(content);
  let raw: unknown[] = [];
  if (Array.isArray(parsed)) {
    raw = parsed;
  } else if (parsed && typeof parsed === "object" && "keep" in parsed) {
    const keep = (parsed as { keep: unknown }).keep;
    if (!Array.isArray(keep)) return null;
    raw = keep;
  } else {
    return null;
  }

  const nums = raw
    .map((item) => {
      if (typeof item === "number" && Number.isInteger(item)) return item;
      if (typeof item === "string" && /^\d+$/.test(item.trim())) return Number(item.trim());
      return NaN;
    })
    .filter((n) => Number.isFinite(n));

  if (nums.length === 0) return null;
  const zeroBased = nums.every((n) => n >= 0 && n < count) && nums.some((n) => n === 0);
  const indices = (zeroBased ? nums : nums.map((n) => n - 1)).filter(
    (n) => n >= 0 && n < count,
  );
  const unique: number[] = [];
  for (const i of indices) {
    if (!unique.includes(i)) unique.push(i);
  }
  unique.sort((a, b) => a - b);
  return unique.length ? unique : null;
}

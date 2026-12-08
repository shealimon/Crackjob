/**
 * Accuracy metrics for one transcript against its verified reference.
 *
 *   WER  = (S + D + I) / N   on normalised word tokens
 *   CER  = (S + D + I) / N   on normalised characters
 *   critical-token accuracy  — numbers, names, operators, identifiers, terms
 *   completeness             — the first and last words of the question survived
 *
 * WER alone can hide a wrong number or a wrong language name, so pass/fail
 * requires every critical token as well.
 */
import type { Critical, CriticalKind } from "./dataset";
import { normalizeText, normalizeTokens, type NormalizeOptions } from "./normalize";

export type AlignOp = {
  op: "ok" | "sub" | "del" | "ins";
  ref?: string;
  hyp?: string;
};

export type WordAlignment = {
  ops: AlignOp[];
  substitutions: number;
  deletions: number;
  insertions: number;
  refWords: number;
  hypWords: number;
};

/**
 * Levenshtein alignment over words. A compound split differently on the two
 * sides ("back end" / "backend", "node js" / "nodejs") is treated as a match.
 */
export function alignWords(ref: string[], hyp: string[]): WordAlignment {
  const n = ref.length;
  const m = hyp.length;
  const INF = Number.MAX_SAFE_INTEGER;
  const cost: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(INF));
  // 0 ok/sub, 1 del, 2 ins, 3 two ref words = one hyp word, 4 one ref word = two hyp words
  const back: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(-1));
  cost[0]![0] = 0;
  for (let i = 0; i <= n; i += 1) {
    for (let j = 0; j <= m; j += 1) {
      const here = cost[i]![j]!;
      if (here === INF) continue;
      if (i < n && j < m) {
        const step = here + (ref[i] === hyp[j] ? 0 : 1);
        if (step < cost[i + 1]![j + 1]!) {
          cost[i + 1]![j + 1] = step;
          back[i + 1]![j + 1] = 0;
        }
      }
      if (i < n && here + 1 < cost[i + 1]![j]!) {
        cost[i + 1]![j] = here + 1;
        back[i + 1]![j] = 1;
      }
      if (j < m && here + 1 < cost[i]![j + 1]!) {
        cost[i]![j + 1] = here + 1;
        back[i]![j + 1] = 2;
      }
      if (i + 1 < n && j < m && ref[i]! + ref[i + 1]! === hyp[j] && here < cost[i + 2]![j + 1]!) {
        cost[i + 2]![j + 1] = here;
        back[i + 2]![j + 1] = 3;
      }
      if (i < n && j + 1 < m && ref[i] === hyp[j]! + hyp[j + 1]! && here < cost[i + 1]![j + 2]!) {
        cost[i + 1]![j + 2] = here;
        back[i + 1]![j + 2] = 4;
      }
    }
  }

  const ops: AlignOp[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const move = back[i]![j]!;
    if (move === 0) {
      ops.push({ op: ref[i - 1] === hyp[j - 1] ? "ok" : "sub", ref: ref[i - 1], hyp: hyp[j - 1] });
      i -= 1;
      j -= 1;
    } else if (move === 1) {
      ops.push({ op: "del", ref: ref[i - 1] });
      i -= 1;
    } else if (move === 2) {
      ops.push({ op: "ins", hyp: hyp[j - 1] });
      j -= 1;
    } else if (move === 3) {
      ops.push({ op: "ok", ref: ref[i - 1], hyp: hyp[j - 1] });
      ops.push({ op: "ok", ref: ref[i - 2], hyp: hyp[j - 1] });
      i -= 2;
      j -= 1;
    } else if (move === 4) {
      ops.push({ op: "ok", ref: ref[i - 1], hyp: `${hyp[j - 2]} ${hyp[j - 1]}` });
      i -= 1;
      j -= 2;
    } else break;
  }
  ops.reverse();
  return {
    ops,
    substitutions: ops.filter((item) => item.op === "sub").length,
    deletions: ops.filter((item) => item.op === "del").length,
    insertions: ops.filter((item) => item.op === "ins").length,
    refWords: n,
    hypWords: m,
  };
}

function charDistance(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, k) => k);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      row[j] = Math.min(
        prev[j]! + 1,
        row[j - 1]! + 1,
        prev[j - 1]! + (a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1),
      );
    }
    prev = row;
  }
  return prev[b.length]!;
}

export type CriticalResult = {
  text: string;
  kind: CriticalKind;
  /** The meaning was recognised (any accepted rendering, formatting ignored). */
  recognised: boolean;
  /** The reference's written form appears verbatim ("C#", "10,000", ".NET"). */
  written: boolean;
};

function squash(tokens: string[]): string {
  return tokens.join("");
}

function containsPhrase(haystack: string[], needle: string[]): boolean {
  const target = squash(needle);
  if (!target) return true;
  for (let start = 0; start < haystack.length; start += 1) {
    let acc = "";
    for (let end = start; end < haystack.length && acc.length < target.length; end += 1) {
      acc += haystack[end]!;
      if (acc === target) return true;
    }
  }
  return false;
}

function writtenFormPresent(text: string, hypothesis: string): boolean {
  const clean = (value: string) => value.toLowerCase().replace(/(\d),(?=\d{3})/g, "$1");
  const needle = clean(text);
  const hay = clean(hypothesis);
  let from = 0;
  while (from <= hay.length) {
    const at = hay.indexOf(needle, from);
    if (at < 0) return false;
    const before = at === 0 ? "" : hay[at - 1]!;
    const after = at + needle.length >= hay.length ? "" : hay[at + needle.length]!;
    const edgeOk = (ch: string, own: string) => !ch || !/[a-z0-9]/.test(ch) || !/[a-z0-9]/.test(own);
    if (edgeOk(before, needle[0]!) && edgeOk(after, needle[needle.length - 1]!)) return true;
    from = at + 1;
  }
  return false;
}

export function scoreCritical(
  critical: Critical[],
  hypothesis: string,
  options: NormalizeOptions = {},
): CriticalResult[] {
  const hypTokens = normalizeTokens(hypothesis, options);
  return critical.map((item) => {
    const renderings = [item.text, ...(item.accept ?? [])];
    const recognised = renderings.some((rendering) =>
      containsPhrase(hypTokens, normalizeTokens(rendering, options)),
    );
    return {
      text: item.text,
      kind: item.kind,
      recognised,
      written: writtenFormPresent(item.text, hypothesis),
    };
  });
}

export type TranscriptScore = {
  refNorm: string;
  hypNorm: string;
  refWords: number;
  substitutions: number;
  deletions: number;
  insertions: number;
  wer: number;
  refChars: number;
  charErrors: number;
  cer: number;
  critical: CriticalResult[];
  criticalTotal: number;
  criticalRecognised: number;
  /** No words dropped from the first three reference words. */
  startPreserved: boolean;
  /** No words dropped from the last three reference words. */
  endPreserved: boolean;
  complete: boolean;
  /** Compact list of what went wrong, for the report. */
  errors: string[];
  pass: boolean;
};

export function scoreTranscript(input: {
  reference: string;
  hypothesis: string;
  critical?: Critical[];
  options?: NormalizeOptions;
}): TranscriptScore {
  const options = input.options ?? {};
  const ref = normalizeTokens(input.reference, options);
  const hyp = normalizeTokens(input.hypothesis, options);
  const alignment = alignWords(ref, hyp);
  const wordErrors = alignment.substitutions + alignment.deletions + alignment.insertions;
  const refNorm = ref.join(" ");
  const hypNorm = hyp.join(" ");
  const charErrors = charDistance(refNorm, hypNorm);

  // Completeness: which reference words were dropped at either end.
  const refOps = alignment.ops.filter((item) => item.op !== "ins");
  const edge = Math.min(3, Math.max(1, Math.ceil(ref.length / 2)));
  const startPreserved = ref.length === 0 || !refOps.slice(0, edge).some((item) => item.op === "del");
  const endPreserved = ref.length === 0 || !refOps.slice(-edge).some((item) => item.op === "del");

  const critical = scoreCritical(input.critical ?? [], input.hypothesis, options);
  const criticalRecognised = critical.filter((item) => item.recognised).length;
  const wer = ref.length ? wordErrors / ref.length : hyp.length ? 1 : 0;

  const errors: string[] = [];
  for (const item of alignment.ops) {
    if (item.op === "sub") errors.push(`${item.ref}→${item.hyp}`);
    else if (item.op === "del") errors.push(`-${item.ref}`);
    else if (item.op === "ins") errors.push(`+${item.hyp}`);
  }

  // Short questions: one small slip in five words is already 20% WER, so allow
  // a single non-critical word error there. Longer ones must stay within 10%.
  const allowedWordErrors = ref.length < 10 ? 1 : Math.floor(ref.length * 0.1);
  const complete = startPreserved && endPreserved;
  const pass =
    hyp.length > 0 &&
    complete &&
    criticalRecognised === critical.length &&
    wordErrors <= allowedWordErrors;

  return {
    refNorm,
    hypNorm,
    refWords: ref.length,
    substitutions: alignment.substitutions,
    deletions: alignment.deletions,
    insertions: alignment.insertions,
    wer,
    refChars: refNorm.length,
    charErrors,
    cer: refNorm.length ? charErrors / refNorm.length : hypNorm.length ? 1 : 0,
    critical,
    criticalTotal: critical.length,
    criticalRecognised,
    startPreserved,
    endPreserved,
    complete,
    errors,
    pass,
  };
}

export type Aggregate = {
  cases: number;
  passed: number;
  refWords: number;
  wordErrors: number;
  wer: number;
  refChars: number;
  charErrors: number;
  cer: number;
  criticalTotal: number;
  criticalRecognised: number;
  criticalAccuracy: number | null;
  complete: number;
  completeness: number;
};

/** Corpus-level rates: errors summed over all cases, divided by reference length summed. */
export function aggregate(scores: TranscriptScore[]): Aggregate {
  const sum = (pick: (score: TranscriptScore) => number) => scores.reduce((acc, score) => acc + pick(score), 0);
  const refWords = sum((score) => score.refWords);
  const wordErrors = sum((score) => score.substitutions + score.deletions + score.insertions);
  const refChars = sum((score) => score.refChars);
  const charErrors = sum((score) => score.charErrors);
  const criticalTotal = sum((score) => score.criticalTotal);
  const criticalRecognised = sum((score) => score.criticalRecognised);
  const complete = scores.filter((score) => score.complete).length;
  return {
    cases: scores.length,
    passed: scores.filter((score) => score.pass).length,
    refWords,
    wordErrors,
    wer: refWords ? wordErrors / refWords : 0,
    refChars,
    charErrors,
    cer: refChars ? charErrors / refChars : 0,
    criticalTotal,
    criticalRecognised,
    criticalAccuracy: criticalTotal ? criticalRecognised / criticalTotal : null,
    complete,
    completeness: scores.length ? complete / scores.length : 0,
  };
}

export function criticalByKind(scores: TranscriptScore[]): Record<string, { total: number; recognised: number; written: number }> {
  const out: Record<string, { total: number; recognised: number; written: number }> = {};
  for (const score of scores) {
    for (const item of score.critical) {
      const slot = (out[item.kind] ||= { total: 0, recognised: 0, written: 0 });
      slot.total += 1;
      if (item.recognised) slot.recognised += 1;
      if (item.written) slot.written += 1;
    }
  }
  return out;
}

export { normalizeText };

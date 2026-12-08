/**
 * Text normalisation for scoring only. Never used on product transcripts.
 *
 * Reference and hypothesis go through the same rules so that pure formatting
 * differences are not counted as recognition errors:
 *   "C#" = "C sharp", ".NET" = "dot net", "10,000" = "ten thousand",
 *   "99.99%" = "99.99 percent", "==" = "double equals", "e-commerce" = "ecommerce".
 * A wrong word, number or name still differs after normalisation.
 */

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const SCALES: Record<string, number> = {
  hundred: 100, thousand: 1_000, million: 1_000_000, billion: 1_000_000_000, trillion: 1_000_000_000_000,
};

const FILLERS = new Set(["uh", "um", "uhm", "umm", "erm", "er", "ah", "mm", "hmm", "mhm", "eh", "huh", "uhh"]);

const SPELLING: Record<string, string> = {
  ok: "okay",
  colour: "color",
  behaviour: "behavior",
  centre: "center",
  licence: "license",
  programme: "program",
  grey: "gray",
  equals: "equal",
  underscores: "underscore",
  versus: "vs",
  alright: "all right",
  gonna: "going to",
  wanna: "want to",
  cannot: "can not",
};

const DIGITS = /^\d+(?:\.\d+)?$/;

function formatNumber(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return String(Number(value.toFixed(6)));
}

/** "fifteen thousand nine hundred ninety nine point five zero" → "15999.50". */
function wordsToNumbers(tokens: string[]): string[] {
  const out: string[] = [];
  let i = 0;
  const isUnit = (t: string | undefined) => t !== undefined && t in UNITS;
  const isTens = (t: string | undefined) => t !== undefined && t in TENS;
  const isScale = (t: string | undefined) => t !== undefined && t in SCALES;

  while (i < tokens.length) {
    const token = tokens[i]!;
    const startsNumber = isUnit(token) || isTens(token) || (DIGITS.test(token) && isScale(tokens[i + 1]));
    if (!startsNumber) {
      out.push(token);
      i += 1;
      continue;
    }

    let total = 0;
    let current = 0;
    /** Kind of the last number word folded into `current`. */
    let last: "none" | "unit" | "teen" | "tens" | "scale" | "digits" = "none";
    let consumed = 0;
    let j = i;
    while (j < tokens.length) {
      const word = tokens[j]!;
      if (DIGITS.test(word) && last === "none" && isScale(tokens[j + 1])) {
        current = Number(word);
        last = "digits";
      } else if (isUnit(word)) {
        const value = UNITS[word]!;
        const teen = value >= 10;
        // "twenty three" and "one hundred five" add; "nine nine" is two numbers.
        if (last === "none" || last === "scale" || (last === "tens" && !teen && value > 0)) {
          current += value;
          last = teen ? "teen" : "unit";
        } else break;
      } else if (isTens(word)) {
        if (last === "none" || last === "scale") {
          current += TENS[word]!;
          last = "tens";
        } else break;
      } else if (isScale(word)) {
        if (last === "none") break;
        const scale = SCALES[word]!;
        if (scale === 100) {
          current *= 100;
        } else {
          total += current * scale;
          current = 0;
        }
        last = "scale";
      } else break;
      j += 1;
      consumed = j - i;
    }
    if (!consumed) {
      out.push(token);
      i += 1;
      continue;
    }
    let text = formatNumber(total + current);
    i += consumed;

    // Spoken decimals: "point nine nine", "point five zero", "point eleven".
    if (tokens[i] === "point" && (isUnit(tokens[i + 1]) || tokens[i + 1] === "oh" || /^\d+$/.test(tokens[i + 1] ?? ""))) {
      let fraction = "";
      let k = i + 1;
      while (k < tokens.length) {
        const word = tokens[k]!;
        if (word === "oh") fraction += "0";
        else if (isUnit(word)) fraction += String(UNITS[word]);
        else if (/^\d+$/.test(word) && k === i + 1) fraction += word;
        else break;
        k += 1;
      }
      if (fraction) {
        text = `${text}.${fraction}`;
        i = k;
      }
    }
    out.push(text);
  }
  return out;
}

function expandSymbols(input: string): string {
  let text = input;
  // Names whose written form carries a symbol.
  text = text.replace(/\bc\s?#/g, "c sharp ").replace(/\bf\s?#/g, "f sharp ");
  text = text.replace(/\bc\s?\+\+/g, "c plus plus ");
  text = text.replace(/\.\s?net\b/g, " dot net").replace(/\bdotnet\b/g, "dot net");
  text = text.replace(/([a-z])\.js\b/g, "$1 js");
  text = text.replace(/\bci\s?[/-]?\s?cd\b/g, "cicd").replace(/\bc\.?\s?i\.?\s?c\.?\s?d\b\.?/g, "cicd");
  text = text.replace(/\bpl\s?\/\s?sql\b/g, "pl sql");
  text = text.replace(/\btcp\s?\/\s?ip\b/g, "tcp ip").replace(/\bi\s?\/\s?o\b/g, "io");
  text = text.replace(/\bo\s?\(([^)]{1,24})\)/g, "o of $1");
  // Operators, longest first.
  text = text.replace(/!==|===/g, (m) => (m === "===" ? " triple equals " : " not equals "));
  text = text.replace(/==/g, " double equals ").replace(/!=|<>/g, " not equals ");
  text = text.replace(/>=/g, " greater than or equal to ").replace(/<=/g, " less than or equal to ");
  text = text.replace(/&&/g, " double ampersand ").replace(/\|\|/g, " double pipe ");
  text = text.replace(/\?\?/g, " double question mark ").replace(/__/g, " double underscore ");
  text = text.replace(/\s>\s/g, " greater than ").replace(/\s<\s/g, " less than ");
  text = text.replace(/\s\+\s/g, " plus ").replace(/\s=\s/g, " equals ").replace(/\s\*\s/g, " asterisk ");
  text = text.replace(/(\w)_(?=\w)/g, "$1 underscore ");
  // Units and currency.
  text = text.replace(/(\d)\s?%/g, "$1 percent").replace(/\bper cent\b/g, "percent");
  text = text.replace(/\$\s?(\d[\d,]*(?:\.\d+)?)/g, "$1 dollars");
  text = text.replace(/(?:₹|\brs\.?)\s?(\d[\d,]*(?:\.\d+)?)/g, "$1 rupees");
  text = text.replace(/€\s?(\d[\d,]*(?:\.\d+)?)/g, "$1 euros").replace(/£\s?(\d[\d,]*(?:\.\d+)?)/g, "$1 pounds");
  text = text.replace(/(\d)\s?°/g, "$1 degrees");
  text = text.replace(/&/g, " and ");
  return text;
}

export type NormalizeOptions = {
  /** Drop hesitation sounds (human corpora transcribe them, STT usually does not). */
  dropFillers?: boolean;
};

export function normalizeTokens(input: string, options: NormalizeOptions = {}): string[] {
  let text = input
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, " ");

  text = expandSymbols(text);

  // Numbers written with digits.
  text = text.replace(/(\d),(?=\d{3}(?:\D|$))/g, "$1");
  text = text.replace(/(\d+)(?:st|nd|rd|th)\b/g, "$1");
  text = text.replace(/\b(\d+)k\b/g, "$1000");
  text = text.replace(/\b(\d{1,2}):00\b/g, "$1");
  text = text.replace(/\ba\.m\.?/g, "am").replace(/\bp\.m\.?/g, "pm");
  text = text.replace(/(\d)(am|pm)\b/g, "$1 $2");
  text = text.replace(/(^|\s)[-\u2212](\d)/g, "$1 minus $2");
  text = text.replace(/\ba (hundred|thousand|million|billion)\b/g, "one $1");

  // Keep decimal points inside numbers; everything else that is not a letter/digit becomes a space.
  text = text.replace(/'/g, "");
  text = text.replace(/(\d)\.(?=\d)/g, "$1\u0000");
  text = text.replace(/[^a-z0-9\u0000\s]/g, " ");
  text = text.replace(/\u0000/g, ".");

  let tokens = text.split(/\s+/).filter(Boolean);
  tokens = wordsToNumbers(tokens);

  // "10 million" → 10000000 when the count was already digits.
  const scaled: string[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]!;
    const next = tokens[i + 1];
    if (DIGITS.test(token) && next && next in SCALES) {
      scaled.push(formatNumber(Number(token) * SCALES[next]!));
      i += 1;
    } else scaled.push(token);
  }
  tokens = scaled;

  // "192 dot 168 dot 1 dot 10" → "192.168.1.10"; "minus 40" / "negative 40" → "-40".
  const joined: string[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]!;
    const prev = joined[joined.length - 1];
    if (
      (token === "dot" || token === "point") &&
      prev !== undefined &&
      /^[\d.]+$/.test(prev) &&
      /^\d+$/.test(tokens[i + 1] ?? "")
    ) {
      joined[joined.length - 1] = `${prev}.${tokens[i + 1]}`;
      i += 1;
      continue;
    }
    if ((token === "minus" || token === "negative") && DIGITS.test(tokens[i + 1] ?? "")) {
      joined.push(`-${tokens[i + 1]}`);
      i += 1;
      continue;
    }
    joined.push(token);
  }
  tokens = joined;

  // Spelling variants, British -ise/-isation, fillers.
  const spelled: string[] = [];
  for (const raw of tokens) {
    let token = SPELLING[raw] ?? raw;
    if (/[a-z]{4,}isation$/.test(token)) token = token.replace(/isation$/, "ization");
    else if (/[a-z]{4,}ise$/.test(token)) token = token.replace(/ise$/, "ize");
    else if (/[a-z]{4,}ised$/.test(token)) token = token.replace(/ised$/, "ized");
    else if (/[a-z]{4,}ising$/.test(token)) token = token.replace(/ising$/, "izing");
    if (options.dropFillers && FILLERS.has(token)) continue;
    for (const part of token.split(" ")) spelled.push(part);
  }
  tokens = spelled;

  // Spelled-out abbreviations: "a w s" → "aws", "c i c d" → "cicd".
  const merged: string[] = [];
  for (let i = 0; i < tokens.length; ) {
    let j = i;
    while (j < tokens.length && /^[a-z]$/.test(tokens[j]!)) j += 1;
    // "a s q l query": the leading "a" is the article when what follows is already an abbreviation.
    if (tokens[i] === "a" && j - i >= 4) {
      merged.push("a");
      i += 1;
      continue;
    }
    if (j - i >= 3) {
      merged.push(tokens.slice(i, j).join(""));
      i = j;
    } else {
      merged.push(tokens[i]!);
      i += 1;
    }
  }
  return merged;
}

export function normalizeText(input: string, options: NormalizeOptions = {}): string {
  return normalizeTokens(input, options).join(" ");
}

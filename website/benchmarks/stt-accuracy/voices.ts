/**
 * AI voice catalogue for the benchmark.
 *
 * `accentSource` matters when reading results:
 *   - "native":     the engine ships this voice with that accent.
 *   - "instructed": a neutral voice told to speak with the accent. It is an
 *                   approximation of the accent, not a recording of a speaker
 *                   from that region.
 */

export type AccentGroup = "indian" | "american" | "british" | "european" | "oceania_other";
export type Gender = "male" | "female";

export type Voice = {
  id: string;
  engine: "aura" | "openai" | "sapi";
  /** Engine model (aura / openai) or installed voice name (sapi). */
  model: string;
  /** OpenAI voice preset. */
  preset?: string;
  /** OpenAI accent / delivery instruction. */
  instructions?: string;
  /** SAPI rate, -10..10. */
  rate?: number;
  accentGroup: AccentGroup;
  accent: string;
  accentSource: "native" | "instructed";
  gender: Gender;
  style: "natural" | "robotic";
  pace: "normal" | "fast" | "slow";
};

const INTERVIEWER =
  "You are an interviewer asking a question in a technical job interview on a video call. " +
  "Say exactly the words in the text, in order, with nothing added, removed or reworded.";

function instructed(
  id: string,
  preset: string,
  gender: Gender,
  accentGroup: AccentGroup,
  accent: string,
  how: string,
  pace: Voice["pace"] = "normal",
): Voice {
  const speed =
    pace === "fast"
      ? "Speak quickly, the way a fast talker does, without pausing between phrases."
      : pace === "slow"
        ? "Speak slowly and deliberately, with clear gaps between phrases."
        : "Use a natural conversational pace.";
  return {
    id,
    engine: "openai",
    model: "gpt-4o-mini-tts",
    preset,
    instructions: `${INTERVIEWER} ${how} ${speed}`,
    accentGroup,
    accent,
    accentSource: "instructed",
    gender,
    style: "natural",
    pace,
  };
}

function aura(id: string, model: string, gender: Gender, accentGroup: AccentGroup, accent: string): Voice {
  return { id, engine: "aura", model, accentGroup, accent, accentSource: "native", gender, style: "natural", pace: "normal" };
}

function sapi(id: string, model: string, gender: Gender, rate: number, pace: Voice["pace"]): Voice {
  return {
    id,
    engine: "sapi",
    model,
    rate,
    accentGroup: "american",
    accent: "General American (robotic)",
    accentSource: "native",
    gender,
    style: "robotic",
    pace,
  };
}

/* Indian English — highest priority, so the largest group. */
export const INDIAN_VOICES: Voice[] = [
  instructed("in-north-m", "onyx", "male", "indian", "North Indian",
    "Speak English with a clear North Indian accent, like a native Hindi speaker from Delhi: retroflex t and d, v and w merged, syllable-timed rhythm."),
  instructed("in-south-f", "coral", "female", "indian", "South Indian",
    "Speak English with a clear South Indian accent, like an engineer from Chennai or Bengaluru: retroflex consonants, strong r, syllable-timed rhythm."),
  instructed("in-hyderabad-m", "ash", "male", "indian", "Hyderabad",
    "Speak English with a Hyderabadi Indian accent, like a software engineer from Hyderabad whose first languages are Telugu and Dakhini Urdu."),
  instructed("in-telugu-f", "nova", "female", "indian", "Telugu-influenced",
    "Speak English with a strong Telugu-influenced Indian accent: retroflex consonants, vowels added at the ends of words, syllable-timed rhythm."),
  instructed("in-tamil-m", "echo", "male", "indian", "Tamil-influenced",
    "Speak English with a strong Tamil-influenced Indian accent: retroflex consonants, strong rolled r, syllable-timed rhythm."),
  instructed("in-kannada-f", "sage", "female", "indian", "Kannada-influenced",
    "Speak English with a Kannada-influenced Indian accent, like a native Kannada speaker from Bengaluru."),
  instructed("in-malayalam-m", "verse", "male", "indian", "Malayalam-influenced",
    "Speak English with a strong Malayalam-influenced Indian accent, like a native Malayalam speaker from Kerala: rounded vowels, soft t and d, rolling intonation."),
  instructed("in-bengali-f", "shimmer", "female", "indian", "Bengali-influenced",
    "Speak English with a Bengali-influenced Indian accent, like a native Bengali speaker from Kolkata: rounded vowels, s and sh merged, v pronounced close to b."),
  instructed("in-marathi-m", "ballad", "male", "indian", "Marathi-influenced",
    "Speak English with a Marathi-influenced Indian accent, like a native Marathi speaker from Pune."),
  instructed("in-gujarati-f", "alloy", "female", "indian", "Gujarati-influenced",
    "Speak English with a Gujarati-influenced Indian accent, like a native Gujarati speaker from Ahmedabad: s and sh merged, short flat vowels."),
  instructed("in-fast-m", "ash", "male", "indian", "Indian English (fast)",
    "Speak English with a clear Indian accent, like an Indian software engineering manager.", "fast"),
  instructed("in-slow-f", "coral", "female", "indian", "Indian English (slow)",
    "Speak English with a clear Indian accent, like an Indian software engineering manager.", "slow"),
];

export const AMERICAN_VOICES: Voice[] = [
  aura("us-thalia-f", "aura-2-thalia-en", "female", "american", "General American"),
  aura("us-apollo-m", "aura-2-apollo-en", "male", "american", "General American"),
  aura("us-helena-f", "aura-2-helena-en", "female", "american", "General American"),
  aura("us-orion-m", "aura-2-orion-en", "male", "american", "General American"),
  aura("us-luna-f", "aura-2-luna-en", "female", "american", "General American"),
  aura("us-zeus-m", "aura-2-zeus-en", "male", "american", "General American"),
  { id: "us-oai-tts1-f", engine: "openai", model: "tts-1", preset: "nova", accentGroup: "american", accent: "General American", accentSource: "native", gender: "female", style: "natural", pace: "normal" },
  { id: "us-oai-tts1-m", engine: "openai", model: "tts-1", preset: "onyx", accentGroup: "american", accent: "General American", accentSource: "native", gender: "male", style: "natural", pace: "normal" },
];

export const AMERICAN_REGIONAL_VOICES: Voice[] = [
  instructed("us-newyork-m", "echo", "male", "american", "New York",
    "Speak with a strong New York City accent."),
  instructed("us-california-f", "shimmer", "female", "american", "California",
    "Speak with a relaxed Californian accent, with rising intonation at the ends of phrases."),
  instructed("us-southern-m", "onyx", "male", "american", "Southern American",
    "Speak with a Southern American accent, like someone from Georgia or Texas, with a drawl."),
];

export const BRITISH_VOICES: Voice[] = [
  aura("uk-draco-m", "aura-2-draco-en", "male", "british", "Standard Southern British"),
  aura("uk-pandora-f", "aura-2-pandora-en", "female", "british", "Standard Southern British"),
  aura("uk-helios-m", "aura-helios-en", "male", "british", "Standard Southern British"),
  aura("uk-athena-f", "aura-athena-en", "female", "british", "Standard Southern British"),
  instructed("uk-london-m", "ballad", "male", "british", "London",
    "Speak with a London accent, like someone who grew up in East London."),
  instructed("uk-northern-f", "sage", "female", "british", "Northern English",
    "Speak with a Northern English accent, like someone from Manchester or Leeds."),
  instructed("uk-scottish-m", "ash", "male", "british", "Scottish",
    "Speak with a clear Scottish accent, like someone from Glasgow, with rolled r sounds."),
  instructed("uk-welsh-f", "coral", "female", "british", "Welsh",
    "Speak with a Welsh accent, like someone from Cardiff, with a lilting, sing-song intonation."),
];

export const EUROPEAN_VOICES: Voice[] = [
  instructed("eu-german-m", "onyx", "male", "european", "German-influenced",
    "Speak English with a German accent, like a native German speaker: w pronounced as v, th as s or z, final consonants devoiced."),
  instructed("eu-french-f", "nova", "female", "european", "French-influenced",
    "Speak English with a French accent, like a native French speaker: dropped h, th as z, uvular r, stress on final syllables."),
  instructed("eu-spanish-m", "echo", "male", "european", "Spanish-influenced",
    "Speak English with a Spanish accent, like a native Spanish speaker from Madrid: rolled r, short vowels, an e sound before initial s clusters."),
  instructed("eu-italian-f", "shimmer", "female", "european", "Italian-influenced",
    "Speak English with an Italian accent, like a native Italian speaker: vowels added after final consonants, rolled r, musical intonation."),
  instructed("eu-dutch-m", "verse", "male", "european", "Dutch-influenced",
    "Speak English with a Dutch accent, like a native Dutch speaker from Amsterdam."),
  instructed("eu-polish-f", "alloy", "female", "european", "Eastern European-influenced",
    "Speak English with an Eastern European accent, like a native Polish speaker: hard rolled r, th as t or d, no reduced vowels."),
];

export const OTHER_VOICES: Voice[] = [
  aura("au-hyperion-m", "aura-2-hyperion-en", "male", "oceania_other", "Australian"),
  aura("au-theia-f", "aura-2-theia-en", "female", "oceania_other", "Australian"),
  instructed("nz-f", "sage", "female", "oceania_other", "New Zealand",
    "Speak with a New Zealand accent, like someone from Auckland."),
  aura("ie-angus-m", "aura-angus-en", "male", "oceania_other", "Irish"),
  aura("ph-amalthea-f", "aura-2-amalthea-en", "female", "oceania_other", "Filipino"),
];

export const ROBOTIC_VOICES: Voice[] = [
  sapi("robot-david", "Microsoft David Desktop", "male", 0, "normal"),
  sapi("robot-zira", "Microsoft Zira Desktop", "female", 0, "normal"),
  sapi("robot-david-fast", "Microsoft David Desktop", "male", 5, "fast"),
  sapi("robot-zira-slow", "Microsoft Zira Desktop", "female", -4, "slow"),
];

export const ALL_VOICES: Voice[] = [
  ...INDIAN_VOICES,
  ...AMERICAN_VOICES,
  ...AMERICAN_REGIONAL_VOICES,
  ...BRITISH_VOICES,
  ...EUROPEAN_VOICES,
  ...OTHER_VOICES,
  ...ROBOTIC_VOICES,
];

export function voiceById(id: string): Voice | undefined {
  return ALL_VOICES.find((voice) => voice.id === id);
}

export const ACCENT_GROUP_LABEL: Record<AccentGroup, string> = {
  indian: "Indian English",
  american: "American English",
  british: "British English",
  european: "European-accented English",
  oceania_other: "Australian / NZ / Irish / Filipino",
};

/**
 * Which voices read question number `index`. Deterministic, so a re-run uses
 * the same clips. Every question gets three Indian voices and one each from the
 * American, British and European groups; the smaller groups rotate in.
 */
export function voicesForQuestion(index: number): Voice[] {
  const pick = <T,>(list: T[], offset = 0) => list[(index + offset) % list.length]!;
  const out: Voice[] = [
    pick(INDIAN_VOICES, 0),
    pick(INDIAN_VOICES, 4),
    pick(INDIAN_VOICES, 8),
    pick(AMERICAN_VOICES),
    pick(BRITISH_VOICES),
    pick(EUROPEAN_VOICES),
  ];
  if (index % 2 === 0) out.push(pick(OTHER_VOICES, Math.floor(index / 2) - index));
  if (index % 3 === 0) out.push(pick(AMERICAN_REGIONAL_VOICES, Math.floor(index / 3) - index));
  if (index % 3 === 1) out.push(pick(ROBOTIC_VOICES, Math.floor(index / 3) - index));
  return out;
}

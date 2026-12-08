/**
 * Real human speech with verified transcripts, from openly licensed corpora on
 * the Hugging Face Hub (fetched through the public datasets-server API).
 *
 *   EdAcc         edinburghcstr/edacc         CC BY-SA 4.0  conversational, 40+ accents
 *   VCTK          sanchit-gandhi/vctk         CC BY 4.0     read sentences, UK / Irish / Indian
 *   Common Voice  WillHeld/india_accent_cv    CC0           read sentences, Indian speakers, home microphones
 *
 * None of these contain interview questions. They measure how the pipeline
 * copes with real voices, accents and microphones; the technical vocabulary is
 * covered by the AI-voice set.
 */
import fs from "node:fs";
import path from "node:path";
import { loadPcm, peakNormalize, toMonoWav, trimSilence, writeWavFloat } from "./audio";
import { CACHE_DIR, ensureDir } from "./config";
import { CLEAN_PEAK, PLAYBACK_RATE } from "./tts";
import type { AccentGroup, Gender } from "./voices";

export type HumanClip = {
  id: string;
  dataset: string;
  license: string;
  speakerId: string;
  accentGroup: AccentGroup;
  accent: string;
  gender: Gender | "unknown";
  /** read = scripted sentence, conversational = spontaneous speech. */
  speech: "read" | "conversational";
  reference: string;
  wav: string;
};

type HumanSource = {
  key: string;
  dataset: string;
  split: string;
  license: string;
  where: string;
  accentGroup: AccentGroup;
  accent: string;
  speech: HumanClip["speech"];
  count: number;
  perSpeaker: number;
  textField: string;
  speakerField: string;
  genderField: string;
};

const edacc = (key: string, accentValue: string, accentGroup: AccentGroup, accent: string, count = 14): HumanSource => ({
  key,
  dataset: "edinburghcstr/edacc",
  split: "test",
  license: "CC BY-SA 4.0",
  where: `"accent"='${accentValue}'`,
  accentGroup,
  accent,
  speech: "conversational",
  count,
  perSpeaker: 3,
  textField: "text",
  speakerField: "speaker",
  genderField: "gender",
});

const vctk = (key: string, where: string, accentGroup: AccentGroup, accent: string, count = 12): HumanSource => ({
  key,
  dataset: "sanchit-gandhi/vctk",
  split: "train",
  license: "CC BY 4.0",
  where,
  accentGroup,
  accent,
  speech: "read",
  count,
  perSpeaker: 4,
  textField: "text",
  speakerField: "speaker_id",
  genderField: "gender",
});

export const HUMAN_SOURCES: HumanSource[] = [
  // Indian English first.
  edacc("edacc-indian", "Indian English", "indian", "Indian English (conversational)", 40),
  vctk("vctk-indian", `"accent"='Indian'`, "indian", "Indian English (read)", 30),
  {
    key: "cv-india",
    dataset: "WillHeld/india_accent_cv",
    split: "train",
    license: "CC0 1.0",
    where: `"up_votes">=2 AND "down_votes"=0`,
    accentGroup: "indian",
    accent: "Indian English (read, home microphones)",
    speech: "read",
    count: 50,
    perSpeaker: 2,
    textField: "sentence",
    speakerField: "client_id",
    genderField: "gender",
  },
  edacc("edacc-us", "Mainstream US English", "american", "Mainstream US (conversational)", 24),
  edacc("edacc-ssb", "Southern British English", "british", "Southern British (conversational)", 16),
  edacc("edacc-scottish", "Scottish English", "british", "Scottish (conversational)", 14),
  vctk("vctk-london", `"region"='London'`, "british", "London (read)"),
  vctk("vctk-southern", `"region"='Southern England'`, "british", "Southern England (read)"),
  vctk("vctk-northern", `"region"='Manchester'`, "british", "Northern English, Manchester (read)"),
  vctk("vctk-yorkshire", `"region"='Yorkshire'`, "british", "Northern English, Yorkshire (read)"),
  vctk("vctk-scottish", `"region"='Edinburgh'`, "british", "Scottish, Edinburgh (read)"),
  vctk("vctk-welsh", `"accent"='Welsh'`, "british", "Welsh, Cardiff (read)"),
  edacc("edacc-spanish", "Spanish", "european", "Spanish L1 (conversational)"),
  edacc("edacc-italian", "Italian", "european", "Italian L1 (conversational)"),
  edacc("edacc-french", "French", "european", "French L1 (conversational)"),
  edacc("edacc-romanian", "Romanian", "european", "Romanian L1 (conversational)"),
  edacc("edacc-lithuanian", "Lithuanian", "european", "Lithuanian L1 (conversational)"),
  edacc("edacc-easteurope", "Eastern European", "european", "Eastern European (conversational)"),
  edacc("edacc-irish", "Irish English", "oceania_other", "Irish (conversational)"),
  vctk("vctk-irish", `"accent"='Irish'`, "oceania_other", "Irish (read)"),
  edacc("edacc-nigerian", "Nigerian English", "oceania_other", "Nigerian (conversational)"),
  edacc("edacc-kenyan", "Kenyan English", "oceania_other", "Kenyan (conversational)"),
];

const API = "https://datasets-server.huggingface.co";

type Row = Record<string, unknown>;

async function getJson(url: string): Promise<any> {
  let lastError = "";
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (response.ok) return await response.json();
      lastError = `${response.status} ${(await response.text()).slice(0, 160)}`;
      if (response.status !== 429 && response.status < 500) break;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 2000 * 2 ** attempt));
  }
  throw new Error(`datasets-server request failed: ${lastError}`);
}

function filterUrl(source: HumanSource, offset: number, length: number): string {
  const query = new URLSearchParams({
    dataset: source.dataset,
    config: "default",
    split: source.split,
    where: source.where,
    offset: String(offset),
    length: String(length),
  });
  return `${API}/filter?${query.toString()}`;
}

/** A transcript we can score: plain words, a sensible length, no annotation tags. */
function usableText(text: string, speech: HumanClip["speech"]): boolean {
  const trimmed = text.trim();
  if (!trimmed || /[<>\[\]{}()*_~|/\\]/.test(trimmed)) return false;
  if (/[^\x20-\x7e\u2018\u2019\u201c\u201d]/.test(trimmed)) return false;
  const words = trimmed.split(/\s+/).length;
  return speech === "conversational" ? words >= 8 && words <= 45 : words >= 5 && words <= 30;
}

function genderOf(value: unknown): HumanClip["gender"] {
  const text = String(value ?? "").toLowerCase();
  if (text.startsWith("f")) return "female";
  if (text.startsWith("m")) return "male";
  return "unknown";
}

async function download(url: string, file: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`audio download failed: ${response.status}`);
  fs.writeFileSync(file, Buffer.from(await response.arrayBuffer()));
}

async function fetchSource(source: HumanSource, log: (line: string) => void): Promise<HumanClip[]> {
  const dir = ensureDir(path.join(CACHE_DIR, "human", source.key));
  const manifest = path.join(dir, "manifest.json");
  if (fs.existsSync(manifest)) {
    const cached = JSON.parse(fs.readFileSync(manifest, "utf8")) as HumanClip[];
    if (cached.length && cached.every((clip) => fs.existsSync(clip.wav))) return cached;
  }

  const first = await getJson(filterUrl(source, 0, 1));
  const total = Number(first.num_rows_total ?? 0);
  if (!total) {
    log(`  ${source.key}: no rows match ${source.where}`);
    return [];
  }

  // Spread the pages across the split so several speakers are represented.
  const pageSize = 50;
  const pages = Math.min(8, Math.max(1, Math.ceil(total / pageSize)));
  const perSpeaker = new Map<string, number>();
  const seenText = new Set<string>();
  const clips: HumanClip[] = [];

  for (let page = 0; page < pages && clips.length < source.count; page += 1) {
    const offset = Math.min(Math.max(0, total - pageSize), Math.floor((page * total) / pages));
    const body = await getJson(filterUrl(source, offset, Math.min(pageSize, total)));
    const rows = (body.rows ?? []) as Array<{ row_idx: number; row: Row }>;
    // Round-robin over speakers inside the page.
    for (const item of rows) {
      if (clips.length >= source.count) break;
      const row = item.row;
      const text = String(row[source.textField] ?? "").trim();
      const speaker = String(row[source.speakerField] ?? "unknown").slice(0, 24);
      if (!usableText(text, source.speech) || seenText.has(text.toLowerCase())) continue;
      if ((perSpeaker.get(speaker) ?? 0) >= source.perSpeaker) continue;
      const audio = row.audio as Array<{ src?: string }> | undefined;
      const src = audio?.[0]?.src;
      if (!src) continue;

      const id = `${source.key}-${item.row_idx}`;
      const rawFile = path.join(dir, `${id}.src`);
      const wav = path.join(dir, `${id}.wav`);
      try {
        await download(src, rawFile);
        await toMonoWav(rawFile, `${wav}.tmp.wav`, PLAYBACK_RATE);
        const pcm = peakNormalize(trimSilence(loadPcm(`${wav}.tmp.wav`)), CLEAN_PEAK);
        const seconds = pcm.samples.length / pcm.sampleRate;
        if (seconds < 1.2 || seconds > 30) continue;
        fs.writeFileSync(wav, writeWavFloat(pcm));
      } catch (error) {
        log(`  ${id}: skipped (${error instanceof Error ? error.message : String(error)})`);
        continue;
      } finally {
        fs.rmSync(rawFile, { force: true });
        fs.rmSync(`${wav}.tmp.wav`, { force: true });
      }

      perSpeaker.set(speaker, (perSpeaker.get(speaker) ?? 0) + 1);
      seenText.add(text.toLowerCase());
      clips.push({
        id,
        dataset: source.dataset,
        license: source.license,
        speakerId: speaker,
        accentGroup: source.accentGroup,
        accent: source.accent,
        gender: genderOf(row[source.genderField]),
        speech: source.speech,
        reference: text,
        wav,
      });
    }
  }

  fs.writeFileSync(manifest, JSON.stringify(clips, null, 1), "utf8");
  log(`  ${source.key}: ${clips.length} clips from ${perSpeaker.size} speakers (${total} rows matched)`);
  return clips;
}

export async function fetchHumanClips(log: (line: string) => void = console.log, only?: string[]): Promise<HumanClip[]> {
  const out: HumanClip[] = [];
  for (const source of HUMAN_SOURCES) {
    if (only && !only.includes(source.key)) continue;
    try {
      out.push(...(await fetchSource(source, log)));
    } catch (error) {
      log(`  ${source.key}: unavailable (${error instanceof Error ? error.message : String(error)})`);
    }
  }
  return out;
}

/**
 * Your own recordings: put `name.wav` (or .mp3 / .m4a / .flac) next to
 * `name.txt` containing the exact words spoken, in `user-audio/`.
 * Optional `name.json`: { "accent": "Telugu-influenced", "accentGroup": "indian", "gender": "male" }.
 */
export async function loadUserClips(dir: string): Promise<HumanClip[]> {
  if (!fs.existsSync(dir)) return [];
  const out: HumanClip[] = [];
  for (const file of fs.readdirSync(dir)) {
    const match = /^(.+)\.(wav|mp3|m4a|flac|ogg|webm)$/i.exec(file);
    if (!match) continue;
    const base = match[1]!;
    const textFile = path.join(dir, `${base}.txt`);
    if (!fs.existsSync(textFile)) continue;
    const meta = fs.existsSync(path.join(dir, `${base}.json`))
      ? (JSON.parse(fs.readFileSync(path.join(dir, `${base}.json`), "utf8")) as Partial<HumanClip>)
      : {};
    const wav = path.join(ensureDir(path.join(CACHE_DIR, "user")), `${base}.wav`);
    await toMonoWav(path.join(dir, file), `${wav}.tmp.wav`, PLAYBACK_RATE);
    fs.writeFileSync(wav, writeWavFloat(peakNormalize(trimSilence(loadPcm(`${wav}.tmp.wav`)), CLEAN_PEAK)));
    fs.rmSync(`${wav}.tmp.wav`, { force: true });
    out.push({
      id: `user-${base}`,
      dataset: "user-audio",
      license: "private",
      speakerId: meta.speakerId ?? "user",
      accentGroup: meta.accentGroup ?? "indian",
      accent: meta.accent ?? "User recording",
      gender: meta.gender ?? "unknown",
      speech: "read",
      reference: fs.readFileSync(textFile, "utf8").trim(),
      wav,
    });
  }
  return out;
}

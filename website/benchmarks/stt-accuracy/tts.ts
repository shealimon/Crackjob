/**
 * Text-to-speech for benchmark clips, cached on disk.
 * Every clip ends up as mono 48 kHz 16-bit WAV, trimmed to the speech and
 * levelled to the same peak, i.e. what a speaker device would play.
 */
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadPcm, peakNormalize, toMonoWav, trimSilence, writeWavFloat } from "./audio";
import { CACHE_DIR, deepgramKey, ensureDir, openAiBase, openAiKey } from "./config";
import type { Voice } from "./voices";

export const PLAYBACK_RATE = 48_000;
/** Peak level of a clean clip, as a fraction of full scale (about -6 dBFS). */
export const CLEAN_PEAK = 0.5;

function clipHash(voice: Voice, text: string): string {
  return crypto
    .createHash("sha1")
    .update(JSON.stringify([voice.engine, voice.model, voice.preset ?? "", voice.instructions ?? "", voice.rate ?? 0, text]))
    .digest("hex")
    .slice(0, 16);
}

export function clipPath(voice: Voice, text: string): string {
  return path.join(CACHE_DIR, "clips", voice.id, `${clipHash(voice, text)}.wav`);
}

async function fetchWithRetry(url: string, init: RequestInit, label: string): Promise<Buffer> {
  let lastError = "";
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(120_000) });
      const body = Buffer.from(await response.arrayBuffer());
      if (response.ok) return body;
      lastError = `${response.status} ${body.toString("utf8").slice(0, 200)}`;
      if (response.status !== 429 && response.status < 500) break;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 1500 * 2 ** attempt));
  }
  throw new Error(`${label} failed: ${lastError}`);
}

async function auraSpeech(voice: Voice, text: string): Promise<Buffer> {
  const url = `https://api.deepgram.com/v1/speak?model=${encodeURIComponent(voice.model)}&encoding=linear16&sample_rate=${PLAYBACK_RATE}&container=wav`;
  return fetchWithRetry(
    url,
    {
      method: "POST",
      headers: { Authorization: `Token ${deepgramKey()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    },
    `Deepgram TTS ${voice.model}`,
  );
}

async function openAiSpeech(voice: Voice, text: string): Promise<Buffer> {
  const body: Record<string, unknown> = {
    model: voice.model,
    voice: voice.preset ?? "alloy",
    input: text,
    response_format: "wav",
  };
  if (voice.instructions && voice.model !== "tts-1") body.instructions = voice.instructions;
  return fetchWithRetry(
    `${openAiBase()}/audio/speech`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${openAiKey()}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    `OpenAI TTS ${voice.model}`,
  );
}

/** Windows built-in voices (System.Speech). One PowerShell process per clip. */
function sapiSpeech(voice: Voice, text: string, output: string): Promise<void> {
  const job = path.join(os.tmpdir(), `stt-bench-sapi-${crypto.randomUUID()}.json`);
  fs.writeFileSync(job, JSON.stringify({ voice: voice.model, rate: voice.rate ?? 0, text, output }), "utf8");
  const script = [
    "Add-Type -AssemblyName System.Speech;",
    `$job = Get-Content -Raw -Encoding UTF8 '${job.replace(/'/g, "''")}' | ConvertFrom-Json;`,
    "$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer;",
    "$synth.SelectVoice($job.voice);",
    "$synth.Rate = [int]$job.rate;",
    "$format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(48000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono);",
    "$synth.SetOutputToWaveFile($job.output, $format);",
    "$synth.Speak($job.text);",
    "$synth.Dispose();",
  ].join(" ");
  return new Promise((resolve, reject) => {
    execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], (error, _stdout, stderr) => {
      fs.rmSync(job, { force: true });
      if (error) reject(new Error(`SAPI TTS failed: ${stderr || error.message}`));
      else resolve();
    });
  });
}

/** Synthesise `text` with `voice` (or reuse the cached clip). Returns the WAV path. */
export async function synthesize(voice: Voice, text: string): Promise<string> {
  const target = clipPath(voice, text);
  if (fs.existsSync(target) && fs.statSync(target).size > 2_000) return target;
  ensureDir(path.dirname(target));
  const raw = `${target}.raw.wav`;
  const resampled = `${target}.48k.wav`;
  try {
    if (voice.engine === "sapi") {
      await sapiSpeech(voice, text, raw);
    } else {
      const audio = voice.engine === "aura" ? await auraSpeech(voice, text) : await openAiSpeech(voice, text);
      fs.writeFileSync(raw, audio);
    }
    await toMonoWav(raw, resampled, PLAYBACK_RATE);
    const pcm = peakNormalize(trimSilence(loadPcm(resampled)), CLEAN_PEAK);
    if (pcm.samples.length < PLAYBACK_RATE * 0.15) throw new Error(`TTS produced no audible speech (${voice.id})`);
    fs.writeFileSync(target, writeWavFloat(pcm));
    return target;
  } finally {
    fs.rmSync(raw, { force: true });
    fs.rmSync(resampled, { force: true });
  }
}

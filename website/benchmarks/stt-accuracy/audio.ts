/**
 * WAV I/O, ffmpeg decode, and signal helpers for the STT benchmark.
 * All benchmark audio is normalised to "playback" form first: mono float at the
 * rate the speaker device would run (48 kHz by default) — i.e. what WASAPI
 * loopback hands the desktop app.
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import ffmpegPath from "ffmpeg-static";

export type Pcm = {
  sampleRate: number;
  /** Mono, -1..1. */
  samples: Float32Array;
};

export function readWav(buf: Buffer): Pcm {
  if (buf.length < 12 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("Not a RIFF/WAVE file");
  }
  let offset = 12;
  let format = 1;
  let channels = 1;
  let sampleRate = 16_000;
  let bits = 16;
  let data: Buffer | null = null;
  while (offset + 8 <= buf.length) {
    const id = buf.toString("ascii", offset, offset + 4);
    let size = buf.readUInt32LE(offset + 4);
    const body = offset + 8;
    // Streaming encoders write 0 / 0xFFFFFFFF for an unknown data length.
    if (id === "data" && (size === 0 || size === 0xffffffff || body + size > buf.length)) {
      size = buf.length - body;
    }
    if (id === "fmt ") {
      format = buf.readUInt16LE(body);
      channels = buf.readUInt16LE(body + 2);
      sampleRate = buf.readUInt32LE(body + 4);
      bits = buf.readUInt16LE(body + 14);
      if (format === 0xfffe && size >= 26) format = buf.readUInt16LE(body + 24);
    } else if (id === "data") {
      data = buf.subarray(body, body + size);
      break;
    }
    offset = body + size + (size % 2);
  }
  if (!data) throw new Error("WAV has no data chunk");
  const bytesPerSample = bits / 8;
  const frames = Math.floor(data.length / (bytesPerSample * channels));
  const samples = new Float32Array(frames);
  for (let i = 0; i < frames; i += 1) {
    let acc = 0;
    for (let ch = 0; ch < channels; ch += 1) {
      const at = (i * channels + ch) * bytesPerSample;
      let value: number;
      if (format === 3 && bits === 32) value = data.readFloatLE(at);
      else if (bits === 16) value = data.readInt16LE(at) / 32768;
      else if (bits === 24) value = data.readIntLE(at, 3) / 8_388_608;
      else if (bits === 32) value = data.readInt32LE(at) / 2_147_483_648;
      else if (bits === 8) value = (data.readUInt8(at) - 128) / 128;
      else throw new Error(`Unsupported WAV sample format: format=${format} bits=${bits}`);
      acc += value;
    }
    samples[i] = acc / channels;
  }
  return { sampleRate, samples };
}

export function floatToInt16(samples: Float32Array): Int16Array {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const scaled = Math.round(samples[i]! * 32768);
    out[i] = scaled > 32767 ? 32767 : scaled < -32768 ? -32768 : scaled;
  }
  return out;
}

export function int16ToFloat(samples: Int16Array): Float32Array {
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) out[i] = samples[i]! / 32768;
  return out;
}

export function writeWavInt16(samples: Int16Array, sampleRate: number): Buffer {
  const dataSize = samples.length * 2;
  const wav = Buffer.alloc(44 + dataSize);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write("WAVE", 8);
  wav.write("fmt ", 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples.length; i += 1) wav.writeInt16LE(samples[i]!, 44 + i * 2);
  return wav;
}

export function writeWavFloat(pcm: Pcm): Buffer {
  return writeWavInt16(floatToInt16(pcm.samples), pcm.sampleRate);
}

export function ffmpeg(args: string[]): Promise<void> {
  if (!ffmpegPath) throw new Error("ffmpeg-static binary missing — run npm install in benchmarks/stt-accuracy");
  return new Promise((resolve, reject) => {
    execFile(
      ffmpegPath as unknown as string,
      ["-hide_banner", "-loglevel", "error", "-y", ...args],
      { maxBuffer: 16 * 1024 * 1024 },
      (error, _stdout, stderr) => {
        if (error) reject(new Error(`ffmpeg failed: ${stderr || error.message}`));
        else resolve();
      },
    );
  });
}

/** Any audio file → mono 16-bit WAV at `rate` (high-quality resample), optional filter chain. */
export async function toMonoWav(input: string, output: string, rate = 48_000, filter?: string) {
  fs.mkdirSync(path.dirname(output), { recursive: true });
  const args = ["-i", input, "-ac", "1", "-ar", String(rate)];
  if (filter) args.push("-af", filter);
  args.push("-c:a", "pcm_s16le", output);
  await ffmpeg(args);
}

export function loadPcm(file: string): Pcm {
  return readWav(fs.readFileSync(file));
}

export function rms(samples: Float32Array, from = 0, to = samples.length): number {
  let sum = 0;
  for (let i = from; i < to; i += 1) sum += samples[i]! * samples[i]!;
  return to > from ? Math.sqrt(sum / (to - from)) : 0;
}

export function peak(samples: Float32Array): number {
  let max = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const abs = Math.abs(samples[i]!);
    if (abs > max) max = abs;
  }
  return max;
}

/** RMS over frames that actually contain speech (ignores the silent gaps). */
export function activeRms(pcm: Pcm): number {
  const frame = Math.round(pcm.sampleRate * 0.02);
  const levels: number[] = [];
  for (let at = 0; at + frame <= pcm.samples.length; at += frame) {
    levels.push(rms(pcm.samples, at, at + frame));
  }
  const loud = Math.max(...levels, 0);
  const active = levels.filter((level) => level >= loud * 0.1);
  if (!active.length) return 0;
  return Math.sqrt(active.reduce((acc, level) => acc + level * level, 0) / active.length);
}

export function scale(pcm: Pcm, gain: number, clip = true): Pcm {
  const out = new Float32Array(pcm.samples.length);
  for (let i = 0; i < out.length; i += 1) {
    const value = pcm.samples[i]! * gain;
    out[i] = clip ? Math.max(-1, Math.min(1, value)) : value;
  }
  return { sampleRate: pcm.sampleRate, samples: out };
}

/** Scale so the loudest sample sits at `target` (0..1). */
export function peakNormalize(pcm: Pcm, target = 0.5): Pcm {
  const max = peak(pcm.samples);
  return max > 0 ? scale(pcm, target / max) : pcm;
}

export function pad(pcm: Pcm, leadMs: number, tailMs: number): Pcm {
  const lead = Math.round((pcm.sampleRate * leadMs) / 1000);
  const tail = Math.round((pcm.sampleRate * tailMs) / 1000);
  const out = new Float32Array(lead + pcm.samples.length + tail);
  out.set(pcm.samples, lead);
  return { sampleRate: pcm.sampleRate, samples: out };
}

/** Cut digital / near-silence from both ends so every clip starts on speech. */
export function trimSilence(pcm: Pcm, floor = 0.004): Pcm {
  const frame = Math.round(pcm.sampleRate * 0.01);
  let start = 0;
  while (start + frame <= pcm.samples.length && rms(pcm.samples, start, start + frame) < floor) start += frame;
  let end = pcm.samples.length;
  while (end - frame >= start && rms(pcm.samples, end - frame, end) < floor) end -= frame;
  // Keep a short natural margin so onsets / releases are not clipped.
  const margin = Math.round(pcm.sampleRate * 0.03);
  start = Math.max(0, start - margin);
  end = Math.min(pcm.samples.length, end + margin);
  return { sampleRate: pcm.sampleRate, samples: pcm.samples.slice(start, end) };
}

export function durationMs(pcm: Pcm): number {
  return Math.round((pcm.samples.length * 1000) / pcm.sampleRate);
}

/** Deterministic PRNG so noise conditions are reproducible run to run. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function seedFrom(text: string): number {
  let hash = 2_166_136_261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
}

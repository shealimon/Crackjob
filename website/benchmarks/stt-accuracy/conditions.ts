/**
 * Listening conditions applied to a clean clip before it enters the capture
 * pipeline. All are simulations: they model how the interviewer's audio can
 * reach the laptop (their microphone, their room, the call codec, the network,
 * the local output device) — they are not recordings made on that hardware.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { activeRms, ffmpeg, loadPcm, mulberry32, scale, seedFrom, writeWavFloat, type Pcm } from "./audio";

export type ConditionId =
  | "clean"
  | "low_volume"
  | "very_low_volume"
  | "high_volume"
  | "office_noise"
  | "fan_noise"
  | "keyboard_noise"
  | "echo"
  | "headset_mic"
  | "laptop_mic"
  | "usb_mic"
  | "voip_codec"
  | "packet_loss"
  | "device_44k"
  | "device_16k"
  | "device_8k"
  | "fast_speech"
  | "slow_speech"
  | "pitch_up"
  | "pitch_down";

export const CONDITION_LABEL: Record<ConditionId, string> = {
  clean: "Clear audio",
  low_volume: "Low volume (-30 dB)",
  very_low_volume: "Barely audible (-42 dB)",
  high_volume: "High volume (+14 dB, clipping)",
  office_noise: "Background office talk (SNR 12 dB)",
  fan_noise: "Fan noise (SNR 12 dB)",
  keyboard_noise: "Keyboard typing",
  echo: "Room echo",
  headset_mic: "Headset microphone (narrowband)",
  laptop_mic: "Laptop microphone (far-field)",
  usb_mic: "USB microphone",
  voip_codec: "Call codec (Opus 16 kbps)",
  packet_loss: "Network packet loss (5%)",
  device_44k: "Output device at 44.1 kHz",
  device_16k: "Output device at 16 kHz",
  device_8k: "Output device at 8 kHz (Bluetooth hands-free)",
  fast_speech: "Faster speech (1.3x)",
  slow_speech: "Slower speech (0.75x)",
  pitch_up: "Higher pitch (+3 semitones)",
  pitch_down: "Lower pitch (-3 semitones)",
};

export const ENVIRONMENT_CONDITIONS: ConditionId[] = [
  "low_volume",
  "very_low_volume",
  "high_volume",
  "office_noise",
  "fan_noise",
  "keyboard_noise",
  "echo",
  "headset_mic",
  "laptop_mic",
  "usb_mic",
  "voip_codec",
  "packet_loss",
  "device_44k",
  "device_16k",
  "device_8k",
  "fast_speech",
  "slow_speech",
  "pitch_up",
  "pitch_down",
];

async function viaFfmpeg(pcm: Pcm, args: string[], extension = "wav", decodeArgs: string[] = []): Promise<Pcm> {
  const id = crypto.randomUUID();
  const input = path.join(os.tmpdir(), `stt-bench-${id}-in.wav`);
  const middle = path.join(os.tmpdir(), `stt-bench-${id}-mid.${extension}`);
  const output = path.join(os.tmpdir(), `stt-bench-${id}-out.wav`);
  fs.writeFileSync(input, writeWavFloat(pcm));
  try {
    if (extension === "wav") {
      await ffmpeg(["-i", input, ...args, "-c:a", "pcm_s16le", output]);
    } else {
      await ffmpeg(["-i", input, ...args, middle]);
      await ffmpeg(["-i", middle, ...decodeArgs, "-c:a", "pcm_s16le", output]);
    }
    return loadPcm(output);
  } finally {
    for (const file of [input, middle, output]) fs.rmSync(file, { force: true });
  }
}

function filtered(pcm: Pcm, filter: string, rate = pcm.sampleRate): Promise<Pcm> {
  return viaFfmpeg(pcm, ["-af", filter, "-ar", String(rate), "-ac", "1"]);
}

function addNoise(pcm: Pcm, noise: Float32Array, snrDb: number): Pcm {
  const speech = activeRms(pcm);
  let sum = 0;
  for (let i = 0; i < noise.length; i += 1) sum += noise[i]! * noise[i]!;
  const noiseRms = Math.sqrt(sum / Math.max(1, noise.length));
  const gain = noiseRms > 0 ? speech / 10 ** (snrDb / 20) / noiseRms : 0;
  const out = new Float32Array(pcm.samples.length);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Math.max(-1, Math.min(1, pcm.samples[i]! + noise[i % noise.length]! * gain));
  }
  return { sampleRate: pcm.sampleRate, samples: out };
}

/** Pink-ish noise with a low hum: a desk fan / air conditioner. */
function fanNoise(length: number, sampleRate: number, seed: number): Float32Array {
  const random = mulberry32(seed);
  const out = new Float32Array(length);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i += 1) {
    const white = random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    const hum = Math.sin((2 * Math.PI * 120 * i) / sampleRate) * 0.15;
    out[i] = (b0 + b1 + b2 + white * 0.1848) * 0.2 + hum;
  }
  return out;
}

/** Short broadband clicks at typing rhythm. */
function keyboardNoise(length: number, sampleRate: number, seed: number): Float32Array {
  const random = mulberry32(seed);
  const out = new Float32Array(length);
  let at = Math.floor(random() * sampleRate * 0.2);
  while (at < length) {
    const clickLength = Math.floor(sampleRate * (0.012 + random() * 0.02));
    const level = 0.5 + random() * 0.5;
    for (let i = 0; i < clickLength && at + i < length; i += 1) {
      const envelope = Math.exp((-6 * i) / clickLength);
      out[at + i] += (random() * 2 - 1) * envelope * level;
    }
    // Key release, a little quieter.
    const release = at + Math.floor(sampleRate * (0.06 + random() * 0.03));
    for (let i = 0; i < clickLength / 2 && release + i < length; i += 1) {
      out[release + i] += (random() * 2 - 1) * Math.exp((-8 * i) / clickLength) * level * 0.4;
    }
    at += Math.floor(sampleRate * (0.09 + random() * 0.22));
  }
  return out;
}

/** Several other people talking at once, built from other benchmark clips. */
function babble(length: number, others: Pcm[], seed: number): Float32Array {
  const random = mulberry32(seed);
  const out = new Float32Array(length);
  for (const other of others) {
    if (!other.samples.length) continue;
    let at = Math.floor(random() * other.samples.length);
    for (let i = 0; i < length; i += 1) {
      out[i] += other.samples[at]!;
      at += 1;
      if (at >= other.samples.length) at = 0;
    }
  }
  return out;
}

function dropPackets(pcm: Pcm, lossRate: number, seed: number): Pcm {
  const random = mulberry32(seed);
  const frame = Math.round(pcm.sampleRate * 0.02);
  const out = pcm.samples.slice();
  for (let at = frame; at + frame <= out.length; at += frame) {
    if (random() >= lossRate) continue;
    // Concealment the way call clients do it: repeat the previous frame, faded.
    const burst = random() < 0.3 ? 3 : 1;
    for (let k = 0; k < burst && at + (k + 1) * frame <= out.length; k += 1) {
      const fade = k === 0 ? 0.6 : 0;
      for (let i = 0; i < frame; i += 1) {
        out[at + k * frame + i] = out[at - frame + i]! * fade;
      }
    }
    at += (burst - 1) * frame;
  }
  return { sampleRate: pcm.sampleRate, samples: out };
}

/**
 * Apply one condition. `others` are unrelated speech clips used for the
 * background-talk condition. `seedText` keeps noise identical between runs.
 */
export async function applyCondition(
  condition: ConditionId,
  clean: Pcm,
  seedText: string,
  others: Pcm[] = [],
): Promise<Pcm> {
  const seed = seedFrom(`${condition}:${seedText}`);
  switch (condition) {
    case "clean":
      return clean;
    case "low_volume":
      return scale(clean, 10 ** (-30 / 20));
    case "very_low_volume":
      return scale(clean, 10 ** (-42 / 20));
    case "high_volume":
      return scale(clean, 10 ** (14 / 20), true);
    case "office_noise":
      return addNoise(clean, babble(clean.samples.length, others, seed), 12);
    case "fan_noise":
      return addNoise(clean, fanNoise(clean.samples.length, clean.sampleRate, seed), 12);
    case "keyboard_noise":
      return addNoise(clean, keyboardNoise(clean.samples.length, clean.sampleRate, seed), 10);
    case "echo":
      return filtered(clean, "aecho=0.8:0.85:70|130|210:0.45|0.3|0.18");
    case "headset_mic":
      // Bluetooth hands-free profile: 8 kHz narrowband, band-limited.
      return filtered(clean, "highpass=f=250,lowpass=f=3400,aresample=8000,aresample=48000");
    case "laptop_mic": {
      const far = await filtered(clean, "highpass=f=180,lowpass=f=6500,aecho=0.8:0.75:22|41:0.4|0.25,volume=0.7");
      return addNoise(far, fanNoise(far.samples.length, far.sampleRate, seed), 20);
    }
    case "usb_mic":
      return filtered(clean, "highpass=f=70,acompressor=threshold=0.1:ratio=3:attack=5:release=80");
    case "voip_codec":
      return viaFfmpeg(
        clean,
        ["-ar", "16000", "-ac", "1", "-c:a", "libopus", "-b:a", "16k", "-application", "voip"],
        "ogg",
        ["-ar", String(clean.sampleRate), "-ac", "1"],
      );
    case "packet_loss":
      return dropPackets(clean, 0.05, seed);
    case "device_44k":
      return filtered(clean, "anull", 44_100);
    case "device_16k":
      return filtered(clean, "anull", 16_000);
    case "device_8k":
      return filtered(clean, "anull", 8_000);
    case "fast_speech":
      return filtered(clean, "atempo=1.3");
    case "slow_speech":
      return filtered(clean, "atempo=0.75");
    case "pitch_up":
      return filtered(clean, `asetrate=${Math.round(clean.sampleRate * 2 ** (3 / 12))},aresample=${clean.sampleRate},atempo=${(2 ** (-3 / 12)).toFixed(5)}`);
    case "pitch_down":
      return filtered(clean, `asetrate=${Math.round(clean.sampleRate * 2 ** (-3 / 12))},aresample=${clean.sampleRate},atempo=${(2 ** (3 / 12)).toFixed(5)}`);
  }
}

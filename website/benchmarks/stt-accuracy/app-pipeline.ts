/**
 * TypeScript port of the desktop capture pipeline in
 * `desktop/src-tauri/src/audio.rs`, so benchmark audio reaches Deepgram through
 * the same processing as real WASAPI loopback audio:
 *
 *   device frames (float32) → mono i16 → 16 kHz → level normalise → WAV / live PCM
 *
 * Integer truncation and rounding follow the Rust code. This is a hand port:
 * it is not checked bit-for-bit against the Rust build, so treat it as a close
 * model of the capture path, not the capture path itself.
 *
 * `PipelineOptions` exists to A/B a DSP change before it goes into Rust.
 */
import { floatToInt16, int16ToFloat, writeWavInt16, type Pcm } from "./audio";

export const SPEECH_RMS_THRESHOLD = 0.0018;
export const SPEECH_PEAK_THRESHOLD = 0.006;
export const TRAILING_SILENCE_RATIO = 0.18;
export const FRAME_MS = 20;
export const PRE_ROLL_MS = 80;
export const POST_ROLL_MS = 40;
export const MAX_UTTERANCE_MS = 45_000;
export const MIN_SPEECH_MS = 280;

export type PipelineOptions = {
  /** `audio.rs` behaviour the benchmark is modelling. */
  version: "v1" | "v2";
};

export const PIPELINE_V1: PipelineOptions = { version: "v1" };
export const PIPELINE_V2: PipelineOptions = { version: "v2" };

/** `silence_end_ms` — how long a pause must last before the utterance is taken. */
export function silenceEndMs(speechMs: number): number {
  if (speechMs < 900) return 520;
  if (speechMs < 2_200) return 360;
  if (speechMs < 7_000) return 480;
  if (speechMs < 18_000) return 620;
  return 920;
}

/** `pcm_to_mono_i16_samples` for a float32 device where both channels carry the same signal. */
export function deviceToMonoI16(playback: Float32Array): Int16Array {
  const out = new Int16Array(playback.length);
  for (let i = 0; i < playback.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, Math.fround(playback[i]!)));
    // Rust: `(sample * i16::MAX as f32) as i16` — f32 multiply, truncate toward zero.
    out[i] = Math.trunc(Math.fround(sample * 32767));
  }
  return out;
}

function roundHalfAway(value: number): number {
  return value < 0 ? -Math.round(-value) : Math.round(value);
}

function clampI16(value: number): number {
  return value > 32767 ? 32767 : value < -32768 ? -32768 : value;
}

function linearResample(samples: Int16Array, sampleRate: number, target: number): Int16Array {
  const outLen = Math.max(1, Math.floor((samples.length * target) / sampleRate));
  const out = new Int16Array(outLen);
  const last = samples.length - 1;
  for (let i = 0; i < outLen; i += 1) {
    const src = (i * sampleRate) / target;
    const idx = Math.min(Math.floor(src), last);
    const frac = Math.fround(src - idx);
    const a = samples[idx]!;
    const b = samples[Math.min(idx + 1, last)]!;
    out[i] = clampI16(roundHalfAway(Math.fround(a + (b - a) * frac)));
  }
  return out;
}

/** `resample_mono_16k` (v1): block average for integer ratios, linear interpolation otherwise. */
export function resampleMono16kV1(
  samples: Int16Array,
  sampleRate: number,
): { samples: Int16Array; rate: number } {
  const TARGET = 16_000;
  if (!samples.length || !sampleRate) return { samples: new Int16Array(0), rate: TARGET };
  if (sampleRate === TARGET) return { samples: samples.slice(), rate: TARGET };
  if (sampleRate < TARGET) return { samples: samples.slice(), rate: sampleRate };
  if (sampleRate % TARGET === 0) {
    const factor = sampleRate / TARGET;
    const out = new Int16Array(Math.floor(samples.length / factor));
    for (let i = 0; i < out.length; i += 1) {
      let acc = 0;
      for (let k = 0; k < factor; k += 1) acc += samples[i * factor + k]!;
      out[i] = clampI16(Math.trunc(acc / factor));
    }
    return { samples: out, rate: TARGET };
  }
  return { samples: linearResample(samples, sampleRate, TARGET), rate: TARGET };
}

/* -------------------------------------------------------------------------- */
/* v2 resampler: windowed-sinc low-pass before decimation                      */
/* -------------------------------------------------------------------------- */

const SINC_HALF_TAPS = 24;

function besselI0(x: number): number {
  let sum = 1;
  let term = 1;
  for (let k = 1; k < 32; k += 1) {
    term *= (x / (2 * k)) * (x / (2 * k));
    sum += term;
    if (term < 1e-12 * sum) break;
  }
  return sum;
}

const KAISER_BETA = 7.0;
const KAISER_NORM = besselI0(KAISER_BETA);

function kaiser(position: number): number {
  // position in -1..1
  const inside = 1 - position * position;
  return inside <= 0 ? 0 : besselI0(KAISER_BETA * Math.sqrt(inside)) / KAISER_NORM;
}

/**
 * Band-limited resample to 16 kHz. Cut-off sits just under the new Nyquist so
 * energy above 8 kHz (fricatives: s / f / sh / th) is removed instead of
 * folding back onto the speech band.
 * `phase` lets a stream continue across chunk boundaries with no dropped
 * samples; `history` carries the last input samples of the previous chunk.
 */
export function sincResampleTo16k(samples: Int16Array, sampleRate: number): Int16Array {
  const TARGET = 16_000;
  if (!samples.length) return new Int16Array(0);
  const ratio = sampleRate / TARGET; // input samples per output sample
  const cutoff = 0.92 / Math.max(1, ratio); // relative to input Nyquist*2 → cycles/sample * 2
  const span = SINC_HALF_TAPS * Math.max(1, ratio);
  const outLen = Math.floor(samples.length / ratio);
  const out = new Int16Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const center = i * ratio;
    const from = Math.max(0, Math.ceil(center - span));
    const to = Math.min(samples.length - 1, Math.floor(center + span));
    let acc = 0;
    let weight = 0;
    for (let n = from; n <= to; n += 1) {
      const distance = n - center;
      const x = Math.PI * cutoff * distance;
      const sinc = x === 0 ? 1 : Math.sin(x) / x;
      const w = sinc * kaiser(distance / span);
      acc += samples[n]! * w;
      weight += w;
    }
    out[i] = clampI16(Math.round(weight !== 0 ? acc / weight : 0));
  }
  return out;
}

export function resampleMono16k(
  samples: Int16Array,
  sampleRate: number,
  options: PipelineOptions,
): { samples: Int16Array; rate: number } {
  if (options.version === "v1") return resampleMono16kV1(samples, sampleRate);
  const TARGET = 16_000;
  if (!samples.length || !sampleRate) return { samples: new Int16Array(0), rate: TARGET };
  if (sampleRate === TARGET) return { samples: samples.slice(), rate: TARGET };
  if (sampleRate < TARGET) return { samples: samples.slice(), rate: sampleRate };
  return { samples: sincResampleTo16k(samples, sampleRate), rate: TARGET };
}

/** `force_16k` — live socket is declared 16 kHz, so sub-16k devices are upsampled. */
export function force16k(samples: Int16Array, sampleRate: number): Int16Array {
  if (!samples.length || !sampleRate || sampleRate === 16_000) return samples.slice();
  return linearResample(samples, sampleRate, 16_000);
}

/** Gain `normalize_for_speech` would apply to this buffer (1 = untouched), after DC removal. */
function speechGain(samples: Int16Array): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) peak = Math.max(peak, Math.abs(samples[i]!));
  if (peak < 500 || peak > 22_000) return 1;
  const gain = Math.min(Math.fround(22_000 / peak), 12);
  return gain < 1.15 ? 1 : gain;
}

function removeDc(samples: Int16Array) {
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) sum += samples[i]!;
  const mean = Math.trunc(sum / samples.length);
  if (Math.abs(mean) <= 40) return;
  for (let i = 0; i < samples.length; i += 1) samples[i] = clampI16(samples[i]! - mean);
}

/** `normalize_for_speech` — one gain for the whole buffer. Mutates `samples`. */
export function normalizeForSpeech(samples: Int16Array) {
  if (samples.length < 80) return;
  removeDc(samples);
  const gain = speechGain(samples);
  if (gain === 1) return;
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] = clampI16(roundHalfAway(Math.fround(samples[i]! * gain)));
  }
}

/** `encode_wav` — the clip a batch peek / take uploads. */
export function encodeTakeWav(playback: Pcm, options: PipelineOptions = PIPELINE_V1): Buffer {
  const mono = deviceToMonoI16(playback.samples);
  const { samples, rate } = resampleMono16k(mono, playback.sampleRate, options);
  normalizeForSpeech(samples);
  return writeWavInt16(samples, rate);
}

/**
 * Live gain that follows the level slowly instead of re-deciding it every pull.
 * v1 normalises each 40–200 ms pull on its own: a quiet consonant, a breath or
 * room noise between words is lifted to the same peak as the vowel next to it,
 * and the gain steps at every pull boundary.
 */
export class LiveGain {
  private gain = 1;
  private primed = false;

  apply(samples: Int16Array): Int16Array {
    const out = samples.slice();
    if (out.length < 80) return out;
    let peak = 0;
    for (let i = 0; i < out.length; i += 1) peak = Math.max(peak, Math.abs(out[i]!));
    let target = this.gain;
    if (peak >= 500) {
      // Speech-level pull: aim for the same 22k peak as the batch path.
      const wanted = peak > 22_000 ? 1 : Math.min(22_000 / peak, 12);
      const desired = wanted < 1.15 ? 1 : wanted;
      if (!this.primed) {
        target = desired;
        this.primed = true;
      } else if (desired < this.gain) {
        // Louder than expected — come down at once so nothing clips.
        target = desired;
      } else {
        // Quieter — rise slowly (about 1.5 s to close most of the gap).
        target = this.gain + (desired - this.gain) * 0.06;
      }
    }
    const start = this.gain;
    const step = (target - start) / out.length;
    for (let i = 0; i < out.length; i += 1) {
      out[i] = clampI16(Math.round(out[i]! * (start + step * (i + 1))));
    }
    this.gain = target;
    return out;
  }
}

/**
 * `pull_live_pcm` — the 16 kHz s16le pulls streamed to the live socket.
 * The desktop pulls every 80 ms, so real-time audio arrives in ~80 ms pieces.
 */
export function livePcmChunks(
  playback: Pcm,
  options: PipelineOptions = PIPELINE_V1,
  chunkMs = 80,
): Int16Array[] {
  const perChunk = Math.round((playback.sampleRate * chunkMs) / 1000);
  const chunks: Int16Array[] = [];
  const liveGain = new LiveGain();
  for (let at = 0; at < playback.samples.length; at += perChunk) {
    const raw = playback.samples.subarray(at, Math.min(playback.samples.length, at + perChunk));
    const mono = deviceToMonoI16(raw);
    const resampled = resampleMono16k(mono, playback.sampleRate, options);
    let samples = resampled.rate === 16_000 ? resampled.samples : force16k(resampled.samples, resampled.rate);
    if (options.version === "v1") normalizeForSpeech(samples);
    else samples = liveGain.apply(samples);
    if (samples.length) chunks.push(samples);
  }
  return chunks;
}

/* -------------------------------------------------------------------------- */
/* Voice activity segmentation (`find_utterance` + `take_chunk`)               */
/* -------------------------------------------------------------------------- */

export type Utterance = {
  /** Sample offsets into the playback buffer. */
  start: number;
  end: number;
  speechMs: number;
  /** Cut because it hit MAX_UTTERANCE_MS, not because the speaker paused. */
  forced: boolean;
  /** Playback time (ms) at which `take_chunk` would have released this clip. */
  takenAtMs: number;
};

function frameLevels(playback: Pcm): { rms: Float32Array; peak: Float32Array; frame: number } {
  const frame = Math.round((playback.sampleRate * FRAME_MS) / 1000);
  const count = Math.floor(playback.samples.length / frame);
  const rmsOut = new Float32Array(count);
  const peakOut = new Float32Array(count);
  for (let f = 0; f < count; f += 1) {
    let sum = 0;
    let max = 0;
    for (let i = f * frame; i < (f + 1) * frame; i += 1) {
      const value = Math.max(-1, Math.min(1, playback.samples[i]!));
      const abs = Math.abs(value);
      if (abs > max) max = abs;
      sum += value * value;
    }
    rmsOut[f] = Math.sqrt(sum / frame);
    peakOut[f] = max;
  }
  return { rms: rmsOut, peak: peakOut, frame };
}

/**
 * Replays `take_chunk` polling over a finished recording and returns the clips
 * the app would upload, in order. A question with an inner pause longer than
 * `silence_end_ms` comes back as more than one clip — exactly the case where
 * words can be lost or doubled at the seam.
 */
export function segmentUtterances(playback: Pcm): Utterance[] {
  const { rms, peak, frame } = frameLevels(playback);
  const preRoll = PRE_ROLL_MS / FRAME_MS;
  const postRoll = POST_ROLL_MS / FRAME_MS;
  const maxFrames = MAX_UTTERANCE_MS / FRAME_MS;
  const out: Utterance[] = [];
  let bufStart = 0;

  for (let available = 1; available <= rms.length; available += 1) {
    let speechStart = -1;
    let lastSpeechEnd = 0;
    let trailingMs = 0;
    let peakRms = SPEECH_RMS_THRESHOLD;
    for (let f = bufStart; f < available; f += 1) {
      const absSpeech = rms[f]! >= SPEECH_RMS_THRESHOLD || peak[f]! >= SPEECH_PEAK_THRESHOLD;
      const speech = speechStart < 0 ? absSpeech : absSpeech && rms[f]! >= peakRms * TRAILING_SILENCE_RATIO;
      if (speech) {
        if (speechStart < 0) speechStart = f;
        lastSpeechEnd = f + 1;
        trailingMs = 0;
        if (rms[f]! > peakRms) peakRms = rms[f]!;
      } else if (speechStart >= 0) {
        trailingMs += FRAME_MS;
      }
    }
    if (speechStart < 0) {
      bufStart = Math.max(bufStart, available - preRoll);
      continue;
    }
    const takeStart = Math.max(bufStart, speechStart - preRoll);
    bufStart = takeStart;
    const speechMs = (lastSpeechEnd - takeStart) * FRAME_MS;
    const complete = trailingMs >= silenceEndMs(speechMs);
    const hitMax = speechMs >= MAX_UTTERANCE_MS;
    if (!complete && !hitMax) continue;
    if (complete && speechMs < MIN_SPEECH_MS) {
      bufStart = lastSpeechEnd;
      continue;
    }
    const takeEnd = hitMax && !complete ? Math.min(takeStart + maxFrames, available) : Math.min(lastSpeechEnd + postRoll, available);
    out.push({
      start: takeStart * frame,
      end: takeEnd * frame,
      speechMs,
      forced: hitMax && !complete,
      takenAtMs: available * FRAME_MS,
    });
    bufStart = takeEnd;
  }
  return out;
}

export function sliceUtterance(playback: Pcm, utterance: Utterance): Pcm {
  return { sampleRate: playback.sampleRate, samples: playback.samples.slice(utterance.start, utterance.end) };
}

/** Would `encode_chunk` drop this clip as silence? */
export function hasSpeech(playback: Pcm): boolean {
  let sum = 0;
  let max = 0;
  for (let i = 0; i < playback.samples.length; i += 1) {
    const value = playback.samples[i]!;
    sum += value * value;
    max = Math.max(max, Math.abs(value));
  }
  const level = playback.samples.length ? Math.sqrt(sum / playback.samples.length) : 0;
  return level >= SPEECH_RMS_THRESHOLD || max >= SPEECH_PEAK_THRESHOLD;
}

export { floatToInt16, int16ToFloat };

/**
 * Runs one case through both speech-to-text paths the desktop uses and stores
 * the raw provider output:
 *
 *   batch  — silence takes cut by the capture VAD, each sent through the real
 *            `transcribeWavBuffer` (same request, key terms and post-processing
 *            as /api/ai/transcribe)
 *   live   — 80 ms pulls streamed in real time to the Deepgram socket opened
 *            with the real `buildDeepgramLiveUrl`
 *
 * Scoring and the app-logic replay happen in `evaluate.ts`, from this record.
 */
import fs from "node:fs";
import {
  PIPELINE_V1,
  encodeTakeWav,
  hasSpeech,
  livePcmChunks,
  segmentUtterances,
  sliceUtterance,
  type PipelineOptions,
} from "./app-pipeline";
import { loadPcm, pad, type Pcm } from "./audio";
import type { BenchCase } from "./cases";
import { applyCondition } from "./conditions";
import { recordLive, type LiveEvent, type LiveInterruption } from "./live";

export const LEAD_MS = 400;
/** Long enough for the live endpoint (3 s) and the slowest Auto Answer settle. */
export const TAIL_MS = 4_600;
const PULL_MS = 80;

export type TakeRecord = {
  startMs: number;
  endMs: number;
  speechMs: number;
  forced: boolean;
  takenAtMs: number;
  text: string;
  latencyMs: number;
  error?: string;
};

export type CaseRecord = {
  case: BenchCase;
  ranAt: string;
  audio: {
    deviceRate: number;
    speechStartMs: number;
    speechEndMs: number;
    endMs: number;
  };
  takes: TakeRecord[];
  /** The whole question as one clip — only when the VAD cut it into several takes (or none). */
  whole: { text: string; latencyMs: number; error?: string } | null;
  live: { events: LiveEvent[]; openMs: number; error?: string } | null;
  pullSpeech: boolean[];
  error?: string;
};

export type Transcriber = (wav: Buffer) => Promise<string>;

export type RunContext = {
  pipeline: PipelineOptions;
  /** Batch speech-to-text for one WAV clip. */
  transcribe: Transcriber;
  /** Live socket URL + token; null skips the live path. */
  live: { url: string; token: string } | null;
  /** Unrelated clips for the background-talk condition. */
  babblePool: string[];
  interruption?: LiveInterruption;
};

/** At most `limit` batch calls in flight, so measured latency is not queueing time. */
export function createLimiter(limit: number) {
  let active = 0;
  const waiting: Array<() => void> = [];
  return async function run<T>(job: () => Promise<T>): Promise<T> {
    if (active >= limit) await new Promise<void>((resolve) => waiting.push(resolve));
    active += 1;
    try {
      return await job();
    } finally {
      active -= 1;
      waiting.shift()?.();
    }
  };
}

const pcmCache = new Map<string, Pcm>();
function cachedPcm(file: string): Pcm {
  let pcm = pcmCache.get(file);
  if (!pcm) {
    pcm = loadPcm(file);
    if (pcmCache.size < 64) pcmCache.set(file, pcm);
  }
  return pcm;
}

function seedIndex(text: string, salt: number, modulo: number): number {
  let hash = 2_166_136_261 ^ salt;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16_777_619);
  }
  return (hash >>> 0) % Math.max(1, modulo);
}

async function timed(transcribe: Transcriber, wav: Buffer) {
  const started = Date.now();
  try {
    const text = await transcribe(wav);
    return { text, latencyMs: Date.now() - started };
  } catch (error) {
    return {
      text: "",
      latencyMs: Date.now() - started,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function runCase(item: BenchCase, context: RunContext): Promise<CaseRecord> {
  const ranAt = new Date().toISOString();
  if (!fs.existsSync(item.clip)) {
    return {
      case: item,
      ranAt,
      audio: { deviceRate: 0, speechStartMs: 0, speechEndMs: 0, endMs: 0 },
      takes: [],
      whole: null,
      live: null,
      pullSpeech: [],
      error: "clip missing (TTS or download failed)",
    };
  }
  const clean = loadPcm(item.clip);
  const others =
    item.condition === "office_noise"
      ? [0, 1, 2, 3].map((salt) => {
          const pool = context.babblePool.filter((file) => file !== item.clip);
          return cachedPcm(pool[seedIndex(item.id, salt, pool.length)]!);
        })
      : [];
  const conditioned = await applyCondition(item.condition, clean, item.id, others);
  const playback = pad(conditioned, LEAD_MS, TAIL_MS);
  const toMs = (samples: number) => Math.round((samples * 1000) / playback.sampleRate);
  const speechEndMs = LEAD_MS + toMs(conditioned.samples.length);
  const endMs = toMs(playback.samples.length);

  // Live path starts first: it runs in real time.
  const perPull = Math.round((playback.sampleRate * PULL_MS) / 1000);
  const pullSpeech: boolean[] = [];
  for (let at = 0; at < playback.samples.length; at += perPull) {
    pullSpeech.push(
      hasSpeech({ sampleRate: playback.sampleRate, samples: playback.samples.subarray(at, at + perPull) }),
    );
  }
  const livePromise = context.live
    ? recordLive({
        url: context.live.url,
        token: context.live.token,
        chunks: livePcmChunks(playback, context.pipeline, PULL_MS),
        interruption: context.interruption,
      })
    : Promise.resolve(null);

  // Batch path: the clips `take_chunk` would release.
  const utterances = segmentUtterances(playback);
  const takesPromise = Promise.all(
    utterances.map(async (utterance): Promise<TakeRecord> => {
      const wav = encodeTakeWav(sliceUtterance(playback, utterance), context.pipeline);
      const result = await timed(context.transcribe, wav);
      return {
        startMs: toMs(utterance.start),
        endMs: toMs(utterance.end),
        speechMs: utterance.speechMs,
        forced: utterance.forced,
        takenAtMs: utterance.takenAtMs,
        ...result,
      };
    }),
  );
  const wholePromise =
    utterances.length === 1
      ? Promise.resolve(null)
      : timed(
          context.transcribe,
          encodeTakeWav(
            {
              sampleRate: playback.sampleRate,
              samples: playback.samples.slice(
                Math.max(0, Math.round(((LEAD_MS - 80) * playback.sampleRate) / 1000)),
                Math.round(((speechEndMs + 40) * playback.sampleRate) / 1000),
              ),
            },
            context.pipeline,
          ),
        );

  const [live, takes, whole] = await Promise.all([livePromise, takesPromise, wholePromise]);
  return {
    case: item,
    ranAt,
    audio: { deviceRate: playback.sampleRate, speechStartMs: LEAD_MS, speechEndMs, endMs },
    takes,
    whole,
    live,
    pullSpeech,
  };
}

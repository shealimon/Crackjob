/**
 * Speech-to-text via Deepgram pre-recorded listen (`DEEPGRAM_API_KEY`).
 * Audio arrives as a finished WAV clip (peek or take), so this uses
 * `POST /v1/listen` rather than a live mic socket.
 * Model override: `DEEPGRAM_MODEL` (default `nova-3`).
 *
 * Deepgram closes an idle socket after about 5s. A new TCP+TLS handshake from
 * here is ~1.3s (measured: warm request ~300ms, cold ~1.4–1.6s), so every
 * cold or queued call is ~1s slower than it needs to be. Two things used to
 * force that:
 *   1. One shared socket — a peek and a take in flight together made the
 *      second wait for (or open) a connection.
 *   2. Aborting a superseded peek destroyed its socket, so the next call
 *      always paid a fresh handshake.
 * Now there is a small pool of warm sockets that are pinged round-robin
 * (each touched well inside the idle window), and a client abort stops
 * waiting for the response but lets the request finish so the socket stays
 * reusable.
 */

import https from "node:https";

const DEEPGRAM_HOST = process.env.DEEPGRAM_API_HOST?.trim() || "api.deepgram.com";
const DEFAULT_MODEL = "nova-3";
/** Warm sockets kept open. Peek + take + keepalive ping can overlap. */
const POOL_SIZE = 4;
/**
 * Idle sockets die at ~5s. One ping per tick lands on the least-recently-used
 * socket (fifo scheduling), so each socket is touched every
 * POOL_SIZE * KEEPALIVE_MS = 3.2s.
 */
const KEEPALIVE_MS = 800;
const PRIME_COOLDOWN_MS = 15_000;

export class TranscribeError extends Error {
  status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "TranscribeError";
    this.status = status;
  }
}

export type TranscribeWavOptions = {
  /** Live peek while the interviewer is still talking — only the last N seconds. */
  previewTail?: boolean;
  /** Client disconnected (superseded peek) — abort the Deepgram request. */
  signal?: AbortSignal;
};

/** Keep last `maxTailSec` of PCM so peek STT stays fast on long questions. */
function trimWavTail(bytes: Buffer, maxTailSec: number): Buffer {
  if (maxTailSec <= 0 || bytes.length <= 44) return bytes;
  const pcm = bytes.subarray(44);
  const sampleRate = bytes.readUInt32LE(24) || 16000;
  const channels = bytes.readUInt16LE(22) || 1;
  const bits = bytes.readUInt16LE(34) || 16;
  const bytesPerSec = (sampleRate * channels * bits) / 8;
  const maxPcm = Math.floor(maxTailSec * bytesPerSec);
  if (pcm.length <= maxPcm) return bytes;
  const tail = pcm.subarray(pcm.length - maxPcm);
  const out = Buffer.alloc(44 + tail.length);
  bytes.copy(out, 0, 0, 44);
  tail.copy(out, 44);
  out.writeUInt32LE(36 + tail.length, 4);
  out.writeUInt32LE(tail.length, 40);
  return out;
}

function prepareWavBytes(bytes: Buffer, options?: TranscribeWavOptions): Buffer {
  if (!options?.previewTail) return bytes;
  const maxSec = Number(process.env.STT_PREVIEW_TAIL_SEC ?? "8");
  if (!Number.isFinite(maxSec) || maxSec <= 0) return bytes;
  return trimWavTail(bytes, maxSec);
}

/**
 * Words the interviewer actually says. Deepgram is biased toward these, and
 * the repair below maps a sound-alike span onto the same list. Add the real
 * term here — not each wrong spelling.
 * Nova-3 accepts up to 100 keyterms.
 */
const INTERVIEW_TERMS = [
  "async",
  "await",
  "async await",
  "API",
  "JSON",
  "kwargs",
  "args",
  "mutex",
  "semaphore",
  "LRU",
  "BFS",
  "DFS",
  "hashmap",
  "hash map",
  "PostgreSQL",
  "postgres",
  "Redis",
  "Kubernetes",
  "binary search",
  "dynamic programming",
  "polymorphism",
  "encapsulation",
  "abstraction",
  "inheritance",
  "microservice",
  "microservices",
  "NoSQL",
  "GraphQL",
  "OAuth",
  "JWT",
  "webhook",
  "deadlock",
  "goroutine",
  "closure",
  "protobuf",
  "gRPC",
  "nginx",
  "elasticsearch",
  "cassandra",
  "mongodb",
  "kafka",
  "docker",
  "terraform",
  "recursion",
  "memoization",
  "idempotent",
  "serialization",
  "middleware",
  "debounce",
  "throttle",
  "websocket",
  "linked list",
  "binary tree",
  "Big O",
] as const;

const INTERVIEW_KEYTERMS = INTERVIEW_TERMS;

const LANGUAGE_CODES: Record<string, string> = {
  english: "en",
  hindi: "hi",
  spanish: "es",
  french: "fr",
  german: "de",
  portuguese: "pt",
  italian: "it",
  japanese: "ja",
  korean: "ko",
  chinese: "zh",
  arabic: "ar",
  bengali: "bn",
  tamil: "ta",
  telugu: "te",
  marathi: "mr",
  gujarati: "gu",
  kannada: "kn",
  malayalam: "ml",
  punjabi: "pa",
  urdu: "ur",
  russian: "ru",
  dutch: "nl",
  turkish: "tr",
  vietnamese: "vi",
  indonesian: "id",
};

function meetingLanguageToWhisperCode(language?: string): string | undefined {
  if (!language) return "en";
  const normalized = language.toLowerCase().replace(/\s*\(recommended\)\s*/g, "").trim();
  if (normalized.startsWith("auto")) return undefined;
  for (const [key, code] of Object.entries(LANGUAGE_CODES)) {
    if (normalized.startsWith(key)) return code;
  }
  return undefined;
}

const TERM_STOPWORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "of",
  "to",
  "in",
  "on",
  "is",
  "it",
  "no",
  "not",
  "for",
  "you",
  "we",
  "be",
]);

/** How the word sounds after the usual speech-to-text letter swaps. */
function spokenKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .replace(/ph/g, "f")
    .replace(/ck/g, "k")
    .replace(/x/g, "ks")
    .replace(/y/g, "i")
    .replace(/c/g, "k")
    .replace(/z/g, "s")
    .replace(/(.)\1+/g, "$1");
}

/**
 * Consonant skeleton. The last stop (k/t/d/…) is one class, so
 * "a wake" and "await" land on the same key without listing that pair.
 */
function coarseKey(raw: string): string {
  const fine = spokenKey(raw);
  const consonants = fine.replace(/[aeiou]/g, "");
  if (consonants.length < 2) return fine;
  const last = consonants.charAt(consonants.length - 1);
  const softened = /[ktdgpb]/.test(last) ? `${consonants.slice(0, -1)}x` : consonants;
  return softened.replace(/(.)\1+/g, "$1");
}

const termByKey = new Map<string, string>();
const termByCoarse = new Map<string, string>();
for (const term of INTERVIEW_TERMS) {
  if (term.includes(" ")) continue;
  const key = spokenKey(term);
  if (key.length < 4) continue;
  if (!termByKey.has(key)) termByKey.set(key, term);
  const coarse = coarseKey(term);
  const prior = termByCoarse.get(coarse);
  if (!prior) termByCoarse.set(coarse, term);
  else if (prior !== term) termByCoarse.set(coarse, "");
}

function phraseTerm(words: string[]): string | null {
  const joined = words.join(" ").toLowerCase();
  for (const term of INTERVIEW_TERMS) {
    if (term.includes(" ") && term.toLowerCase() === joined) return term;
  }
  return null;
}

/**
 * Article + word ("a sink", "a wake") may be one letter off a term.
 * A bare English word may not — "sink" itself must stay "sink".
 * Reject a match whose only difference is a glued leading "a" ("a stack" ≠ a term).
 */
function matchGluedArticle(article: string, word: string): string | null {
  const surface = article + word;
  const fine = spokenKey(surface);
  const coarse = coarseKey(surface);
  if (fine.length < 4 || coarse.length < 2) return null;
  const exact = termByKey.get(fine);
  if (exact) return exact;
  const term = termByCoarse.get(coarse);
  if (!term) return null;
  const termFine = spokenKey(term);
  if (Math.abs(termFine.length - fine.length) > 1) return null;
  if (fine === `a${termFine}` || termFine === `a${fine}`) return null;
  return term;
}

function matchExactToken(word: string): string | null {
  if (TERM_STOPWORDS.has(word.toLowerCase())) return null;
  return termByKey.get(spokenKey(word)) ?? null;
}

/**
 * Rewrite speech-to-text spans that sound like an interview term.
 * "a sink and a wake" → "async and await" because each half sounds like a term,
 * not because that sentence is hard-coded.
 */
export function repairInterviewHomophones(text: string): string {
  const parts = text.match(/[A-Za-z0-9']+|[^A-Za-z0-9']+/g);
  if (!parts) return text;
  const isWord = (part: string) => /[A-Za-z0-9]/.test(part);
  const out: string[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i]!;
    if (!isWord(part)) {
      out.push(part);
      continue;
    }
    let next = i + 1;
    while (next < parts.length && !isWord(parts[next]!)) next += 1;
    const gap = next < parts.length ? parts.slice(i + 1, next).join("") : "";
    const second = next < parts.length ? parts[next]! : "";
    const tightGap = gap.trim() === "";

    if (second && tightGap) {
      const asPhrase = phraseTerm([part, second]);
      if (asPhrase) {
        out.push(asPhrase);
        i = next;
        continue;
      }
      const lower = part.toLowerCase();
      if ((lower === "a" || lower === "an") && !TERM_STOPWORDS.has(second.toLowerCase())) {
        const glued = matchGluedArticle(lower === "an" ? "an" : "a", second);
        if (glued) {
          out.push(glued);
          i = next;
          continue;
        }
      }
      if (
        part.length >= 4 &&
        second.length >= 2 &&
        !TERM_STOPWORDS.has(part.toLowerCase()) &&
        !TERM_STOPWORDS.has(second.toLowerCase())
      ) {
        const fused = termByKey.get(spokenKey(part + second));
        if (fused && !fused.includes(" ")) {
          out.push(fused);
          i = next;
          continue;
        }
      }
    }

    out.push(matchExactToken(part) ?? part);
  }
  return out.join("");
}

function scrubTranscript(text: string) {
  const trimmed = repairInterviewHomophones(text.trim());
  if (
    /\b(ignore filler words|no commentary|job interview\.?\s*transcribe|transcribe the interviewer'?s spoken question|live job interview\.?\s*coding)\b/i.test(
      trimmed,
    )
  ) {
    return "";
  }
  return trimmed;
}

function deepgramApiKey() {
  const key = process.env.DEEPGRAM_API_KEY?.trim().replace(/^["']|["']$/g, "") ?? "";
  if (!key) {
    throw new TranscribeError("Deepgram API key is not configured on the server", 500);
  }
  return key;
}

/** Bump when the pool's shape/behavior changes so a running dev server replaces the old one. */
const POOL_VERSION = 2;

type DeepgramPool = {
  version: number;
  agent: https.Agent;
  timer: ReturnType<typeof setInterval> | null;
  /** Keepalive pings currently in flight. */
  pinging: number;
  /** Last time new sockets were primed with a throwaway clip. */
  lastPrimeAt: number;
};

const poolGlobal = globalThis as typeof globalThis & {
  __crackDeepgramPool?: DeepgramPool;
};

function countSockets(agent: https.Agent): number {
  let total = 0;
  for (const list of Object.values(agent.sockets)) total += list?.length ?? 0;
  for (const list of Object.values(agent.freeSockets)) total += list?.length ?? 0;
  return total;
}

/**
 * ~4s of 16kHz mono silence (~128KB). A brand-new TCP connection starts with a
 * tiny congestion window, so the first real audio upload on it needs several
 * ~300ms round trips (measured: ~950ms vs ~300ms once the socket has carried a
 * POST). Sending one throwaway clip per new socket opens the window ahead of
 * time. Silence is billed at a fraction of a cent, once per (re)connect.
 */
let primerWav: Buffer | null = null;
function getPrimerWav(): Buffer {
  if (primerWav) return primerWav;
  const sampleRate = 16_000;
  const seconds = 4;
  const dataSize = sampleRate * 2 * seconds;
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
  primerWav = wav;
  return wav;
}

/**
 * One keepalive request on the pool. `prime` uploads the silent clip (new
 * socket); otherwise a tiny GET just resets the server's idle timer.
 */
function pingSocket(pool: DeepgramPool, prime: boolean) {
  const key = process.env.DEEPGRAM_API_KEY?.trim().replace(/^["']|["']$/g, "");
  if (!key) return;
  pool.pinging += 1;
  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    pool.pinging = Math.max(0, pool.pinging - 1);
  };
  const body = prime ? getPrimerWav() : undefined;
  const req = https.request(
    {
      host: DEEPGRAM_HOST,
      path: prime ? "/v1/listen?model=nova-3&language=en&mip_opt_out=true" : "/v1/projects",
      method: prime ? "POST" : "GET",
      agent: pool.agent,
      timeout: prime ? 15_000 : 4_000,
      headers: {
        Authorization: `Token ${key}`,
        Connection: "keep-alive",
        ...(body
          ? { "Content-Type": "audio/wav", "Content-Length": String(body.length) }
          : {}),
      },
    },
    (res) => {
      res.resume();
      res.on("close", done);
    },
  );
  req.on("timeout", () => req.destroy());
  req.on("error", done);
  req.on("close", done);
  req.end(body);
}

/**
 * Keep POOL_SIZE sockets warm. With fifo scheduling a single ping lands on the
 * least-recently-used idle socket, so the pool is touched round-robin. When
 * the pool is under-filled (startup, server dropped a socket) fire extra
 * concurrent pings so the agent opens the missing sockets.
 */
function keepPoolWarm(pool: DeepgramPool) {
  const missing = Math.max(0, POOL_SIZE - countSockets(pool.agent));
  // Missing sockets are brand new → prime them, but at most once per
  // PRIME_COOLDOWN_MS so a flaky network cannot turn reconnects into a flood
  // of 128KB uploads. Otherwise one round-robin GET.
  const mayPrime = Date.now() - pool.lastPrimeAt > PRIME_COOLDOWN_MS;
  if (missing > 0 && mayPrime) pool.lastPrimeAt = Date.now();
  const pings = Math.max(1, missing);
  for (let i = 0; i < pings && pool.pinging < POOL_SIZE; i += 1) {
    pingSocket(pool, mayPrime && i < missing);
  }
}

/** Open long-lived Deepgram connections and refresh them before the idle cutoff. */
export function startDeepgramPool() {
  const existing = poolGlobal.__crackDeepgramPool;
  if (existing && existing.version === POOL_VERSION) return;
  if (existing) {
    // Hot reload / upgrade left a pool built by older code — replace it.
    if (existing.timer) clearInterval(existing.timer);
    existing.agent.destroy();
    poolGlobal.__crackDeepgramPool = undefined;
  }
  if (!process.env.DEEPGRAM_API_KEY?.trim()) return;
  const agent = new https.Agent({
    keepAlive: true,
    keepAliveMsecs: 1_000,
    maxSockets: POOL_SIZE,
    maxFreeSockets: POOL_SIZE,
    scheduling: "fifo",
  });
  const pool: DeepgramPool = {
    version: POOL_VERSION,
    agent,
    timer: null,
    pinging: 0,
    lastPrimeAt: 0,
  };
  poolGlobal.__crackDeepgramPool = pool;
  keepPoolWarm(pool);
  const timer = setInterval(() => keepPoolWarm(pool), KEEPALIVE_MS);
  timer.unref?.();
  pool.timer = timer;
}

function getPool() {
  startDeepgramPool();
  const pool = poolGlobal.__crackDeepgramPool;
  if (!pool) {
    throw new TranscribeError("Deepgram API key is not configured on the server", 500);
  }
  return pool;
}

function isSocketDrop(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? String((error as { code?: string }).code) : "";
  const message = error instanceof Error ? error.message : "";
  return (
    code === "ECONNRESET" ||
    code === "EPIPE" ||
    code === "ETIMEDOUT" ||
    /socket hang up/i.test(message)
  );
}

function deepgramRequest(
  method: "GET" | "POST",
  path: string,
  body: Buffer | undefined,
  signal: AbortSignal | undefined,
): Promise<{ status: number; raw: string }> {
  const pool = getPool();
  return new Promise((resolve, reject) => {
    let settled = false;
    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      fn();
    };

    const req = https.request(
      {
        host: DEEPGRAM_HOST,
        path,
        method,
        agent: pool.agent,
        // Not `signal`: abort would destroy the socket, and the next call would
        // pay a ~1.3s TCP+TLS handshake. See onAbort below.
        // Socket inactivity guard so a detached request cannot leak a socket.
        timeout: 30_000,
        headers: {
          Authorization: `Token ${deepgramApiKey()}`,
          Connection: "keep-alive",
          ...(body
            ? {
                "Content-Type": "audio/wav",
                "Content-Length": String(body.length),
              }
            : {}),
        },
      },
      (res) => {
        if (settled) {
          // Detached (client aborted) — drain so the socket returns to the pool.
          res.resume();
          return;
        }
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("error", (err) => settle(() => reject(err)));
        res.on("end", () => {
          settle(() =>
            resolve({
              status: res.statusCode ?? 500,
              raw: Buffer.concat(chunks).toString("utf8"),
            }),
          );
        });
      },
    );

    function onAbort() {
      const reason = signal?.reason;
      const timedOut = reason instanceof Error && reason.name === "TimeoutError";
      // Our own timeout means the connection is stuck — kill it. A client abort
      // (superseded peek) only stops waiting: the request finishes in the
      // background and the socket stays warm for the next call.
      if (timedOut) req.destroy();
      settle(() =>
        reject(
          reason instanceof Error
            ? reason
            : Object.assign(new Error("Aborted"), { name: "AbortError" }),
        ),
      );
    }

    req.on("timeout", () => req.destroy());
    req.on("error", (err) => settle(() => reject(err)));

    if (signal?.aborted) {
      onAbort();
      req.destroy();
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });
    req.end(body);
  });
}

function deepgramModel() {
  const model = process.env.DEEPGRAM_MODEL?.trim();
  return model || DEFAULT_MODEL;
}

function isAbortError(error: unknown) {
  return error instanceof Error && error.name === "AbortError";
}

function durationFromWav(bytes: Buffer, apiDuration?: number) {
  if (typeof apiDuration === "number" && Number.isFinite(apiDuration) && apiDuration >= 0) {
    return apiDuration;
  }
  if (bytes.length < 44) return 0;
  const sampleRate = bytes.readUInt32LE(24) || 16000;
  const channels = bytes.readUInt16LE(22) || 1;
  const bits = bytes.readUInt16LE(34) || 16;
  const bytesPerSec = (sampleRate * channels * bits) / 8;
  if (bytesPerSec <= 0) return 0;
  return Math.max(0, bytes.length - 44) / bytesPerSec;
}

function listenParams(language: string | undefined, keyterms: boolean) {
  const params = new URLSearchParams();
  const model = deepgramModel();
  params.set("model", model);
  params.set("smart_format", "true");
  params.set("punctuate", "true");
  params.set("numerals", "true");
  params.set("mip_opt_out", "true");

  const code = meetingLanguageToWhisperCode(language);
  if (code) params.set("language", code);
  else if (model.startsWith("nova-3")) params.set("language", "multi");
  else params.set("detect_language", "true");

  if (keyterms && (!code || code === "en")) {
    for (const term of INTERVIEW_KEYTERMS) params.append("keyterm", term);
  }
  return params;
}

type DeepgramListenResponse = {
  metadata?: { duration?: number };
  results?: {
    channels?: Array<{
      alternatives?: Array<{ transcript?: string }>;
    }>;
  };
  err_msg?: string;
  error?: string;
  message?: string;
  description?: string;
};

function errorMessageFromBody(raw: string, status: number) {
  try {
    const body = JSON.parse(raw) as DeepgramListenResponse;
    const msg = body.err_msg || body.description || body.message || body.error;
    if (msg) return msg;
  } catch {
    // Deepgram sometimes returns plain text.
  }
  const trimmed = raw.trim().slice(0, 300);
  return trimmed || `Deepgram request failed (${status})`;
}

function clientStatusForUpstream(status: number) {
  if (status === 429) return 429;
  return 502;
}

function bindSignal(parent: AbortSignal | undefined, ms: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(Object.assign(new Error("Transcription timed out"), { name: "TimeoutError" }));
  }, ms);
  const onParent = () => {
    controller.abort(parent?.reason ?? Object.assign(new Error("Aborted"), { name: "AbortError" }));
  };
  if (parent?.aborted) onParent();
  else parent?.addEventListener("abort", onParent, { once: true });
  return {
    signal: controller.signal,
    cleanup() {
      clearTimeout(timer);
      parent?.removeEventListener("abort", onParent);
    },
  };
}

function throwIfAborted(signal: AbortSignal): never {
  const reason = signal.reason;
  if (reason instanceof Error && reason.name === "TimeoutError") {
    throw new TranscribeError("Transcription timed out", 504);
  }
  if (reason instanceof Error && reason.name === "AbortError") throw reason;
  throw new DOMException("Aborted", "AbortError");
}

/**
 * A healthy call is ~300ms–1.5s. A pooled socket that silently went dead
 * (NAT/idle drop) would otherwise sit until the 25s overall timeout, so give
 * each attempt a budget scaled to the upload size, then retry once on a fresh
 * socket.
 */
function attemptBudgetMs(bytes: number) {
  return 5_000 + Math.ceil(bytes / 100_000) * 400;
}

function isAttemptTimeout(error: unknown) {
  return error instanceof Error && error.name === "TimeoutError";
}

async function postListenOnce(path: string, wav: Buffer, signal: AbortSignal) {
  const attempt = bindSignal(signal, attemptBudgetMs(wav.length));
  try {
    return await deepgramRequest("POST", path, wav, attempt.signal);
  } finally {
    attempt.cleanup();
  }
}

async function postListen(
  wav: Buffer,
  language: string | undefined,
  signal: AbortSignal,
  keyterms: boolean,
) {
  const path = `/v1/listen?${listenParams(language, keyterms)}`;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await postListenOnce(path, wav, signal);
    } catch (error) {
      if (signal.aborted) throwIfAborted(signal);
      if (isAbortError(error)) throw error;
      if (!isSocketDrop(error) && !isAttemptTimeout(error)) break;
    }
  }
  throw new TranscribeError("Could not reach the speech-to-text service", 502);
}

async function listenRest(
  wav: Buffer,
  language: string | undefined,
  signal: AbortSignal | undefined,
  keyterms: boolean,
): Promise<{ text: string; durationSec: number }> {
  const bound = bindSignal(signal, 25_000);
  try {
    const res = await postListen(wav, language, bound.signal, keyterms);

    if (res.status < 200 || res.status >= 300) {
      const message = errorMessageFromBody(res.raw, res.status);
      if (keyterms && res.status === 400 && /keyterm|keyword/i.test(message)) {
        return listenRest(wav, language, signal, false);
      }
      const status = clientStatusForUpstream(res.status);
      const publicMessage =
        res.status === 401 || res.status === 403
          ? "Deepgram rejected the API key"
          : message;
      throw new TranscribeError(publicMessage, status);
    }

    const body = JSON.parse(res.raw) as DeepgramListenResponse;
    const text = scrubTranscript(
      body.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? "",
    );
    return { text, durationSec: durationFromWav(wav, body.metadata?.duration) };
  } catch (error) {
    if (error instanceof TranscribeError || isAbortError(error)) throw error;
    if (error instanceof SyntaxError) {
      throw new TranscribeError("Speech-to-text returned an unreadable response", 502);
    }
    throw error;
  } finally {
    bound.cleanup();
  }
}

export async function transcribeWavBuffer(
  bytes: Buffer,
  language?: string,
  options?: TranscribeWavOptions,
): Promise<{ text: string; durationSec: number }> {
  const prepared = prepareWavBytes(bytes, options);
  if (prepared.length < 800) {
    return { text: "", durationSec: 0 };
  }
  return listenRest(prepared, language, options?.signal, true);
}

/**
 * Same Deepgram pre-recorded call. The clip is already complete, so the
 * transcript is delivered in one shot and forwarded as a partial for the
 * existing SSE client.
 */
export async function transcribeWavBufferStreaming(
  bytes: Buffer,
  language: string | undefined,
  onPartial: (text: string) => void,
  options?: TranscribeWavOptions,
): Promise<{ text: string; durationSec: number }> {
  const result = await transcribeWavBuffer(bytes, language, options);
  if (result.text) onPartial(result.text);
  return result;
}


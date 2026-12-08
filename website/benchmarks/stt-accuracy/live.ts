/**
 * Streams a clip to the Deepgram live socket the way the desktop does
 * (16 kHz s16le, one pull every 80 ms, real time) and records every message
 * with its arrival time. The recording can be replayed offline through the
 * app's caption / draft logic without calling Deepgram again.
 */

export type LiveEvent = {
  /** Milliseconds since the first audio sample entered the capture buffer. */
  atMs: number;
  type: string;
  isFinal?: boolean;
  speechFinal?: boolean;
  transcript?: string;
  /** Audio window this result covers, seconds. */
  start?: number;
  duration?: number;
};

export type LiveRecording = {
  events: LiveEvent[];
  /** Socket handshake time. Audio pulled before it opens is queued, as in the app. */
  openMs: number;
  error?: string;
};

const PULL_MS = 80;

/** Interrupt the stream: drop the socket at `dropAtMs`, reconnect after `outageMs`. */
export type LiveInterruption = { dropAtMs: number; outageMs: number };

function connect(url: string, token: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url, ["bearer", token]);
    const timer = setTimeout(() => {
      socket.close();
      reject(new Error("live socket connect timed out"));
    }, 15_000);
    socket.onopen = () => {
      clearTimeout(timer);
      resolve(socket);
    };
    socket.onerror = () => {
      clearTimeout(timer);
      reject(new Error("live socket failed to open"));
    };
  });
}

export async function recordLive(input: {
  url: string;
  token: string;
  /** 16 kHz mono pulls, in order. */
  chunks: Int16Array[];
  interruption?: LiveInterruption;
}): Promise<LiveRecording> {
  const events: LiveEvent[] = [];
  const connectStarted = Date.now();
  let socket: WebSocket;
  try {
    socket = await connect(input.url, input.token);
  } catch (error) {
    return { events, openMs: Date.now() - connectStarted, error: error instanceof Error ? error.message : String(error) };
  }
  const openMs = Date.now() - connectStarted;
  let failure: string | undefined;
  let t0 = 0;
  /** Segment offset: a reconnected socket restarts its own audio clock at 0. */
  const attach = (ws: WebSocket) => {
    ws.onmessage = (message) => {
      if (typeof message.data !== "string") return;
      let body: any;
      try {
        body = JSON.parse(message.data);
      } catch {
        return;
      }
      const atMs = Date.now() - t0;
      if (body.type === "Results") {
        events.push({
          atMs,
          type: "Results",
          isFinal: Boolean(body.is_final),
          speechFinal: Boolean(body.speech_final),
          transcript: String(body.channel?.alternatives?.[0]?.transcript ?? ""),
          start: Number(body.start ?? 0),
          duration: Number(body.duration ?? 0),
        });
      } else if (body.type === "Error" || body.type === "error") {
        failure = String(body.description || body.message || "live error");
      } else if (body.type) {
        events.push({ atMs, type: String(body.type) });
      }
    };
    ws.onerror = () => {
      failure ??= "live socket error";
    };
  };
  attach(socket);

  const sleepUntil = (target: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, target - Date.now())));

  t0 = Date.now();
  let queued: Int16Array[] = [];
  let reconnecting: Promise<void> | null = null;
  let dropped = false;
  for (let i = 0; i < input.chunks.length; i += 1) {
    // Pull i holds audio [i*80, (i+1)*80) ms and exists once that audio has played.
    await sleepUntil(t0 + (i + 1) * PULL_MS);
    const nowMs = (i + 1) * PULL_MS;
    const cut = input.interruption;
    if (cut && !dropped && nowMs >= cut.dropAtMs) {
      dropped = true;
      events.push({ atMs: Date.now() - t0, type: "SocketDropped" });
      socket.onmessage = null;
      socket.close();
      reconnecting = (async () => {
        await sleepUntil(t0 + cut.dropAtMs + cut.outageMs);
        try {
          socket = await connect(input.url, input.token);
          attach(socket);
          events.push({ atMs: Date.now() - t0, type: "SocketReopened" });
        } catch (error) {
          failure = error instanceof Error ? error.message : String(error);
        }
        reconnecting = null;
      })();
    }
    const chunk = input.chunks[i]!;
    if (socket.readyState === WebSocket.OPEN && !reconnecting) {
      for (const held of queued) socket.send(Buffer.from(held.buffer, held.byteOffset, held.byteLength));
      queued = [];
      socket.send(Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength));
    } else {
      // The app keeps at most 2 s of unsent audio while the socket is down.
      queued.push(chunk);
      let bytes = queued.reduce((acc, item) => acc + item.byteLength, 0);
      while (bytes > 64_000 && queued.length > 1) {
        bytes -= queued.shift()!.byteLength;
      }
    }
  }
  if (reconnecting) await reconnecting;

  // Ask for the last words, then wait for the server to close.
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 4_000);
    socket.onclose = () => {
      clearTimeout(timer);
      resolve();
    };
    try {
      // Results after this marker exist only because the benchmark ended the
      // stream; the app's stream never ends, so the replay ignores them.
      events.push({ atMs: Date.now() - t0, type: "CloseSent" });
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "CloseStream" }));
      else resolve();
    } catch {
      resolve();
    }
  });
  try {
    socket.close();
  } catch {
    // already closed
  }
  return { events, openMs, ...(failure ? { error: failure } : {}) };
}

/** Deepgram's own final transcript: every finalised segment, in order, as sent. */
export function liveFinalsText(events: LiveEvent[]): string {
  return events
    .filter((event) => event.type === "Results" && event.isFinal && event.transcript)
    .map((event) => event.transcript!.trim())
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

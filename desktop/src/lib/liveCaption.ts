import { fetchDeepgramGrant } from "./api";
import { createLiveTranscript, type LiveResultMessage } from "./liveTranscript";
import { pullLivePcm } from "./tauri";
import type { Prefs } from "./types";

const PULL_MS = 80;
const MAX_QUEUE_BYTES = 16_000 * 2 * 2;

/** `atob` + `Uint8Array` always use a plain `ArrayBuffer`; narrows for `WebSocket.send`. */
type PcmChunk = Uint8Array<ArrayBuffer>;

function decodePcm(base64: string): PcmChunk {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out as PcmChunk;
}

/**
 * Stream system audio to Deepgram and surface words as they are spoken.
 * Returns a stop function. `onOpen` / `onClose` tell the batch path to stand down.
 */
export function startLiveCaption(options: {
  getPrefs: () => Prefs | null;
  onText: (text: string) => void;
  onHearing: (hearing: boolean) => void;
  onOpen: () => void;
  onClose: () => void;
}): () => void {
  let stopped = false;
  let socket: WebSocket | null = null;
  let socketGen = 0;
  let connecting = false;
  let failures = 0;
  const transcript = createLiveTranscript();
  let hearing = false;
  let silenceTimer: ReturnType<typeof setTimeout> | null = null;
  let refreshTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  const queue: PcmChunk[] = [];
  let queuedBytes = 0;

  const setHearing = (next: boolean) => {
    if (next) {
      if (silenceTimer) {
        clearTimeout(silenceTimer);
        silenceTimer = null;
      }
      if (!hearing) {
        hearing = true;
        options.onHearing(true);
      }
      return;
    }
    if (!hearing || silenceTimer) return;
    silenceTimer = setTimeout(() => {
      silenceTimer = null;
      hearing = false;
      options.onHearing(false);
    }, 140);
  };

  const enqueue = (bytes: PcmChunk) => {
    queue.push(bytes);
    queuedBytes += bytes.byteLength;
    while (queuedBytes > MAX_QUEUE_BYTES && queue.length > 1) {
      const dropped = queue.shift();
      queuedBytes -= dropped?.byteLength ?? 0;
    }
  };

  const flushQueue = (ws: WebSocket) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    while (queue.length > 0) {
      const next = queue.shift();
      if (!next) break;
      queuedBytes -= next.byteLength;
      ws.send(next);
    }
  };

  const clearRefresh = () => {
    if (refreshTimer) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
  };

  async function connect() {
    if (stopped || connecting) return;
    const prefs = options.getPrefs();
    if (!prefs?.token) return;
    connecting = true;
    clearRefresh();
    try {
      const grant = await fetchDeepgramGrant(prefs, prefs.meetingAudioLanguage);
      if (stopped) return;
      const myGen = ++socketGen;
      transcript.reset();
      const previous = socket;
      // Temporary grants are JWTs. Deepgram expects the `bearer` subprotocol
      // for those (`token` is only for a long-lived API key).
      const ws = new WebSocket(grant.url, ["bearer", grant.accessToken]);
      socket = ws;
      previous?.close();

      ws.onopen = () => {
        if (stopped || myGen !== socketGen) {
          ws.close();
          return;
        }
        failures = 0;
        options.onOpen();
        flushQueue(ws);
        const refreshIn = Math.max(20_000, (grant.expiresIn - 45) * 1000);
        refreshTimer = setTimeout(() => {
          if (!stopped && myGen === socketGen) void connect();
        }, refreshIn);
      };

      ws.onmessage = (event) => {
        if (myGen !== socketGen || typeof event.data !== "string") return;
        let msg: LiveResultMessage;
        try {
          msg = JSON.parse(event.data) as LiveResultMessage;
        } catch {
          return;
        }
        for (const text of transcript.apply(msg)) options.onText(text);
      };

      ws.onerror = () => {
        if (myGen === socketGen) ws.close();
      };

      ws.onclose = (event) => {
        if (stopped || myGen !== socketGen) return;
        options.onClose();
        failures += 1;
        if (import.meta.env.DEV) {
          console.warn("[audio] live socket closed", event.code, event.reason || "");
        }
        if (failures > 4) return;
        const delay = Math.min(8_000, 500 * 2 ** Math.min(failures, 4));
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          void connect();
        }, delay);
      };
    } catch (err) {
      if (import.meta.env.DEV) console.warn("[audio] live caption unavailable:", err);
      options.onClose();
      if (!stopped) {
        failures += 1;
        const delay = Math.min(5_000, 800 * 2 ** Math.min(failures, 4));
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          void connect();
        }, delay);
      }
    } finally {
      connecting = false;
    }
  }

  let pulling = false;
  const pull = async () => {
    if (stopped || pulling) return;
    pulling = true;
    try {
      const chunk = await pullLivePcm();
      if (stopped || !chunk?.pcmBase64) return;
      setHearing(chunk.speech);
      const bytes = decodePcm(chunk.pcmBase64);
      const ws = socket;
      if (ws && ws.readyState === WebSocket.OPEN) {
        flushQueue(ws);
        ws.send(bytes);
      } else {
        enqueue(bytes);
      }
    } catch {
      // Capture command missing until the desktop shell rebuilds — batch STT still runs.
    } finally {
      pulling = false;
    }
  };

  void connect();
  void pull();
  const interval = setInterval(() => void pull(), PULL_MS);

  return () => {
    stopped = true;
    socketGen += 1;
    clearInterval(interval);
    clearRefresh();
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (silenceTimer) clearTimeout(silenceTimer);
    const ws = socket;
    socket = null;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ type: "CloseStream" }));
      } catch {
        // already closing
      }
    }
    ws?.close();
    if (hearing) options.onHearing(false);
    options.onClose();
  };
}

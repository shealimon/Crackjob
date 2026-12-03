import { z } from "zod";
import { requireUser } from "@/lib/api-auth";
import { json, optionsCors } from "@/lib/http";
import {
  estimateBase64DecodedBytes,
  MAX_AUDIO_BYTES,
} from "@/lib/request-limits";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import {
  TranscribeError,
  transcribeWavBuffer,
  transcribeWavBufferStreaming,
} from "@/lib/transcribe";

const jsonSchema = z.object({
  audioBase64: z
    .string()
    .min(100)
    .max(18_000_000)
    .refine(
      (value) => estimateBase64DecodedBytes(value) <= MAX_AUDIO_BYTES,
      { message: "Audio is too large" },
    ),
  language: z.string().max(40).optional(),
  stream: z.boolean().optional(),
  /** Mid-speech peek — server trims to the last few seconds before Deepgram. */
  previewTail: z.boolean().optional(),
  /** Diagnostic tag for server logs (peek vs final take). */
  kind: z.enum(["peek", "take"]).optional(),
});

export function OPTIONS() {
  return optionsCors();
}

function sseEncode(obj: unknown) {
  return `data: ${JSON.stringify(obj)}\n\n`;
}

function mapTranscribeError(error: unknown) {
  if (error instanceof TranscribeError) {
    return { message: error.message, status: error.status };
  }
  return {
    message: error instanceof Error ? error.message : "Transcription failed",
    status: 500,
  };
}

function aborted(error: unknown, signal: AbortSignal) {
  return signal.aborted || (error instanceof Error && error.name === "AbortError");
}

export async function POST(request: Request) {
  const tIn = Date.now();
  const authed = await requireUser(request);
  if ("error" in authed) {
    return json({ error: authed.error }, { status: authed.status });
  }
  const authMs = Date.now() - tIn;

  const limited = checkRateLimit(`ai:transcribe:${authed.userId}`, {
    limit: 120,
    windowMs: 60 * 1000,
  });
  if (!limited.ok) {
    return rateLimitResponse(limited.retryAfterSec);
  }

  const t0 = Date.now();
  try {
    const contentType = request.headers.get("content-type") || "";
    let language: string | undefined;
    let wantStream = false;
    let previewTail = false;
    let kind = "take";
    let buffer: Buffer | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("audio");
      language =
        typeof form.get("language") === "string" ? String(form.get("language")) : undefined;
      wantStream =
        String(form.get("stream") || "") === "1" ||
        String(form.get("stream") || "").toLowerCase() === "true";
      if (!(file instanceof Blob) || file.size < 1000) {
        return json({ error: "Send audio file (WAV)" }, { status: 400 });
      }
      if (file.size > MAX_AUDIO_BYTES) {
        return json({ error: "Audio file is too large" }, { status: 413 });
      }
      buffer = Buffer.from(await file.arrayBuffer());
    } else {
      const body = jsonSchema.safeParse(await request.json().catch(() => null));
      if (!body.success) {
        return json({ error: "Send audioBase64 (WAV) or multipart audio" }, { status: 400 });
      }
      language = body.data.language;
      wantStream = Boolean(body.data.stream);
      kind = body.data.kind || (body.data.previewTail ? "peek" : "take");
      // Tail trim is only for a live ending preview. A take is the whole
      // question — trimming it is why long asks were answered from the last line.
      previewTail = Boolean(body.data.previewTail) && kind === "peek";
      buffer = Buffer.from(body.data.audioBase64, "base64");
    }

    if (buffer && buffer.length > MAX_AUDIO_BYTES) {
      return json({ error: "Audio file is too large" }, { status: 413 });
    }

    if (wantStream) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          try {
            const { text, durationSec } = await transcribeWavBufferStreaming(
              buffer!,
              language,
              (partial) => {
                if (request.signal.aborted) return;
                controller.enqueue(encoder.encode(sseEncode({ type: "partial", text: partial })));
              },
              { previewTail, signal: request.signal },
            );
            if (!request.signal.aborted) {
              controller.enqueue(
                encoder.encode(sseEncode({ type: "done", text, durationSec })),
              );
            }
            if (process.env.NODE_ENV === "development" && !request.signal.aborted) {
              const preview = text ? text.slice(0, 80) : "(empty)";
              console.log(
                `[transcribe:stream kind=${kind}] ${Date.now() - t0}ms wall (auth ${authMs}ms), ${durationSec.toFixed(1)}s audio → ${preview}`,
              );
            }
          } catch (error) {
            if (aborted(error, request.signal)) return;
            const { message, status } = mapTranscribeError(error);
            controller.enqueue(
              encoder.encode(sseEncode({ type: "error", error: message, status })),
            );
          } finally {
            controller.close();
          }
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "Access-Control-Allow-Origin": "*",
        },
      });
    }

    // Buffer is already decoded above — do not decode the base64 payload twice.
    const { text, durationSec } = await transcribeWavBuffer(buffer!, language, {
      previewTail,
      signal: request.signal,
    });

    if (process.env.NODE_ENV === "development") {
      const preview = text ? text.slice(0, 80) : "(empty)";
      console.log(`[transcribe kind=${kind}] ${Date.now() - t0}ms wall, ${durationSec.toFixed(1)}s audio → ${preview}`);
    }
    return json({ text, durationSec });
  } catch (error) {
    if (aborted(error, request.signal)) {
      return new Response(null, { status: 499 });
    }
    const { message, status } = mapTranscribeError(error);
    if (process.env.NODE_ENV === "development") {
      console.error(`[transcribe] ${status}: ${message}`);
    }
    return json({ error: message }, { status });
  }
}

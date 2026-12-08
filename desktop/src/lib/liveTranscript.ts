/**
 * Turns Deepgram live `Results` messages into the caption text.
 * Pure (no socket, no timers) so it can be replayed from recorded messages.
 */
import { reconcileSttFragments } from "./interviewSpeech";
import { polishTranscript } from "./sttPolish";

export type LiveResultMessage = {
  type?: string;
  is_final?: boolean;
  speech_final?: boolean;
  channel?: { alternatives?: Array<{ transcript?: string }> };
};

export type LiveTranscript = {
  /** Forget everything (new socket). */
  reset: () => void;
  /** Feed one message. Returns the caption texts to publish, in order. */
  apply: (msg: LiveResultMessage) => string[];
  /** Current caption: finalised words plus the interim guess for the rest. */
  text: () => string;
};

export function createLiveTranscript(): LiveTranscript {
  let committed = "";
  let interim = "";

  const text = () =>
    polishTranscript(
      (interim ? reconcileSttFragments(committed, interim) : committed).replace(/\s+/g, " ").trim(),
    );

  return {
    reset() {
      committed = "";
      interim = "";
    },
    text,
    apply(msg) {
      if (msg.type !== "Results") return [];
      const out: string[] = [];
      const publish = () => {
        const current = text();
        if (current) out.push(current);
      };
      const piece = msg.channel?.alternatives?.[0]?.transcript?.trim() ?? "";
      if (msg.is_final) {
        if (piece) {
          committed = committed ? reconcileSttFragments(committed, piece) : piece;
        }
        interim = "";
      } else if (piece) {
        interim = piece;
      }
      publish();
      if (msg.speech_final) {
        // Flush interim into committed — a breath after "greater than" still belongs
        // to the same ask. Clearing committed here dropped the threshold (50000).
        if (interim) {
          committed = committed ? reconcileSttFragments(committed, interim) : interim;
          interim = "";
          publish();
        } else {
          interim = "";
        }
      }
      return out;
    },
  };
}

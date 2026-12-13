import { useCallback, useEffect, useRef, useState } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import {
  DEMO_USER,
  FREE_LIMIT_UPGRADE_MSG,
  FREE_PARTIAL_UPGRADE_MSG,
  RESUME_TEXT_MAX,
} from "../lib/constants";
import {
  analyzeQuestionStream,
  ApiError,
  ensureDesktopSession,
  fetchResume,
  isAbortError,
  mergeAccessIntoUser,
  syncInterviewDays,
  warmServer,
  withDesktopSessionRetry,
  type StreamAnalyzeEvent,
} from "../lib/api";
import {
  appendInterviewEntry,
  cleanInterviewDayForSync,
  listUnsyncedInterviewEntries,
  loadInterviewDay,
  markInterviewDaySynced,
  newSessionId,
  unsyncedDates,
} from "../lib/interviewHistory";
import {
  buildThreadConversationContext,
  isGenericQuestionLabel,
  shouldAttachConversationContext,
  shouldContinueLastThread,
  isBareInterviewerAck,
  isInterviewerProceedReply,
  isNoiseTranscription,
  isQuestionExtension,
  isSameSpokenQuestion,
  isSplitQuestionTail,
  isSubstantialQuestion,
  isTruncatedQuestion,
  isWhisperHallucination,
  normalizeUtterance,
  pickDisplayQuestion,
  shouldAttachResumeForQuestion,
  refersToOnScreenQuestion,
  stripRepeatedQuestion,
} from "../lib/interviewSpeech";
import {
  acceptInteractiveCapturePayload,
  createInteractiveCapturePolicy,
  decideInteractiveCapture,
  disableInteractiveCapturePolicy,
  enableInteractiveCapturePolicy,
  markInteractiveCaptureAccepted,
  type InteractiveCapturePolicy,
  type InteractiveCaptureReason,
} from "../lib/interactiveCapture";
import {
  abortRustCaptureInFlight,
  beginRustCaptureInFlight,
  completeRustCaptureInFlight,
  flushActiveScreenshotCaptures,
  getActiveScreenshot,
  commitActiveScreenshotExternal,
  invalidateActiveScreenshotSession,
  resolveLatestCommittedScreenshot,
  runActiveScreenshotCapture,
} from "../lib/activeScreenshot";
import { desktopActiveScreenshot } from "../lib/activeScreenshotSession";
import {
  applyInteractiveCapture,
  applyInteractiveSolveSuccess,
  buildInteractiveSolveRequest,
  buildScreenshotOnlySolveRequest,
  disableInteractiveHandsOn,
  enableInteractiveHandsOn,
  interactiveSolveBranch,
  preserveInteractiveOnCaptureFailure,
  shouldFuseVoiceWithScreen,
} from "../lib/interactiveOrchestration";
import {
  MAX_MULTI_SCREENSHOTS,
  appendMultiScreenshot,
  clearMultiScreenshots,
  createMultiScreenshotCollection,
  multiScreenshotImages,
  seedMultiScreenshotFromLatest,
  type MultiScreenshotItem,
} from "../lib/multiScreenshot";
import {
  applyCandidateSubmissionToContext,
  applyInterviewerQuestionToContext,
  appendDocumentNameHint,
  buildFormattedTaskContext,
  initializeInteractiveTaskSession,
} from "../lib/interactiveTaskContext";
import type { TaskSession } from "../lib/taskSession";
import {
  AUTO_ANSWER_TUNING,
  autoAnswerTimeout,
  createAutoAnswerState,
  noteAutoOutcome,
  noteAutoProgress,
  noteVoiceAnswered,
  stepAutoAnswer,
  type AutoAnswerHold,
  type AutoAnswerState,
} from "../lib/autoAnswer";
import { useAudioTranscription } from "./useAudioTranscription";
import {
  captureScreenshot,
  clearStoredCapture,
  discardAudioChunk,
  hideOverlay,
  loadPrefs,
  quitApp,
  readAudioStatus,
  requestSolve,
  savePrefs,
  setInterviewActive,
  showOverlay,
  startSystemAudio,
  stopSystemAudio,
  toggleOverlay as toggleAppVisibility,
} from "../lib/tauri";
import type {
  AudioStatus,
  AnswerEntry,
  OverlayPayload,
  Prefs,
  SolveResult,
  UserProfile,
} from "../lib/types";

/** Which path started a voice answer. Both run the same answer pipeline. */
type VoiceAnswerTrigger = "manual" | "auto";

function emptyResult(): SolveResult {
  return {
    headline: "",
    problemSummary: "",
    approach: [],
    solution: "",
    talkingPoints: [],
    followUps: [],
    pitfalls: [],
  };
}

/** Free explore exhausted — do not call the AI API. */
function isFreeExploreExhausted(user: UserProfile | undefined): boolean {
  if (!user || user.fullAccess) return false;
  const remaining =
    typeof user.exploreRemaining === "number" ? user.exploreRemaining : user.creditBalance;
  return typeof remaining === "number" && remaining <= 0;
}

export function useInterviewSession() {
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [user, setUser] = useState<UserProfile>({ ...DEMO_USER });
  const [needsLogin, setNeedsLogin] = useState(false);
  const [interviewStarting, setInterviewStarting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [overlayOn, setOverlayOn] = useState(false);
  const [interviewOn, setInterviewOn] = useState(false);
  const [lastResult, setLastResult] = useState<SolveResult | null>(null);
  const [audio, setAudio] = useState<AudioStatus | null>(null);
  const [audioHearing, setAudioHearing] = useState(false);
  const [audioTranscribing, setAudioTranscribing] = useState(false);
  const [boot, setBoot] = useState("Loading…");
  const [interactiveHandsOn, setInteractiveHandsOn] = useState(false);

  const prefsRef = useRef(prefs);
  const userRef = useRef(user);
  const lastResultRef = useRef(lastResult);
  const lastCaptureRef = useRef<string | null>(null);
  const activeScreenshotRef = useRef(desktopActiveScreenshot);
  const screenshotPendingRef = useRef(false);
  /** Temporary ordered captures — used only when prefs.multipleScreenshotMode is on. */
  const multiScreenshotsRef = useRef<MultiScreenshotItem[]>(
    createMultiScreenshotCollection(),
  );
  const multiScreenshotErrorRef = useRef<string | null>(null);
  const interactiveHandsOnRef = useRef(false);
  const taskSessionRef = useRef<TaskSession | null>(null);
  const interactiveCapturePolicyRef = useRef<InteractiveCapturePolicy>(
    createInteractiveCapturePolicy(),
  );
  const analyzingRef = useRef(false);
  const answerHistoryRef = useRef<AnswerEntry[]>([]);
  /** Same interview across Start/Stop until logout/quit. */
  const interviewSessionIdRef = useRef<string | null>(null);
  const interviewSessionStartedAtRef = useRef<string | null>(null);
  const analyzeGenerationRef = useRef(0);
  const analyzeAbortRef = useRef<AbortController | null>(null);
  const interviewOnRef = useRef(interviewOn);
  prefsRef.current = prefs;
  userRef.current = user;
  lastResultRef.current = lastResult;
  interviewOnRef.current = interviewOn;
  interactiveHandsOnRef.current = interactiveHandsOn;

  const clearInteractiveState = useCallback(() => {
    const cleared = disableInteractiveHandsOn();
    interactiveHandsOnRef.current = false;
    setInteractiveHandsOn(false);
    taskSessionRef.current = cleared.taskSession;
    invalidateActiveScreenshotSession(activeScreenshotRef.current);
    lastCaptureRef.current = cleared.latestImageBase64;
    screenshotPendingRef.current = cleared.screenshotPending;
    multiScreenshotsRef.current = clearMultiScreenshots();
    multiScreenshotErrorRef.current = null;
    interactiveCapturePolicyRef.current = disableInteractiveCapturePolicy();
    void clearStoredCapture().catch(() => undefined);
  }, []);

  /** Mode flag only — screenshots stay held in memory, never painted in the output UI. */
  const multiOverlayFields = useCallback(() => {
    return {
      multipleScreenshotMode: Boolean(prefsRef.current?.multipleScreenshotMode),
    } as const;
  }, []);

  /**
   * Auto Answer (optional, off by default) — see lib/autoAnswer.ts.
   * Controller state lives in a ref: it changes every tick and must not re-render.
   */
  const autoOverlayFields = useCallback((): Pick<OverlayPayload, "autoAnswer"> => {
    return {
      autoAnswer: Boolean(prefsRef.current?.autoAnswer),
    };
  }, []);

  const audioRef = useRef<AudioStatus | null>(null);
  audioRef.current = audio;

  const audioHearingRef = useRef(false);
  const audioTranscribingRef = useRef(false);
  /** Last time we heard speech / had buffered audio — used for early Ctrl+Enter. */
  const lastAudioActivityAtRef = useRef(0);

  const applyScreenshotContext = useCallback(
    (imageBase64: string, reason: InteractiveCaptureReason = "manual") => {
      const next = applyInteractiveCapture(
        {
          interactiveHandsOn: interactiveHandsOnRef.current,
          taskSession: taskSessionRef.current,
          latestImageBase64: lastCaptureRef.current,
          screenshotPending: screenshotPendingRef.current,
        },
        imageBase64,
        reason,
      );
      lastCaptureRef.current = next.latestImageBase64;
      screenshotPendingRef.current = next.screenshotPending;
      if (next.taskSession) taskSessionRef.current = next.taskSession;
      if (interactiveHandsOnRef.current && next.latestImageBase64 === imageBase64) {
        interactiveCapturePolicyRef.current = markInteractiveCaptureAccepted(
          interactiveCapturePolicyRef.current,
          imageBase64,
        );
      }
    },
    [],
  );

  const holdScreenshot = useCallback(
    (
      imageBase64: string,
      reason: InteractiveCaptureReason = "manual",
      opts?: { skipCommit?: boolean },
    ) => {
      // Multi Screenshot: keep every manual frame even if the single-slot commit rejects it.
      if (reason === "manual" && prefsRef.current?.multipleScreenshotMode) {
        const appended = appendMultiScreenshot(
          multiScreenshotsRef.current,
          imageBase64,
          MAX_MULTI_SCREENSHOTS,
        );
        if (appended.ok) {
          multiScreenshotsRef.current = appended.items;
          multiScreenshotErrorRef.current = null;
        } else if (appended.reason === "limit") {
          multiScreenshotErrorRef.current = `Maximum of ${MAX_MULTI_SCREENSHOTS} screenshots reached. Press Ctrl+Enter for an answer, or Ctrl+G to clear.`;
          setError(multiScreenshotErrorRef.current);
        }
      }

      if (!opts?.skipCommit) {
        const { accepted } = commitActiveScreenshotExternal(
          activeScreenshotRef.current,
          imageBase64,
        );
        if (!accepted) return;
      } else if (getActiveScreenshot(activeScreenshotRef.current) !== imageBase64) {
        // capture-ready was not committed (stale dedupe / invalidated) — do not overwrite slot.
        return;
      }
      lastCaptureRef.current = getActiveScreenshot(activeScreenshotRef.current);
      applyScreenshotContext(imageBase64, reason);

      if (reason === "manual") {
        void emit("screenshot-captured").catch(() => undefined);
      }
    },
    [applyScreenshotContext],
  );

  const overlayMeta = useCallback(
    () =>
      ({
        listening: interviewOnRef.current && !audioPausedRef.current,
        audioHearing: audioHearingRef.current,
        audioTranscribing: audioTranscribingRef.current,
        audioStatus: audioRef.current,
        answerHistory: answerHistoryRef.current,
        screenshotPending: screenshotPendingRef.current,
        interactiveHandsOn: interactiveHandsOnRef.current,
        ...multiOverlayFields(),
        ...autoOverlayFields(),
      }) as const,
    [autoOverlayFields, multiOverlayFields],
  );

  /** Serialize emits; always re-read answer/transcript refs last so stale pushes cannot wipe a live Q. */
  const overlayChainRef = useRef(Promise.resolve());
  const pushOverlay = useCallback((payload: OverlayPayload) => {
    const run = async () => {
      await emit("overlay-update", {
        ...overlayMeta(),
        ...payload,
        answerHistory: answerHistoryRef.current,
        listening: interviewOnRef.current && !audioPausedRef.current,
        audioHearing: audioHearingRef.current,
        audioTranscribing: audioTranscribingRef.current,
        screenshotPending: screenshotPendingRef.current,
        // Authoritative multi-shot state — never let a partial payload revive old thumbs.
        ...multiOverlayFields(),
        // Same for the Auto Answer toggle + status chip.
        ...autoOverlayFields(),
      });
    };
    const next = overlayChainRef.current.then(run, run);
    overlayChainRef.current = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }, [autoOverlayFields, multiOverlayFields, overlayMeta]);

  /**
   * Assisted Interactive refresh — capture only, never solves / never spends credits.
   * Debounced unless force or manual. Failures keep the prior valid screenshot.
   */
  const refreshInteractiveScreen = useCallback(
    async (
      reason: InteractiveCaptureReason,
      opts?: { force?: boolean },
    ): Promise<"captured" | "skipped" | "failed" | "inactive"> => {
      if (!interviewOnRef.current || !interactiveHandsOnRef.current) {
        return "inactive";
      }
      const gate = decideInteractiveCapture(
        interactiveCapturePolicyRef.current,
        reason,
        Date.now(),
        { force: opts?.force },
      );
      if (!gate.allow) return "skipped";

      try {
        const imageBase64 = await runActiveScreenshotCapture(
          activeScreenshotRef.current,
          async () => captureScreenshot(),
        );
        if (!imageBase64) {
          preserveInteractiveOnCaptureFailure({
            interactiveHandsOn: true,
            taskSession: taskSessionRef.current,
            latestImageBase64: lastCaptureRef.current,
            screenshotPending: screenshotPendingRef.current,
          });
          return "failed";
        }
        const accept = acceptInteractiveCapturePayload(
          interactiveCapturePolicyRef.current,
          imageBase64,
          reason,
          { force: opts?.force },
        );
        if (!accept.allow) {
          preserveInteractiveOnCaptureFailure({
            interactiveHandsOn: true,
            taskSession: taskSessionRef.current,
            latestImageBase64: lastCaptureRef.current,
            screenshotPending: screenshotPendingRef.current,
          });
          return "skipped";
        }
        holdScreenshot(imageBase64, reason, { skipCommit: true });
        const current = prefsRef.current;
        if (current) {
          void pushOverlay({
            mode: current.mode,
            hasScreenshot: true,
            creditBalance: userRef.current?.creditBalance,
            ...overlayMeta(),
          });
        }
        return "captured";
      } catch (err) {
        preserveInteractiveOnCaptureFailure({
          interactiveHandsOn: true,
          taskSession: taskSessionRef.current,
          latestImageBase64: lastCaptureRef.current,
          screenshotPending: screenshotPendingRef.current,
        });
        if (reason === "manual" || reason === "activation") {
          setError(err instanceof Error ? err.message : "Screen refresh failed");
        }
        return "failed";
      }
    },
    [holdScreenshot, overlayMeta, pushOverlay],
  );

  const refreshInteractiveScreenRef = useRef(refreshInteractiveScreen);
  refreshInteractiveScreenRef.current = refreshInteractiveScreen;

  /** Unified interview engine: Interactive capability + TaskSession (no separate Live toggle). */
  const enableUnifiedInterviewSession = useCallback(() => {
    if (!interviewOnRef.current) return;
    const next = enableInteractiveHandsOn({
      interactiveHandsOn: false,
      taskSession: null,
      latestImageBase64: lastCaptureRef.current,
      screenshotPending: screenshotPendingRef.current,
    });
    interactiveHandsOnRef.current = true;
    setInteractiveHandsOn(true);
    taskSessionRef.current = next.taskSession;
    interactiveCapturePolicyRef.current = enableInteractiveCapturePolicy(
      interactiveCapturePolicyRef.current,
    );
    if (next.latestImageBase64) {
      lastCaptureRef.current = next.latestImageBase64;
      interactiveCapturePolicyRef.current = markInteractiveCaptureAccepted(
        interactiveCapturePolicyRef.current,
        next.latestImageBase64,
      );
    }
    void refreshInteractiveScreenRef.current("activation", { force: true });
  }, []);

  const syncResumeFromCloud = useCallback(async (current: Prefs) => {
    if (!current.token) return current;
    try {
      const cloud = await fetchResume(current);
      if (!cloud.resumeText) return current;
      // Prefer longer cloud resume when local is empty or clearly shorter (website upload).
      if (
        !current.resumeText.trim() ||
        cloud.resumeText.length > current.resumeText.trim().length + 200
      ) {
        const merged = { ...current, resumeText: cloud.resumeText.slice(0, RESUME_TEXT_MAX) };
        setPrefs(merged);
        prefsRef.current = merged;
        await savePrefs(merged);
        return merged;
      }
    } catch {
      // Keep local resume if cloud sync fails.
    }
    return current;
  }, []);

  const persist = useCallback(async (next: Prefs) => {
    const current = prefsRef.current;
    const prevMulti = Boolean(current?.multipleScreenshotMode);
    const nextMulti = Boolean(next.multipleScreenshotMode);
    const prevAuto = Boolean(current?.autoAnswer);
    const nextAuto = Boolean(next.autoAnswer);
    const merged = {
      ...next,
      multipleScreenshotMode: nextMulti,
      autoAnswer: nextAuto,
      rememberMe: next.rememberMe ?? current?.rememberMe ?? false,
      rememberedEmail:
        next.rememberedEmail ?? current?.rememberedEmail ?? "",
      rememberedPassword:
        next.rememberedPassword ?? current?.rememberedPassword ?? "",
    };
    setPrefs(merged);
    prefsRef.current = merged;
    await savePrefs(merged);

    // Mode switch: restore single-shot experience, or seed multi from the held frame.
    if (prevMulti !== nextMulti) {
      multiScreenshotErrorRef.current = null;
      if (!nextMulti) {
        multiScreenshotsRef.current = clearMultiScreenshots();
      } else if (multiScreenshotsRef.current.length === 0 && lastCaptureRef.current) {
        multiScreenshotsRef.current = seedMultiScreenshotFromLatest(
          lastCaptureRef.current,
        );
        if (multiScreenshotsRef.current.length > 0) {
          screenshotPendingRef.current = true;
        }
      }
      void pushOverlay({
        mode: merged.mode,
        hasScreenshot: Boolean(lastCaptureRef.current),
        creditBalance: userRef.current?.creditBalance,
        ...overlayMeta(),
      }).catch(() => undefined);
      void emit("prefs-updated", {
        overlayOpacity: merged.overlayOpacity,
        multipleScreenshotMode: nextMulti,
      }).catch(() => undefined);
    }

    // Auto Answer toggle: reflect it in the overlay right away. Nothing else
    // changes here — a request that is already running is left alone, and the
    // controller picks the new value up on its next tick.
    if (prevAuto !== nextAuto) {
      void pushOverlay({
        mode: merged.mode,
        hasScreenshot: Boolean(lastCaptureRef.current),
        creditBalance: userRef.current?.creditBalance,
        ...overlayMeta(),
      }).catch(() => undefined);
    }
  }, [overlayMeta, pushOverlay]);

  const requireInterview = useCallback((action: string) => {
    if (interviewOnRef.current) return true;
    setError(`Click Start to begin the interview before ${action}.`);
    return false;
  }, []);

  const lastAudioQuestionRef = useRef<string | null>(null);
  const lastAudioQuestionTextRef = useRef<string | null>(null);
  const lastVoiceAnsweredAtRef = useRef(0);
  const liveDraftIdRef = useRef<string | null>(null);
  const lastScreenshotSolveAtRef = useRef(0);
  /** Last unanswered spoken question — survives Ctrl+H so audio→screenshot combine works. */
  const heldCombineVoiceRef = useRef<{ text: string; at: number } | null>(null);
  /** Last completed/started solve attached a screenshot — follow-ups may fuse that frame. */
  const lastSolveHadScreenRef = useRef(false);
  /** Image currently in-flight for screenshot solve — Ctrl+Enter must not abort/restart it. */
  const analyzingShotRef = useRef<string | null>(null);
  /**
   * Bookkeeping written by runAnalyze and only read by Auto Answer, so it can
   * tell "my request is running / failed" from "the user started something else".
   */
  const autoAnswerStateRef = useRef<AutoAnswerState>(createAutoAnswerState());
  const activeAnalyzeRef = useRef<{ answerId: string; generation: number } | null>(null);
  const lastAnalyzeFailureRef = useRef<{ answerId: string; message: string; at: number } | null>(
    null,
  );
  /** "Already answered" markers as they were before an automatic answer — restored if it fails. */
  const autoAnswerUndoRef = useRef<{ key: string | null; text: string | null; at: number } | null>(
    null,
  );
  /** Answer length last seen for the automatic request (stall detection). */
  const autoAnswerProgressRef = useRef(0);
  /** Unexpected audio-capture stop: bounded restart while Auto Answer is on. */
  const captureWatchRef = useRef({ sawCapturing: false, lostAt: 0, attempts: 0, lastAttemptAt: 0 });
  /** Pasted/typed chat question from overlay composer — preferred by Ctrl+Enter. */
  const chatDraftRef = useRef("");
  /** Attached interviewer document for chat/paste answers. */
  const chatDocumentRef = useRef<{ name: string; text: string } | null>(null);
  /** Guard against global + window Ctrl+Enter both firing for the same paste. */
  const lastChatSolveAtRef = useRef(0);
  const audioPauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [audioPaused, setAudioPaused] = useState(false);
  const audioPausedRef = useRef(audioPaused);
  audioPausedRef.current = audioPaused;
  const [audioResetEpoch, setAudioResetEpoch] = useState(0);
  const [audioInterruptEpoch, setAudioInterruptEpoch] = useState(0);
  const bumpAudioReset = useCallback(() => {
    setAudioResetEpoch((n) => n + 1);
  }, []);
  const interruptAudio = useCallback(() => {
    setAudioInterruptEpoch((n) => n + 1);
  }, []);

  useEffect(() => {
    return () => {
      if (audioPauseTimerRef.current) clearTimeout(audioPauseTimerRef.current);
    };
  }, []);

  // Audio stays on even with a pending screenshot — capture ≠ execute for voice.
  // Ctrl+H stores the image only. Ctrl+Enter runs the screenshot solve.
  // Ctrl+Enter answers voice drafts, or focuses an in-flight screenshot solve.
  const [audioAnsweredEpoch, setAudioAnsweredEpoch] = useState(0);
  const [audioAnsweredText, setAudioAnsweredText] = useState<string | null>(null);
  /** Bump to force-flush buffered speech when Ctrl+Enter arrives before STT text. */
  const [audioFlushEpoch, setAudioFlushEpoch] = useState(0);
  /** Ctrl+Enter armed before question text exists — auto-answer when STT lands. */
  const pendingVoiceSolveRef = useRef<number | null>(null);
  const PENDING_VOICE_SOLVE_MS = 20_000;
  /** In-memory STT text — available before overlay paint. */
  const liveAudioTextRef = useRef("");
  const answerVoiceQuestionRef = useRef<
    (
      question: string,
      existingEntryId?: string,
      force?: boolean,
      trigger?: VoiceAnswerTrigger,
    ) => boolean
  >(() => false);
  const markVoiceAnswered = useCallback((question: string) => {
    const trimmed = question.trim();
    if (!trimmed) return;
    lastAudioQuestionRef.current = normalizeUtterance(trimmed);
    lastAudioQuestionTextRef.current = trimmed;
    lastVoiceAnsweredAtRef.current = Date.now();
    liveAudioTextRef.current = "";
    heldCombineVoiceRef.current = null;
    // Drop leftover PCM from the question we just answered so the next ask
    // (and the next Ctrl+Enter) cannot re-transcribe / re-solve the old one.
    void discardAudioChunk(0).catch(() => undefined);
    setAudioAnsweredText(trimmed);
    setAudioAnsweredEpoch((n) => n + 1);
  }, []);

  const buildConversationContext = useCallback((_newQuestion?: string) => {
    // Same-thread chain (latest + verified continuations, max 3 pairs) — older
    // topics stop the walk, so unrelated threads cannot bleed into a follow-up.
    const entries = answerHistoryRef.current
      .filter(
        (entry) =>
          !entry.streaming &&
          !entry.questionStreaming &&
          entry.result.solution.trim() &&
          !isGenericQuestionLabel(entry.question),
      )
      .map((entry) => ({
        question: entry.question,
        answer: entry.result.solution,
        hadScreen: entry.source === "screenshot",
      }));
    return buildThreadConversationContext(entries);
  }, []);

  const upsertLiveQuestion = useCallback(
    (question: string) => {
      const trimmed = question.trim();
      // Show whatever STT produced in the Q section — answer waits for Ctrl+Enter.
      if (!trimmed || isWhisperHallucination(trimmed)) return;
      const current = prefsRef.current;
      if (!current) return;

      const draftId = liveDraftIdRef.current;
      const existingDraft = draftId
        ? answerHistoryRef.current.find((entry) => entry.id === draftId && entry.questionStreaming)
        : null;

      // Never open a draft from a VAD tail clip alone — wait for the question head.
      if (isSplitQuestionTail(trimmed) && !existingDraft) return;

      // The audio hook publishes the assembled draft, not a delta. Display
      // that same snapshot that Ctrl+Enter receives; don't merge it again.
      const displayText = trimmed;

      heldCombineVoiceRef.current = { text: displayText, at: Date.now() };

      const isStaleAnswered = () => {
        const key = normalizeUtterance(trimmed);
        if (key && key === lastAudioQuestionRef.current) return true;
        if (
          lastAudioQuestionTextRef.current &&
          isSameSpokenQuestion(trimmed, lastAudioQuestionTextRef.current)
        ) {
          return true;
        }
        return answerHistoryRef.current.some(
          (entry) =>
            entry.source !== "screenshot" &&
            normalizeUtterance(entry.question) === key &&
            entry.result.solution.trim().length > 0 &&
            !entry.questionStreaming &&
            !entry.streaming,
        );
      };

      // Only auto-answer when user already pressed Ctrl+Enter (pending), never on STT alone.
      const canAutoAnswerPending = (text: string) => {
        if (isStaleAnswered()) return false;
        const t = text.trim();
        if (!t) return false;
        if (isInterviewerProceedReply(t)) return true;
        if (t.length < 6) return false;
        if (isWhisperHallucination(t) || isNoiseTranscription(t)) return false;
        return true;
      };

      if (existingDraft) {
        if (normalizeUtterance(displayText) === normalizeUtterance(existingDraft.question)) {
          const pendingAt = pendingVoiceSolveRef.current;
          if (
            pendingAt &&
            Date.now() - pendingAt < PENDING_VOICE_SOLVE_MS &&
            canAutoAnswerPending(displayText)
          ) {
            pendingVoiceSolveRef.current = null;
            queueMicrotask(() => {
              answerVoiceQuestionRef.current(displayText, draftId ?? undefined, true);
            });
          }
          return;
        }
        answerHistoryRef.current = answerHistoryRef.current.map((entry) =>
          entry.id === draftId ? { ...entry, question: displayText } : entry,
        );
      } else {
        const id = `draft-${Date.now()}`;
        liveDraftIdRef.current = id;
        answerHistoryRef.current = [
          {
            id,
            question: displayText,
            result: emptyResult(),
            at: Date.now(),
            questionStreaming: true,
            source: "voice" as const,
          },
          ...answerHistoryRef.current.filter((entry) => !entry.questionStreaming),
        ].slice(0, 50);
      }

      void showOverlay().catch(() => undefined);
      setOverlayOn(true);
      setError(null);
      void pushOverlay({
        mode: current.mode,
        focusResponse: true,
        error: null,
        creditBalance: userRef.current?.creditBalance,
        hasScreenshot: Boolean(lastCaptureRef.current),
        ...overlayMeta(),
      });

      const priorAnsweredQ = answerHistoryRef.current.find(
        (entry) =>
          !entry.streaming &&
          !entry.questionStreaming &&
          entry.result.solution.trim() &&
          !isGenericQuestionLabel(entry.question),
      )?.question;
      if (
        isInterviewerProceedReply(displayText) &&
        !isBareInterviewerAck(displayText) &&
        priorAnsweredQ &&
        shouldAttachConversationContext({
          questionText: displayText,
          priorQuestion: priorAnsweredQ,
          lastSolveHadScreen: lastSolveHadScreenRef.current,
        })
      ) {
        queueMicrotask(() => {
          answerVoiceQuestionRef.current(displayText, liveDraftIdRef.current ?? undefined, true);
        });
      }

      // Ctrl+Enter was pressed early — answer once STT text is ready (not before).
      const pendingAt = pendingVoiceSolveRef.current;
      if (
        pendingAt &&
        Date.now() - pendingAt < PENDING_VOICE_SOLVE_MS &&
        canAutoAnswerPending(displayText)
      ) {
        pendingVoiceSolveRef.current = null;
        const id = liveDraftIdRef.current;
        queueMicrotask(() => {
          answerVoiceQuestionRef.current(displayText, id ?? undefined, true);
        });
      }
    },
    [overlayMeta, pushOverlay],
  );

  const onUtteranceReady = useCallback(
    (question: string) => {
      liveAudioTextRef.current = question;
      if (question.trim() && !isWhisperHallucination(question)) {
        heldCombineVoiceRef.current = { text: question.trim(), at: Date.now() };
      }
      // Early Ctrl+Enter: STT may land before overlay canShow gate — still consume pending.
      const pendingAt = pendingVoiceSolveRef.current;
      if (!pendingAt || Date.now() - pendingAt >= PENDING_VOICE_SOLVE_MS) return;
      upsertLiveQuestion(question);
    },
    [upsertLiveQuestion],
  );

  const runAnalyze = useCallback(
    async (input: {
      questionText?: string;
      imageBase64?: string;
      /** Multiple Screenshot Mode — 2+ ordered parts of one question. */
      imageBase64s?: string[];
      existingEntryId?: string;
      source?: AnswerEntry["source"];
      documentContext?: string;
      documentName?: string;
      taskContext?: string;
      interactiveHandsOn?: boolean;
    }) => {
      const current = prefsRef.current;
      if (!current) return;

      const { imageBase64: slotImage } = await resolveLatestCommittedScreenshot(
        activeScreenshotRef.current,
      );
      // Voice stays text-only unless the caller explicitly fused a screenshot
      // (Ctrl+H + spoken ask, or a follow-up on the last on-screen question).
      // Do not auto-hitch leftover slot bytes onto every audio turn.
      const attachScreen =
        input.source !== "voice" &&
        (!input.questionText?.trim() || Boolean(input.interactiveHandsOn));
      const multiImages =
        input.imageBase64s && input.imageBase64s.length > 1
          ? input.imageBase64s
          : undefined;
      const resolvedImageBase64 = attachScreen
        ? multiImages?.[0] ?? slotImage ?? input.imageBase64 ?? undefined
        : input.imageBase64;
      if (resolvedImageBase64) {
        lastCaptureRef.current = resolvedImageBase64;
      }

      const isScreenshot = Boolean(resolvedImageBase64) && !input.questionText?.trim();
      // Debounce rapid Ctrl+Enter / dual hotkey solves (keep short so re-press feels snappy).
      if (isScreenshot && !input.existingEntryId) {
        const now = Date.now();
        if (now - lastScreenshotSolveAtRef.current < 400) return;
        lastScreenshotSolveAtRef.current = now;
      }

      if (!interviewOnRef.current) {
        setError("Click Start to begin the interview first.");
        return;
      }

      if (isFreeExploreExhausted(userRef.current)) {
        const message = FREE_LIMIT_UPGRADE_MSG;
        setError(message);
        void showOverlay().catch(() => undefined);
        setOverlayOn(true);
        void pushOverlay({
          mode: current.mode,
          analyzing: false,
          streaming: false,
          error: message,
          creditBalance: userRef.current?.creditBalance ?? 0,
          result: lastResultRef.current,
          hasScreenshot: Boolean(lastCaptureRef.current),
          upgradeRequired: true,
          upgradePrompt: message,
          partialAnswer: false,
          ...overlayMeta(),
        });
        return;
      }

      const priorSolveHadScreen = lastSolveHadScreenRef.current;
      lastSolveHadScreenRef.current = Boolean(resolvedImageBase64);

      if (isScreenshot) {
        screenshotPendingRef.current = false;
        analyzingShotRef.current = multiImages
          ? `multi:${multiImages.length}:${multiImages[0]?.slice(0, 48) || ""}`
          : resolvedImageBase64 || null;
        liveDraftIdRef.current = null;
        // Leftover STT from before this screenshot-only solve must not answer the next audio Q.
        liveAudioTextRef.current = "";
        pendingVoiceSolveRef.current = null;
        heldCombineVoiceRef.current = null;
        // Drop in-flight STT for this beat only — do not pause the audio loop.
        interruptAudio();
        void discardAudioChunk(0).catch(() => undefined);
      } else {
        analyzingShotRef.current = null;
        // Interactive voice/text+screen fuse: clear pending so next Ctrl+Enter
        // does not fall into screenshot-only, but keep lastCapture for later fuses.
        if (input.interactiveHandsOn && resolvedImageBase64) {
          screenshotPendingRef.current = false;
        }
      }
      // Audio answer must NOT clear a pending screenshot — Ctrl+Enter can still run after.

      const generation = ++analyzeGenerationRef.current;
      analyzeAbortRef.current?.abort();
      const abortController = new AbortController();
      analyzeAbortRef.current = abortController;

      const questionLabel =
        input.questionText?.trim() || (resolvedImageBase64 ? "" : "Question");

      const reusable =
        !isScreenshot && !input.existingEntryId
          ? answerHistoryRef.current.find(
              (entry) =>
                (entry.streaming || entry.questionStreaming) &&
                !entry.result.solution.trim() &&
                !isGenericQuestionLabel(entry.question) &&
                Boolean(input.questionText) &&
                normalizeUtterance(entry.question) === normalizeUtterance(input.questionText || ""),
            )
          : null;

      const answerId = input.existingEntryId ?? reusable?.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      activeAnalyzeRef.current = { answerId, generation };

      answerHistoryRef.current = answerHistoryRef.current.filter((entry) => {
        if (entry.id === answerId) return true;
        if ((entry.streaming || entry.questionStreaming) && !entry.result.solution.trim()) return false;
        if (isGenericQuestionLabel(entry.question) && !entry.result.solution.trim()) return false;
        return true;
      });

      const answerSource: AnswerEntry["source"] =
        input.source ?? (isScreenshot ? "screenshot" : "voice");
      const isInteractiveSolve = Boolean(input.interactiveHandsOn);

      if (input.existingEntryId || reusable) {
        answerHistoryRef.current = answerHistoryRef.current.map((entry) =>
          entry.id === answerId
            ? {
                ...entry,
                question: questionLabel,
                result: emptyResult(),
                questionStreaming: false,
                streaming: true,
                source: entry.source ?? answerSource,
                interactiveHandsOn: isInteractiveSolve || entry.interactiveHandsOn,
              }
            : entry,
        );
        liveDraftIdRef.current = null;
      } else {
        const newEntry: AnswerEntry = {
          id: answerId,
          question: questionLabel,
          result: emptyResult(),
          at: Date.now(),
          streaming: true,
          source: answerSource,
          interactiveHandsOn: isInteractiveSolve || undefined,
        };
        answerHistoryRef.current = [newEntry, ...answerHistoryRef.current].slice(0, 50);
      }

      const priorAnswered = answerHistoryRef.current.find(
        (entry) =>
          entry.id !== answerId &&
          !entry.streaming &&
          !entry.questionStreaming &&
          entry.result.solution.trim() &&
          !isGenericQuestionLabel(entry.question),
      );
      const priorAnsweredQuestion = priorAnswered?.question;
      const audioQuestion = input.questionText?.trim() || "";
      const isVoiceTurn = input.source === "voice" || (Boolean(audioQuestion) && !isScreenshot);
      // Never attach prior screenshot Q&A to a new independent spoken question —
      // that re-solved the old on-screen problem instead of the new audio ask.
      const isFollowUpTurn = shouldAttachConversationContext({
        questionText: audioQuestion,
        priorQuestion: priorAnsweredQuestion,
        lastSolveHadScreen: priorSolveHadScreen,
      });
      const shouldUseConversationContext = isFollowUpTurn;
      const shouldSendTaskContext =
        Boolean(input.taskContext) ||
        (isInteractiveSolve && !isScreenshot && (!isVoiceTurn || isFollowUpTurn));

      analyzingRef.current = true;
      setAnalyzing(true);
      setError(null);
      // Fire overlay UI without blocking the OpenAI request (saves ~50–150ms TTFT).
      void showOverlay().catch(() => undefined);
      setOverlayOn(true);
      // Prepare request body before overlay IPC; fetch starts next (overlay is fire-and-forget).
      const resume = current.resumeText?.trim() || "";
      const questionForResume = audioQuestion || input.questionText?.trim() || "";
      const attachResume =
        Boolean(resume) &&
        !isInteractiveSolve &&
        (isVoiceTurn || (questionForResume && shouldAttachResumeForQuestion(questionForResume)));
      const resumeContext = attachResume
        ? resume.length > RESUME_TEXT_MAX
          ? resume.slice(0, RESUME_TEXT_MAX)
          : resume
        : undefined;
      const analyzeInput = {
        mode: current.mode,
        questionText: input.questionText,
        imageBase64: resolvedImageBase64,
        imageBase64s: multiImages,
        source: input.source,
        extraContext: resumeContext,
        documentContext: input.documentContext,
        documentName: input.documentName,
        taskContext: shouldSendTaskContext
          ? input.taskContext ??
            (isInteractiveSolve ? buildFormattedTaskContext(taskSessionRef.current) : undefined)
          : undefined,
        interactiveHandsOn: isInteractiveSolve || undefined,
        // Screenshot-only: attach the same-thread chain too — the server gives
        // the image priority and pushes no round block without a question, so
        // a new-topic screenshot still wins over this background context.
        conversationContext:
          multiImages
            ? undefined
            : shouldUseConversationContext || isScreenshot
              ? buildConversationContext(audioQuestion)
              : undefined,
      };
      void pushOverlay({
        mode: current.mode,
        analyzing: true,
        streaming: false,
        // Clear sticky previous result so screenshot solves don't flash old Q&A.
        result: null,
        error: null,
        focusResponse: true,
        creditBalance: userRef.current?.creditBalance,
        hasScreenshot: Boolean(resolvedImageBase64 || lastCaptureRef.current),
        partialAnswer: false,
        upgradeRequired: false,
        upgradePrompt: null,
        ...overlayMeta(),
      });
      try {
        let firstDeltaPushed = false;
        let pendingDeltaOverlay: Parameters<typeof pushOverlay>[0] | null = null;
        let deltaFlushTimer: number | null = null;
        const onEvent = (event: StreamAnalyzeEvent) => {
          if (generation !== analyzeGenerationRef.current) return;
          if (event.type === "start") return;

          if (event.type !== "delta" && event.type !== "done") return;

          const question =
            input.questionText?.trim() ||
            (resolvedImageBase64
              ? pickDisplayQuestion(questionLabel, event.result.headline || event.result.problemSummary)
              : questionLabel);
          const partialAnswer = Boolean(event.partialAnswer);
          const upgradePrompt =
            event.upgradePrompt ?? (partialAnswer ? FREE_PARTIAL_UPGRADE_MSG : null);
          const result = {
            ...event.result,
            headline: question,
            solution: stripRepeatedQuestion(event.result.solution, question),
          };
          if (generation !== analyzeGenerationRef.current) return;
          answerHistoryRef.current = answerHistoryRef.current.map((entry) =>
            entry.id === answerId
              ? {
                  ...entry,
                  question,
                  questionStreaming: false,
                  result,
                  streaming: event.type === "delta",
                  partialAnswer,
                  upgradePrompt,
                }
              : entry,
          );
          setLastResult(result);
          lastResultRef.current = result;
          const creditBalance =
            event.type === "done" ? event.creditBalance : userRef.current?.creditBalance;
          // First tokens: push immediately. Later deltas coalesce so IPC can't backlog.
          if (event.type === "delta") {
            pendingDeltaOverlay = {
              mode: current.mode,
              analyzing: false,
              streaming: true,
              result,
              creditBalance,
              hasScreenshot: Boolean(resolvedImageBase64 || lastCaptureRef.current),
              partialAnswer,
              upgradePrompt,
              upgradeRequired: partialAnswer,
              ...overlayMeta(),
            };
            if (!firstDeltaPushed) {
              firstDeltaPushed = true;
              void pushOverlay(pendingDeltaOverlay);
              pendingDeltaOverlay = null;
              return;
            }
            if (deltaFlushTimer == null) {
              deltaFlushTimer = window.setTimeout(() => {
                deltaFlushTimer = null;
                if (!pendingDeltaOverlay || generation !== analyzeGenerationRef.current) return;
                const payload = pendingDeltaOverlay;
                pendingDeltaOverlay = null;
                void pushOverlay(payload);
              }, 32);
            }
            return;
          }
          if (deltaFlushTimer != null) {
            window.clearTimeout(deltaFlushTimer);
            deltaFlushTimer = null;
            pendingDeltaOverlay = null;
          }
          void pushOverlay({
            mode: current.mode,
            analyzing: false,
            streaming: false,
            result,
            creditBalance,
            hasScreenshot: Boolean(resolvedImageBase64 || lastCaptureRef.current),
            creditsUsed: event.creditsUsed,
            creditsLow: event.creditsLow,
            usage: event.usage,
            partialAnswer,
            upgradePrompt,
            upgradeRequired: partialAnswer,
            ...overlayMeta(),
          });
        };

        const { result: response, prefs: authedPrefs, user: refreshedUser } =
          await withDesktopSessionRetry(current, (sessionPrefs) =>
            analyzeQuestionStream(sessionPrefs, analyzeInput, onEvent, abortController.signal),
          );
        if (authedPrefs.token !== current.token) {
          prefsRef.current = authedPrefs;
          setPrefs(authedPrefs);
          void savePrefs(authedPrefs);
        }
        if (refreshedUser) {
          setUser(refreshedUser);
          userRef.current = refreshedUser;
        }
        if (generation !== analyzeGenerationRef.current) {
          answerHistoryRef.current = answerHistoryRef.current.filter(
            (entry) => entry.id !== answerId || entry.result.solution.trim().length > 0,
          );
          return;
        }
        setLastResult(response.result);
        const partialAnswer = Boolean(response.partialAnswer);
        const upgradePrompt =
          response.upgradePrompt ?? (partialAnswer ? FREE_PARTIAL_UPGRADE_MSG : null);
        setUser((profile) => {
          const next = mergeAccessIntoUser(profile, {
            creditBalance: response.creditBalance,
            creditsLow: response.creditsLow,
            exploreRemaining: response.exploreRemaining ?? response.creditBalance,
            solvesToday: response.solvesToday,
            answerTier: response.answerTier,
            fullAccess: response.fullAccess,
            plan: response.plan,
            planStatus: response.planStatus,
            endsAt: response.endsAt,
          });
          userRef.current = next;
          return next;
        });
        const question =
          input.questionText?.trim() ||
          (resolvedImageBase64
            ? pickDisplayQuestion(
                questionLabel,
                response.result.headline || response.result.problemSummary,
              )
            : questionLabel);
        const result = {
          ...response.result,
          headline: question,
          solution: stripRepeatedQuestion(response.result.solution, question),
        };
        answerHistoryRef.current = answerHistoryRef.current.map((entry) =>
          entry.id === answerId
            ? {
                ...entry,
                question,
                questionStreaming: false,
                result,
                streaming: false,
                partialAnswer,
                upgradePrompt,
                interactiveHandsOn: isInteractiveSolve || entry.interactiveHandsOn,
              }
            : entry,
        );

        if (isInteractiveSolve && taskSessionRef.current && result.solution.trim()) {
          taskSessionRef.current = applyInteractiveSolveSuccess(
            taskSessionRef.current,
            question,
            result.solution,
          );
          // Prepare next turn's screen context — never auto-solves.
          void refreshInteractiveScreenRef.current("answer_complete");
        }

        // Persist Q&A to local daily file (never auto-deleted). DB sync on logout/quit only.
        const sessionId = interviewSessionIdRef.current || newSessionId();
        if (!interviewSessionIdRef.current) {
          interviewSessionIdRef.current = sessionId;
          interviewSessionStartedAtRef.current = new Date().toISOString();
        }
        void appendInterviewEntry({
          sessionId,
          startedAt: interviewSessionStartedAtRef.current || new Date().toISOString(),
          mode: current.mode,
          entryId: answerId,
          question,
          answer: result.solution,
        }).catch((err) => {
          console.error("[interview-history] append failed", err);
        });

        // Clear temporary multi-shot collection only after a successful answer.
        if (isScreenshot && multiImages) {
          multiScreenshotsRef.current = clearMultiScreenshots();
          multiScreenshotErrorRef.current = null;
        }

        await pushOverlay({
          mode: current.mode,
          analyzing: false,
          streaming: false,
          result,
          creditsUsed: response.creditsUsed,
          creditBalance: response.creditBalance,
          creditsLow: response.creditsLow,
          usage: response.usage,
          hasScreenshot: Boolean(resolvedImageBase64 || lastCaptureRef.current),
          partialAnswer,
          upgradePrompt,
          upgradeRequired: partialAnswer,
          ...overlayMeta(),
        });
      } catch (err) {
        if (isAbortError(err)) return;
        if (generation !== analyzeGenerationRef.current) {
          answerHistoryRef.current = answerHistoryRef.current.filter(
            (entry) => entry.id !== answerId || entry.result.solution.trim().length > 0,
          );
          return;
        }
        const limitHit = err instanceof ApiError && err.status === 402;
        const message = limitHit
          ? FREE_LIMIT_UPGRADE_MSG
          : err instanceof Error
            ? err.message
            : "Analyze failed";
        lastAnalyzeFailureRef.current = { answerId, message, at: Date.now() };
        setError(message);
        // Keep captured multi-shots on AI/network failure so the user can retry.
        if (isScreenshot) {
          screenshotPendingRef.current = true;
          if (multiImages?.length) {
            multiScreenshotErrorRef.current = message;
          }
        }
        answerHistoryRef.current = answerHistoryRef.current.filter(
          (entry) => entry.id !== answerId || entry.result.solution.trim().length > 0,
        );
        if (err instanceof ApiError && err.status === 401) {
          const cleared = await savePrefs({
            ...current,
            token: null,
            rememberMe: Boolean(current.rememberMe),
            rememberedEmail: current.rememberMe ? current.rememberedEmail || "" : "",
            rememberedPassword: current.rememberMe ? current.rememberedPassword || "" : "",
          });
          prefsRef.current = cleared;
          setPrefs(cleared);
          setUser({ ...DEMO_USER });
          setNeedsLogin(true);
          return;
        }
        if (err instanceof ApiError && (err.status === 402 || typeof err.creditBalance === "number")) {
          setUser((profile) => {
            const next = mergeAccessIntoUser(profile, {
              creditBalance: err.creditBalance ?? 0,
              exploreRemaining:
                err.status === 402 || !profile.fullAccess
                  ? (err.creditBalance ?? 0)
                  : profile.exploreRemaining,
              creditsLow: true,
              answerTier: err.status === 402 ? "blocked" : profile.answerTier,
              fullAccess: err.status === 402 ? false : profile.fullAccess,
            });
            userRef.current = next;
            return next;
          });
        }
        await pushOverlay({
          mode: current.mode,
          analyzing: false,
          streaming: false,
          error: message,
          creditBalance: userRef.current?.creditBalance,
          result: lastResultRef.current,
          hasScreenshot: Boolean(lastCaptureRef.current),
          upgradeRequired: limitHit,
          upgradePrompt: limitHit ? message : null,
          partialAnswer: false,
          ...overlayMeta(),
        });
      } finally {
        if (generation === analyzeGenerationRef.current) {
          analyzingRef.current = false;
          setAnalyzing(false);
          if (analyzingShotRef.current && isScreenshot) {
            analyzingShotRef.current = null;
          }
        }
      }
    },
    [pushOverlay, overlayMeta, buildConversationContext, interruptAudio],
  );

  const handleAudioHearing = useCallback(
    (hearing: boolean) => {
      if (hearing) lastAudioActivityAtRef.current = Date.now();
      if (audioHearingRef.current === hearing) return;
      audioHearingRef.current = hearing;
      setAudioHearing(hearing);
      const current = prefsRef.current;
      if (!current || !interviewOnRef.current) return;
      void pushOverlay({
        mode: current.mode,
        creditBalance: userRef.current?.creditBalance,
        hasScreenshot: Boolean(lastCaptureRef.current),
        ...overlayMeta(),
      });
    },
    [overlayMeta, pushOverlay],
  );

  const handleAudioTranscribing = useCallback(
    (busy: boolean) => {
      if (audioTranscribingRef.current === busy) return;
      audioTranscribingRef.current = busy;
      setAudioTranscribing(busy);
      const current = prefsRef.current;
      if (!current || !interviewOnRef.current) return;
      void pushOverlay({
        mode: current.mode,
        creditBalance: userRef.current?.creditBalance,
        hasScreenshot: Boolean(lastCaptureRef.current),
        ...overlayMeta(),
      });
    },
    [overlayMeta, pushOverlay],
  );

  const answerVoiceQuestion = useCallback(
    (
      question: string,
      existingEntryId?: string,
      force = false,
      // "manual" = Ctrl+Enter and the existing flows. "auto" = Auto Answer.
      // Both run everything below; the only differences are the two guards
      // marked "Auto Answer".
      trigger: VoiceAnswerTrigger = "manual",
    ) => {
      const trimmed = question.trim();
      // Ctrl+Enter = answer whatever audio text has accumulated in the Q section so far.
      if (!trimmed || isWhisperHallucination(trimmed)) return false;
      if (
        trimmed.replace(/\s+/g, " ").trim().length < 4 &&
        !isInterviewerProceedReply(trimmed)
      ) {
        return false;
      }

      // Auto Answer: Ctrl+Enter on a question Auto Answer has just sent must not
      // start a second request for it. Report "handled" and show the overlay.
      const autoInFlight = autoAnswerStateRef.current.inFlight;
      if (
        trigger === "manual" &&
        autoInFlight &&
        (existingEntryId === autoInFlight.draftId ||
          isSameSpokenQuestion(trimmed, autoInFlight.question))
      ) {
        void showOverlay().catch(() => undefined);
        setOverlayOn(true);
        return true;
      }

      const prevText = lastAudioQuestionTextRef.current;
      const key = normalizeUtterance(trimmed);
      const latestAnsweredQuestion = answerHistoryRef.current.find(
        (entry) =>
          !entry.streaming &&
          !entry.questionStreaming &&
          entry.result.solution.trim() &&
          !isGenericQuestionLabel(entry.question),
      )?.question;
      const holdQuestion = latestAnsweredQuestion || prevText;
      const isFollowUp = shouldContinueLastThread({
        newQuestion: trimmed,
        priorQuestion: holdQuestion,
        lastSolveHadScreen: lastSolveHadScreenRef.current,
      });
      const isExtension = isQuestionExtension(prevText || "", trimmed);
      const openVoiceDraft = Boolean(
        existingEntryId &&
        answerHistoryRef.current.some(
          (entry) =>
            entry.id === existingEntryId &&
            entry.questionStreaming &&
            !entry.result.solution.trim(),
        ),
      );
      // Manual Ctrl+Enter may answer the open draft even if it matches the last ask.
      const answeringOpenDraft = Boolean(force && trigger === "manual" && openVoiceDraft);
      // Auto Answer on a new draft the interviewer spoke again — same words included.
      // The detector already ignored leftovers that arrived with no new speech.
      const autoRepeat = Boolean(trigger === "auto" && openVoiceDraft);
      // Screenshot-extracted headlines must not block a new spoken question.
      const alreadyAnswered = answerHistoryRef.current.some(
        (entry) =>
          entry.source !== "screenshot" &&
          normalizeUtterance(entry.question) === key &&
          entry.result.solution.trim().length > 0 &&
          !entry.questionStreaming &&
          !entry.streaming,
      );
      // Never re-solve the exact previous ask — even on Ctrl+Enter.
      // Extensions of the same ask are allowed; distinct follow-ups are allowed.
      if (
        !answeringOpenDraft &&
        !autoRepeat &&
        !isExtension &&
        (alreadyAnswered ||
          key === lastAudioQuestionRef.current ||
          (prevText != null && isSameSpokenQuestion(trimmed, prevText)))
      ) {
        return false;
      }
      // Auto-pending (force from STT land) still needs a complete ask; manual Ctrl+Enter
      // may answer a slightly short draft the user already heard.
      if (!force && (isTruncatedQuestion(trimmed) || !isSubstantialQuestion(trimmed))) {
        return false;
      }

      const draftId =
        existingEntryId ??
        (isFollowUp
          ? undefined
          : isExtension
            ? answerHistoryRef.current.find(
                (entry) =>
                  isQuestionExtension(entry.question, trimmed) ||
                  normalizeUtterance(entry.question) === normalizeUtterance(prevText || ""),
              )?.id ?? liveDraftIdRef.current
            : liveDraftIdRef.current);

      markVoiceAnswered(trimmed);
      // Tell Auto Answer a voice answer started (either trigger) so it drops
      // whatever it was waiting on and never sends this question again.
      autoAnswerStateRef.current = noteVoiceAnswered(autoAnswerStateRef.current, {
        draftId: existingEntryId ?? draftId ?? null,
        question: trimmed,
        now: Date.now(),
      });

      // "what's on this screen?" / "explain the error on this page" — new capture + spoken ask.
      if (refersToOnScreenQuestion(trimmed)) {
        liveDraftIdRef.current = null;
        void (async () => {
          try {
            const imageBase64 = await runActiveScreenshotCapture(
              activeScreenshotRef.current,
              async () => captureScreenshot(),
            );
            if (!imageBase64) throw new Error("Screenshot failed");
            holdScreenshot(imageBase64, "question", { skipCommit: true });
            const interactive = interactiveHandsOnRef.current;
            await runAnalyze(
              interactive
                ? {
                    ...buildInteractiveSolveRequest({
                      questionText: trimmed,
                      attachLatestScreen: true,
                      latestImageBase64: imageBase64,
                      session: taskSessionRef.current,
                      source: "voice",
                    }),
                    interactiveHandsOn: true,
                    existingEntryId: draftId ?? undefined,
                  }
                : { questionText: trimmed, source: "screenshot", imageBase64 },
            );
          } catch (err) {
            setError(err instanceof Error ? err.message : "Screenshot failed");
          }
        })();
        return true;
      }

      const interactive = interactiveHandsOnRef.current;
      if (interactive) {
        void (async () => {
          const { imageBase64: slotShot } = await resolveLatestCommittedScreenshot(
            activeScreenshotRef.current,
          );
          if (slotShot) lastCaptureRef.current = slotShot;
          const latestShot = slotShot ?? lastCaptureRef.current;
          const fuseScreen = shouldFuseVoiceWithScreen({
            hasLatestImage: Boolean(latestShot),
            screenshotPending: screenshotPendingRef.current,
            isFollowUp,
            lastSolveHadScreen: lastSolveHadScreenRef.current,
          });

          if (fuseScreen || isFollowUp) {
            if (taskSessionRef.current) {
              taskSessionRef.current = applyInterviewerQuestionToContext(
                taskSessionRef.current,
                trimmed,
              );
            }
            await runAnalyze({
              ...buildInteractiveSolveRequest({
                questionText: trimmed,
                latestImageBase64: fuseScreen ? latestShot : null,
                attachLatestScreen: fuseScreen,
                session: taskSessionRef.current,
                source: "voice",
              }),
              interactiveHandsOn: true,
              existingEntryId: draftId ?? undefined,
            });
            return;
          }

          // Brand-new spoken question — flush prior task/screenshot thread.
          taskSessionRef.current = initializeInteractiveTaskSession();
          await runAnalyze({
            questionText: trimmed,
            source: "voice",
            existingEntryId: draftId ?? undefined,
          });
        })();
        return true;
      }

      void runAnalyze({
        questionText: trimmed,
        existingEntryId: draftId ?? undefined,
        source: "voice",
      });
      return true;
    },
    [holdScreenshot, markVoiceAnswered, runAnalyze],
  );

  useAudioTranscription({
    enabled: interviewOn,
    paused: audioPaused,
    resetEpoch: audioResetEpoch,
    interruptEpoch: audioInterruptEpoch,
    answeredEpoch: audioAnsweredEpoch,
    answeredText: audioAnsweredText,
    flushEpoch: audioFlushEpoch,
    liveTextRef: liveAudioTextRef,
    prefs,
    onLiveQuestion: upsertLiveQuestion,
    onUtteranceReady,
    onHearing: handleAudioHearing,
    onTranscribing: handleAudioTranscribing,
  });

  useEffect(() => {
    if (!interviewOn) return;
    const timer = setInterval(() => {
      void readAudioStatus()
        .then((status) => {
          const prev = audioRef.current;
          const wasCapturing = prev?.capturing;
          const wasSpeaking = prev?.speaking;
          setAudio(status);
          audioRef.current = status;
          if (status.speaking || (status.bufferedMs ?? 0) > 200) {
            lastAudioActivityAtRef.current = Date.now();
          }
          const current = prefsRef.current;
          if (!current) return;
          if (wasCapturing === status.capturing && wasSpeaking === status.speaking) return;
          void pushOverlay({
            mode: current.mode,
            creditBalance: userRef.current?.creditBalance,
            hasScreenshot: Boolean(lastCaptureRef.current),
            ...overlayMeta(),
            audioStatus: status,
          });
        })
        .catch(() => undefined);
    }, 120);
    return () => clearInterval(timer);
  }, [interviewOn, overlayMeta, pushOverlay]);

  const holdScreenshotRef = useRef(holdScreenshot);
  holdScreenshotRef.current = holdScreenshot;

  answerVoiceQuestionRef.current = answerVoiceQuestion;

  const runAnalyzeRef = useRef(runAnalyze);
  const pushOverlayRef = useRef(pushOverlay);
  const overlayMetaRef = useRef(overlayMeta);
  const persistRef = useRef(persist);
  const clearSessionRef = useRef<() => Promise<void>>(async () => undefined);
  runAnalyzeRef.current = runAnalyze;
  pushOverlayRef.current = pushOverlay;
  overlayMetaRef.current = overlayMeta;
  persistRef.current = persist;

  /* ------------------------------------------------------------------------ */
  /* Auto Answer                                                              */
  /*                                                                          */
  /* Separate trigger, same pipeline: when the controller decides the open    */
  /* draft is a finished interview question it calls answerVoiceQuestion —    */
  /* the function Ctrl+Enter calls — with trigger "auto". It never edits the  */
  /* transcript or the draft, so Ctrl+Enter keeps working on whatever it      */
  /* declines to answer.                                                      */
  /* ------------------------------------------------------------------------ */

  /**
   * The automatic request failed or stalled. No automatic retry: put the
   * question back as an open draft so Ctrl+Enter can answer it.
   */
  const failAutoAnswer = useCallback(
    (
      reason: { kind: "error"; message: string } | { kind: "timeout" },
      opts: { cancel: boolean },
    ) => {
      const state = autoAnswerStateRef.current;
      const inFlight = state.inFlight;
      if (!inFlight) return;
      const now = Date.now();
      const message =
        reason.kind === "timeout"
          ? "Auto Answer timed out. Press Ctrl+Enter to try again."
          : reason.message;

      if (opts.cancel) {
        // Same invalidation Ctrl+G uses — the stalled stream can no longer write into the UI.
        analyzeGenerationRef.current += 1;
        analyzeAbortRef.current?.abort();
        analyzeAbortRef.current = null;
        analyzingRef.current = false;
        setAnalyzing(false);
      }

      const entry = answerHistoryRef.current.find((item) => item.id === inFlight.draftId);
      if (entry?.result.solution.trim()) {
        // Keep what already streamed; just stop showing it as in progress.
        answerHistoryRef.current = answerHistoryRef.current.map((item) =>
          item.id === inFlight.draftId ? { ...item, streaming: false } : item,
        );
      } else {
        answerHistoryRef.current = answerHistoryRef.current.filter(
          (item) => item.id !== inFlight.draftId,
        );
        // A newer spoken question may already be on screen — that one stays the draft.
        const newerDraft = answerHistoryRef.current.some(
          (item) => item.questionStreaming && !item.result.solution.trim(),
        );
        if (!newerDraft) {
          const id = `draft-${now}`;
          liveDraftIdRef.current = id;
          answerHistoryRef.current = [
            {
              id,
              question: inFlight.question,
              result: emptyResult(),
              at: now,
              questionStreaming: true,
              source: "voice" as const,
            },
            ...answerHistoryRef.current,
          ].slice(0, 50);
        }
        // The question was not answered after all — undo the "already answered" markers.
        const undo = autoAnswerUndoRef.current;
        if (undo && lastAudioQuestionTextRef.current === inFlight.question) {
          lastAudioQuestionRef.current = undo.key;
          lastAudioQuestionTextRef.current = undo.text;
          lastVoiceAnsweredAtRef.current = undo.at;
        }
      }
      autoAnswerUndoRef.current = null;
      autoAnswerStateRef.current = noteAutoOutcome(state, reason, now);

      setError(message);
      const current = prefsRef.current;
      if (current) {
        void pushOverlay({
          mode: current.mode,
          analyzing: false,
          streaming: false,
          error: message,
          creditBalance: userRef.current?.creditBalance,
          result: lastResultRef.current,
          hasScreenshot: Boolean(lastCaptureRef.current),
          ...overlayMeta(),
        });
      }
    },
    [overlayMeta, pushOverlay],
  );

  const runAutoAnswerTick = useCallback(() => {
    const now = Date.now();
    const current = prefsRef.current;
    const toggleOn = Boolean(current?.autoAnswer);
    const interviewActive = interviewOnRef.current;

    // 1. Outcome of the automatic request that is in flight (also after the
    //    toggle was switched off — the request itself is never interrupted).
    const inFlight = autoAnswerStateRef.current.inFlight;
    if (inFlight) {
      const entry = answerHistoryRef.current.find((item) => item.id === inFlight.draftId);
      const active = activeAnalyzeRef.current;
      const running =
        active?.answerId === inFlight.draftId &&
        active?.generation === analyzeGenerationRef.current &&
        analyzingRef.current;
      const failure = lastAnalyzeFailureRef.current;
      if (failure && failure.answerId === inFlight.draftId && failure.at >= inFlight.startedAt) {
        failAutoAnswer({ kind: "error", message: failure.message }, { cancel: false });
      } else if (
        entry &&
        !entry.streaming &&
        !entry.questionStreaming &&
        entry.result.solution.trim()
      ) {
        autoAnswerUndoRef.current = null;
        autoAnswerStateRef.current = noteAutoOutcome(
          autoAnswerStateRef.current,
          { kind: "success" },
          now,
        );
      } else if (running) {
        const length = entry?.result.solution.length ?? 0;
        if (length !== autoAnswerProgressRef.current) {
          autoAnswerProgressRef.current = length;
          autoAnswerStateRef.current = noteAutoProgress(autoAnswerStateRef.current, now);
        }
        if (autoAnswerTimeout(autoAnswerStateRef.current, now, true)) {
          failAutoAnswer({ kind: "timeout" }, { cancel: true });
        }
      } else if (!entry || !entry.questionStreaming) {
        // It started and is no longer ours: the user cleared the session, stopped
        // the interview, or started another answer. Nothing to report.
        autoAnswerUndoRef.current = null;
        autoAnswerStateRef.current = noteAutoOutcome(
          autoAnswerStateRef.current,
          { kind: "superseded" },
          now,
        );
      } else if (autoAnswerTimeout(autoAnswerStateRef.current, now, false)) {
        // Still an open draft: the pipeline never started the request.
        failAutoAnswer(
          { kind: "error", message: "Auto Answer could not start. Press Ctrl+Enter to answer." },
          { cancel: false },
        );
      }
    }

    const status = audioRef.current;
    const enabled = toggleOn && interviewActive && !audioPausedRef.current;

    // 2. Audio capture stopped on its own: restart it, at most twice.
    const watch = captureWatchRef.current;
    if (enabled && status) {
      if (status.capturing) {
        watch.sawCapturing = true;
        watch.lostAt = 0;
        if (watch.attempts && now - watch.lastAttemptAt > 60_000) watch.attempts = 0;
      } else if (watch.sawCapturing) {
        if (!watch.lostAt) watch.lostAt = now;
        if (now - watch.lostAt >= 2000 && watch.attempts < 2 && now - watch.lastAttemptAt >= 5000) {
          watch.attempts += 1;
          watch.lastAttemptAt = now;
          void startSystemAudio()
            .then((next) => {
              if (!interviewOnRef.current || audioPausedRef.current) return;
              setAudio(next);
              audioRef.current = next;
            })
            .catch(() => undefined);
        }
      }
    }

    // 3. Look at the draft Ctrl+Enter would answer and decide.
    const draft = answerHistoryRef.current.find(
      (entry) =>
        entry.questionStreaming && entry.question.trim() && !entry.result.solution.trim(),
    );
    const priorQuestion =
      answerHistoryRef.current.find(
        (entry) =>
          !entry.streaming &&
          !entry.questionStreaming &&
          entry.result.solution.trim() &&
          !isGenericQuestionLabel(entry.question),
      )?.question ?? lastAudioQuestionTextRef.current;
    // Another workflow owns the next answer: a held screenshot (Ctrl+H), a
    // typed/pasted question, or an exhausted free quota.
    const hold: AutoAnswerHold | null = screenshotPendingRef.current
      ? "screenshot"
      : chatDraftRef.current.trim() || chatDocumentRef.current
        ? "typing"
        : isFreeExploreExhausted(userRef.current)
          ? "limit"
          : null;

    const result = stepAutoAnswer(autoAnswerStateRef.current, {
      now,
      enabled,
      draftId: draft?.id ?? null,
      draftText: draft?.question ?? "",
      // Hearing counts as still talking, same as the VAD. A breath must not send
      // a half-written question into the manual answer prompt.
      speaking: Boolean(status?.speaking) || audioHearingRef.current,
      transcribing: audioTranscribingRef.current,
      analyzing: analyzingRef.current,
      hold,
      priorQuestion: priorQuestion ?? null,
    });
    autoAnswerStateRef.current = result.state;

    if (result.fire) {
      autoAnswerUndoRef.current = {
        key: lastAudioQuestionRef.current,
        text: lastAudioQuestionTextRef.current,
        at: lastVoiceAnsweredAtRef.current,
      };
      autoAnswerProgressRef.current = 0;
      // The same call Ctrl+Enter makes for this draft.
      const accepted = answerVoiceQuestionRef.current(
        result.fire.question,
        result.fire.draftId,
        true,
        "auto",
      );
      if (accepted) {
        // Same glow as Ctrl+Enter (overlay listens for solve-requested).
        void emit("solve-requested").catch(() => undefined);
      } else {
        // The pipeline says this was already answered — not an error, never retried.
        autoAnswerUndoRef.current = null;
        autoAnswerStateRef.current = noteAutoOutcome(
          autoAnswerStateRef.current,
          { kind: "rejected" },
          now,
        );
      }
    }
  }, [failAutoAnswer]);

  const runAutoAnswerTickRef = useRef(runAutoAnswerTick);
  runAutoAnswerTickRef.current = runAutoAnswerTick;

  const autoAnswerOn = Boolean(prefs?.autoAnswer);
  useEffect(() => {
    if (!interviewOn) {
      autoAnswerStateRef.current = createAutoAnswerState();
      captureWatchRef.current = { sawCapturing: false, lostAt: 0, attempts: 0, lastAttemptAt: 0 };
      return;
    }
    // Off = no timer at all. The one exception: a request Auto Answer already
    // started is followed to its end so a failure can still hand the question
    // back to Ctrl+Enter.
    runAutoAnswerTickRef.current();
    if (!autoAnswerOn && !autoAnswerStateRef.current.inFlight) return;
    const timer = setInterval(() => {
      runAutoAnswerTickRef.current();
      if (!prefsRef.current?.autoAnswer && !autoAnswerStateRef.current.inFlight) {
        clearInterval(timer);
      }
    }, AUTO_ANSWER_TUNING.tickMs);
    return () => clearInterval(timer);
  }, [interviewOn, autoAnswerOn]);

  const clearChatDraft = useCallback(() => {
    chatDraftRef.current = "";
    chatDocumentRef.current = null;
    void emit("chat-question-cleared").catch(() => undefined);
  }, []);

  const answerChatQuestion = useCallback(
    (question: string, document?: { name: string; text: string } | null) => {
      const trimmed = question.trim();
      const doc = document ?? chatDocumentRef.current;
      const docText = doc?.text?.trim() || "";
      if ((!trimmed || trimmed.length < 2) && !docText) return false;
      if (!interviewOnRef.current) {
        setError("Click Start to begin the interview first.");
        return false;
      }
      const now = Date.now();
      if (now - lastChatSolveAtRef.current < 500) return true;
      lastChatSolveAtRef.current = now;

      const questionText =
        trimmed ||
        `Based on the attached document${doc?.name ? ` "${doc.name}"` : ""}, give the candidate what they should say or write.`;

      clearChatDraft();
      pendingVoiceSolveRef.current = null;
      const interactive = interactiveHandsOnRef.current;
      if (interactive) {
        void (async () => {
          if (!screenshotPendingRef.current) {
            await refreshInteractiveScreenRef.current("candidate_input");
          }
          const { imageBase64: activeShot } = await resolveLatestCommittedScreenshot(
            activeScreenshotRef.current,
          );
          if (activeShot) lastCaptureRef.current = activeShot;
          if (taskSessionRef.current) {
            let next = applyInterviewerQuestionToContext(
              taskSessionRef.current,
              trimmed || questionText,
            );
            if (trimmed) {
              next = applyCandidateSubmissionToContext(next, trimmed, "text");
            }
            next = appendDocumentNameHint(next, doc?.name);
            taskSessionRef.current = next;
          }
          await runAnalyze({
            questionText,
            interactiveHandsOn: true,
            documentContext: docText || undefined,
            documentName: doc?.name || undefined,
            source: "text",
          });
        })();
        return true;
      }
      void runAnalyze({
        questionText,
        source: "text",
        documentContext: docText || undefined,
        documentName: doc?.name || undefined,
      });
      return true;
    },
    [clearChatDraft, runAnalyze],
  );

  const answerChatQuestionRef = useRef(answerChatQuestion);
  answerChatQuestionRef.current = answerChatQuestion;

  const solveFromHotkey = useCallback(async () => {
    const { imageBase64: activeShot } = await resolveLatestCommittedScreenshot(
      activeScreenshotRef.current,
    );
    if (activeShot) lastCaptureRef.current = activeShot;

    const current = prefsRef.current;
    if (!interviewOnRef.current) {
      const message = "Click Start to begin the interview first.";
      setError(message);
      if (current) {
        void pushOverlayRef.current({
          mode: current.mode,
          error: message,
          creditBalance: userRef.current?.creditBalance,
          ...overlayMetaRef.current(),
        });
      }
      return;
    }

    // Pasted / typed chat question (or attached doc) wins over screenshot + voice.
    const chatDraft = chatDraftRef.current.trim();
    const chatDoc = chatDocumentRef.current;
    if (chatDraft || chatDoc?.text?.trim()) {
      if (answerChatQuestionRef.current(chatDraft, chatDoc)) return;
    }
    // Second Ctrl+Enter from the paired global/window hotkey — do not fall through
    // to voice flush / screenshot after we just consumed a chat paste.
    if (Date.now() - lastChatSolveAtRef.current < 500) return;

    const isStaleVoiceQuestion = (text: string, heardAt?: number) => {
      const trimmed = text.trim();
      if (!trimmed) return true;
      // Anything transcribed before the last voice answer is the previous question.
      if (
        typeof heardAt === "number" &&
        heardAt > 0 &&
        lastVoiceAnsweredAtRef.current > 0 &&
        heardAt <= lastVoiceAnsweredAtRef.current
      ) {
        return true;
      }
      // Speech captured before the last screenshot-only solve is leftover.
      // Skip this when a new Ctrl+H is pending — that's audio→screenshot combine.
      if (
        !screenshotPendingRef.current &&
        typeof heardAt === "number" &&
        heardAt > 0 &&
        lastScreenshotSolveAtRef.current > 0 &&
        heardAt <= lastScreenshotSolveAtRef.current
      ) {
        return true;
      }
      const key = normalizeUtterance(trimmed);
      if (key && key === lastAudioQuestionRef.current) return true;
      if (
        lastAudioQuestionTextRef.current &&
        isSameSpokenQuestion(trimmed, lastAudioQuestionTextRef.current)
      ) {
        return true;
      }
      return answerHistoryRef.current.some(
        (entry) =>
          entry.source !== "screenshot" &&
          normalizeUtterance(entry.question) === key &&
          entry.result.solution.trim().length > 0 &&
          !entry.questionStreaming &&
          !entry.streaming,
      );
    };

    const draft = answerHistoryRef.current.find(
      (entry) =>
        entry.questionStreaming &&
        entry.question.trim() &&
        !entry.result.solution.trim(),
    );
    const draftText = draft?.question.trim() || "";
    const liveText = liveAudioTextRef.current.trim();

    const heldCombine = heldCombineVoiceRef.current;
    const heldText = heldCombine?.text.trim() || "";
    let questionText = "";
    let questionDraftId: string | undefined;
    // The line still waiting in the question box is what Ctrl+Enter must answer.
    // Timestamp / "same as last ask" checks were dropping that press once STT had
    // already finished and there was nothing left to flush.
    if (draftText) {
      questionText = draftText;
      questionDraftId = draft?.id;
    } else if (liveText && !isStaleVoiceQuestion(liveText)) {
      questionText = liveText;
      questionDraftId = draft?.id ?? liveDraftIdRef.current ?? undefined;
    } else if (heldText && !isStaleVoiceQuestion(heldText, heldCombine?.at)) {
      // Canonical combine: audio was heard first, then Ctrl+H — keep that spoken ask.
      questionText = heldText;
      questionDraftId = draft?.id ?? liveDraftIdRef.current ?? undefined;
    }

    const voiceFresh =
      Boolean(questionText) &&
      !isStaleVoiceQuestion(questionText, draft?.at ?? heldCombine?.at);
    const pendingManualScreen =
      screenshotPendingRef.current && Boolean(activeShot);

    // Speech heard but not in the question box yet — early Ctrl+Enter still flushes STT.
    // Idle mic (no voice, no screenshot, no typed text) must not start an answer.
    const EARLY_SPEECH_MS = 8_000;
    const hasUntranscribedSpeech = () => {
      if (audioHearingRef.current || audioTranscribingRef.current) return true;
      const status = audioRef.current;
      if (status?.speaking || (status?.bufferedMs ?? 0) > 200) return true;
      const heardAt = lastAudioActivityAtRef.current;
      return heardAt > 0 && Date.now() - heardAt < EARLY_SPEECH_MS;
    };
    const releaseEmptySolve = () => {
      pendingVoiceSolveRef.current = null;
      void emit("solve-idle").catch(() => undefined);
    };

    // Multi Screenshot: always send the full held collection, never the last frame alone,
    // and never the Interactive / DSA single-image path.
    if (
      !voiceFresh &&
      prefsRef.current?.multipleScreenshotMode &&
      screenshotPendingRef.current
    ) {
      const multiImages = multiScreenshotImages(multiScreenshotsRef.current);
      if (multiImages.length > 1) {
        const analyzingKey = `multi:${multiImages.length}:${multiImages[0]?.slice(0, 48) || ""}`;
        if (analyzingRef.current && analyzingShotRef.current === analyzingKey) {
          pendingVoiceSolveRef.current = null;
          void showOverlay().catch(() => undefined);
          setOverlayOn(true);
          return;
        }
        pendingVoiceSolveRef.current = null;
        multiScreenshotErrorRef.current = null;
        void runAnalyzeRef.current(
          buildScreenshotOnlySolveRequest(multiImages[0], multiImages),
        );
        return;
      }
    }

    // Combine: spoken question first, screenshot second (either capture order).
    // Screenshot-only only when there is no unanswered audio.
    if (interactiveHandsOnRef.current) {
      if (pendingManualScreen && !voiceFresh && activeShot) {
        pendingVoiceSolveRef.current = null;
        void runAnalyzeRef.current(buildScreenshotOnlySolveRequest(activeShot));
        return;
      }

      const branch = interactiveSolveBranch({
        hasChatDraft: false,
        hasVoiceOrTextQuestion: voiceFresh,
        hasPendingScreenshot: screenshotPendingRef.current,
        hasLatestImage: Boolean(activeShot),
      });
      if (branch === "question" && questionText && voiceFresh) {
        pendingVoiceSolveRef.current = null;
        if (answerVoiceQuestionRef.current(questionText, questionDraftId, true)) return;
      }
      if (branch === "screenshot" && activeShot) {
        const shot = activeShot;
        if (analyzingRef.current && analyzingShotRef.current === shot) {
          pendingVoiceSolveRef.current = null;
          void showOverlay().catch(() => undefined);
          setOverlayOn(true);
          return;
        }
        pendingVoiceSolveRef.current = null;
        void runAnalyzeRef.current(buildScreenshotOnlySolveRequest(shot));
        return;
      }
      if (analyzingRef.current && !analyzingShotRef.current && !questionText) {
        pendingVoiceSolveRef.current = null;
        void showOverlay().catch(() => undefined);
        setOverlayOn(true);
        return;
      }
      if (!hasUntranscribedSpeech()) {
        releaseEmptySolve();
        return;
      }
      pendingVoiceSolveRef.current = Date.now();
      setAudioFlushEpoch((n) => n + 1);
      setError(null);
      if (current) {
        void showOverlay().catch(() => undefined);
        setOverlayOn(true);
        void pushOverlayRef.current({
          mode: current.mode,
          error: null,
          creditBalance: userRef.current?.creditBalance,
          hasScreenshot: Boolean(lastCaptureRef.current),
          ...overlayMetaRef.current(),
        });
      }
      return;
    }

    // Screenshot path ONLY when Ctrl+H left a pending capture.
    // Never fall back to an old screenshot during audio Ctrl+Enter — that re-shows
    // the previous answer when the new spoken question was not heard yet.
    // Screenshot path ONLY when Ctrl+H left a pending capture AND there is no
    // fresh spoken question. A new audio ask must win leftover screen bytes.
    if (activeShot && screenshotPendingRef.current && !voiceFresh) {
      const multiMode = Boolean(prefsRef.current?.multipleScreenshotMode);
      const multiImages = multiMode
        ? multiScreenshotImages(multiScreenshotsRef.current)
        : [];

      if (multiMode) {
        if (multiImages.length === 0) {
          pendingVoiceSolveRef.current = null;
          multiScreenshotErrorRef.current = "Capture at least one screenshot first.";
          setError(multiScreenshotErrorRef.current);
          const currentPrefs = prefsRef.current;
          if (currentPrefs) {
            void showOverlay().catch(() => undefined);
            setOverlayOn(true);
            void pushOverlayRef.current({
              mode: currentPrefs.mode,
              error: multiScreenshotErrorRef.current,
              creditBalance: userRef.current?.creditBalance,
              ...overlayMetaRef.current(),
            });
          }
          return;
        }
        const analyzingKey = `multi:${multiImages.length}:${multiImages[0]?.slice(0, 48) || ""}`;
        if (analyzingRef.current && analyzingShotRef.current === analyzingKey) {
          pendingVoiceSolveRef.current = null;
          void showOverlay().catch(() => undefined);
          setOverlayOn(true);
          return;
        }
        pendingVoiceSolveRef.current = null;
        multiScreenshotErrorRef.current = null;
        void runAnalyzeRef.current(
          buildScreenshotOnlySolveRequest(multiImages[0], multiImages),
        );
        return;
      }

      const shot = activeShot;
      if (analyzingRef.current && analyzingShotRef.current === shot) {
        pendingVoiceSolveRef.current = null;
        void showOverlay().catch(() => undefined);
        setOverlayOn(true);
        return;
      }
      pendingVoiceSolveRef.current = null;
      void runAnalyzeRef.current(buildScreenshotOnlySolveRequest(shot));
      return;
    }
    if (
      activeShot &&
      analyzingRef.current &&
      analyzingShotRef.current === activeShot
    ) {
      pendingVoiceSolveRef.current = null;
      void showOverlay().catch(() => undefined);
      setOverlayOn(true);
      return;
    }

    // Prefer live draft / in-memory STT only — never fall back to an old transcript
    // (that re-answered Q1 when Ctrl+Enter arrived before Q2 text painted).
    // (questionText already resolved above for Interactive + normal paths.)

    // Voice answer already streaming (user already Ctrl+Enter'd) and no newer ask → focus only.
    if (analyzingRef.current && !analyzingShotRef.current && !questionText) {
      pendingVoiceSolveRef.current = null;
      void showOverlay().catch(() => undefined);
      setOverlayOn(true);
      return;
    }

    // Fresh question text already available (even if overlay hasn't painted) → answer now.
    if (questionText) {
      pendingVoiceSolveRef.current = null;
      if (answerVoiceQuestionRef.current(questionText, questionDraftId, true)) return;
      // Text looked fresh but answer was rejected (exact previous ask) — fall through to flush.
    }

    // No voice, screenshot, or typed text — do not start an answer.
    // Early Ctrl+Enter still flushes only when speech is buffered but not transcribed yet.
    if (!hasUntranscribedSpeech()) {
      releaseEmptySolve();
      return;
    }

    // Speech is in the buffer — arm auto-answer + force-flush STT for the NEW ask.
    // Keep listening; do NOT show status/warning text in the output window.
    pendingVoiceSolveRef.current = Date.now();
    setAudioFlushEpoch((n) => n + 1);
    setError(null);
    if (current) {
      void showOverlay().catch(() => undefined);
      setOverlayOn(true);
      void pushOverlayRef.current({
        mode: current.mode,
        error: null,
        creditBalance: userRef.current?.creditBalance,
        hasScreenshot: Boolean(lastCaptureRef.current),
        ...overlayMetaRef.current(),
      });
    }
  }, []);

  useEffect(() => {
    let active = true;
    const unlisteners: Array<() => void> = [];

    void (async () => {
      const attach = async (register: () => Promise<() => void>) => {
        const unlisten = await register();
        if (!active) {
          unlisten();
          return;
        }
        unlisteners.push(unlisten);
      };

      await attach(() => listen("capture-started", () => {
        beginRustCaptureInFlight(activeScreenshotRef.current);
      }));

      await attach(() =>
        listen<{ imageBase64: string }>("capture-ready", (event) => {
          completeRustCaptureInFlight(
            activeScreenshotRef.current,
            event.payload.imageBase64,
          );
          if (!interviewOnRef.current) return;
          // Ctrl+H = capture only. Answer starts on Ctrl+Enter (solve-requested).
          holdScreenshotRef.current(event.payload.imageBase64, "manual", {
            skipCommit: true,
          });
          const current = prefsRef.current;
          if (!current) return;
          void showOverlay().catch(() => undefined);
          setOverlayOn(true);
          void pushOverlayRef.current({
            mode: current.mode,
            hasScreenshot: true,
            focusResponse: true,
            error: multiScreenshotErrorRef.current,
            creditBalance: userRef.current?.creditBalance,
            ...overlayMetaRef.current(),
          });
        }),
      );

      await attach(() =>
        listen("solve-requested", () => {
          void (async () => {
            await flushActiveScreenshotCaptures(activeScreenshotRef.current);
            await solveFromHotkey();
          })();
        }),
      );

      await attach(() =>
        listen<{ enabled?: boolean }>("set-multiple-screenshot-mode", (event) => {
          const current = prefsRef.current;
          if (!current) return;
          const enabled = Boolean(event.payload?.enabled);
          if (Boolean(current.multipleScreenshotMode) === enabled) return;
          void persistRef.current({
            ...current,
            multipleScreenshotMode: enabled,
          });
        }),
      );

      await attach(() =>
        listen<{ enabled?: boolean }>("set-auto-answer", (event) => {
          const current = prefsRef.current;
          if (!current) return;
          const enabled = Boolean(event.payload?.enabled);
          if (Boolean(current.autoAnswer) === enabled) return;
          void persistRef.current({ ...current, autoAnswer: enabled });
        }),
      );

      await attach(() =>
        listen<{ error: string }>("capture-error", (event) => {
          abortRustCaptureInFlight(activeScreenshotRef.current);
          setError(event.payload.error);
        }),
      );

      await attach(() =>
        listen<{ error: string }>("interview-required", (event) => {
          setError(event.payload.error);
        }),
      );

      await attach(() =>
        listen("start-over", () => {
          void clearSessionRef.current();
        }),
      );

      await attach(() =>
        listen<{
          text?: string;
          document?: { name?: string; text?: string } | null;
        }>("chat-question-draft", (event) => {
          chatDraftRef.current = (event.payload.text ?? "").toString();
          const doc = event.payload.document;
          const name = doc?.name?.trim() || "";
          const text = doc?.text?.trim() || "";
          chatDocumentRef.current = name && text ? { name, text } : null;
        }),
      );

      await attach(() =>
        listen<{
          text?: string;
          document?: { name?: string; text?: string } | null;
        }>("chat-question-submit", (event) => {
          const text = (event.payload.text ?? chatDraftRef.current).toString();
          const docPayload = event.payload.document;
          const document =
            docPayload?.name?.trim() && docPayload?.text?.trim()
              ? { name: docPayload.name.trim(), text: docPayload.text.trim() }
              : chatDocumentRef.current;
          answerChatQuestionRef.current(text, document);
        }),
      );
    })();

    return () => {
      active = false;
      unlisteners.forEach((unlisten) => unlisten());
    };
  }, [solveFromHotkey]);

  useEffect(() => {
    (async () => {
      try {
        // Webview remount / HMR can leave Rust interview_active=true while Start is showing.
        // Do this before prefs so Start cannot win a race and then get cleared.
        await setInterviewActive(false).catch(() => undefined);
        const loaded = await loadPrefs();
        // Multi Screenshot is off on every launch. A previous session's on-state
        // is not restored; the user can turn it on again for this run only.
        const startupPrefs = { ...loaded, multipleScreenshotMode: false };
        const shouldSave = import.meta.env.PROD || loaded.multipleScreenshotMode;
        const persisted = shouldSave
          ? await savePrefs(startupPrefs).catch(() => startupPrefs)
          : startupPrefs;
        setPrefs(persisted);
        prefsRef.current = persisted;
        // Token alone decides login UI — no /api/user or resume fetch at boot.
        // Those run on Start Interview so restored sessions stay offline until then.
        if (!persisted.token) {
          setNeedsLogin(true);
          setUser({ ...DEMO_USER });
        } else {
          setNeedsLogin(false);
          setUser({ ...DEMO_USER });
        }
        setAudio(await readAudioStatus());
        setBoot("");
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : typeof err === "string"
              ? err
              : "Could not start.";
        setBoot(message);
      }
    })();
  }, []);

  const startInterview = useCallback(async () => {
    if (!prefs || interviewStarting || interviewOnRef.current) return;

    setInterviewStarting(true);
    setError(null);

    try {
      // Refresh access + resume only when the interview actually starts.
      const session = await ensureDesktopSession(prefs);
      setPrefs(session.prefs);
      prefsRef.current = session.prefs;
      if (session.prefs.token !== prefs.token) {
        await savePrefs(session.prefs).catch(() => undefined);
      }
      if (session.needsLogin || !session.user) {
        setUser({ ...DEMO_USER });
        setNeedsLogin(true);
        return;
      }
      setUser(session.user);
      userRef.current = session.user;
      warmServer(session.prefs);
      const readyPrefs = await syncResumeFromCloud(session.prefs);

      try {
        await setInterviewActive(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not start interview.");
        return;
      }

      // Keep sessionId across Stop→Start (same interview). New id only after logout/quit.
      if (!interviewSessionIdRef.current) {
        interviewSessionIdRef.current = newSessionId();
        interviewSessionStartedAtRef.current = new Date().toISOString();
      }
      setInterviewOn(true);
      interviewOnRef.current = true;
      clearInteractiveState();
      answerHistoryRef.current = [];
      setLastResult(null);
      lastResultRef.current = null;
      enableUnifiedInterviewSession();
      lastAudioQuestionRef.current = null;
      lastAudioQuestionTextRef.current = null;
      lastVoiceAnsweredAtRef.current = 0;
      lastScreenshotSolveAtRef.current = 0;
      lastSolveHadScreenRef.current = false;
      heldCombineVoiceRef.current = null;
      liveDraftIdRef.current = null;
      liveAudioTextRef.current = "";
      pendingVoiceSolveRef.current = null;
      chatDraftRef.current = "";
      chatDocumentRef.current = null;
      bumpAudioReset();
      setError(null);

      // Start listening before opening the overlay so capture is ready when UI appears.
      setAudioPaused(false);
      audioPausedRef.current = false;
      audioHearingRef.current = false;
      setAudioHearing(false);
      audioTranscribingRef.current = false;
      setAudioTranscribing(false);
      const audioStatus = await startSystemAudio().catch(() => null);
      if (audioStatus) {
        setAudio(audioStatus);
        audioRef.current = audioStatus;
      }
      if (!audioStatus?.capturing) {
        setError(
          audioStatus?.error ??
            "Could not start audio capture. Play meeting audio through Zoom/Teams/Chrome or your speakers.",
        );
      }

      await showOverlay().catch(() => undefined);
      setOverlayOn(true);
      await pushOverlay({
        ...overlayMeta(),
        mode: readyPrefs.mode,
        creditBalance: userRef.current?.creditBalance,
        hasScreenshot: false,
        screenshotPending: false,
        listening: Boolean(audioStatus?.capturing),
        audioHearing: false,
        audioStatus: audioStatus ?? audioRef.current,
        error: audioStatus?.capturing
          ? null
          : audioStatus?.error ??
            "Could not start audio capture. Play meeting audio through Zoom/Teams/Chrome or your speakers.",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start interview.");
    } finally {
      setInterviewStarting(false);
    }
  }, [
    bumpAudioReset,
    interviewStarting,
    overlayMeta,
    prefs,
    pushOverlay,
    syncResumeFromCloud,
    clearInteractiveState,
    enableUnifiedInterviewSession,
  ]);

  const stopSystemAudioCapture = useCallback(async () => {
    void discardAudioChunk(0).catch(() => undefined);
    try {
      const status = await stopSystemAudio();
      setAudio(status);
      audioRef.current = status;
      return status;
    } catch {
      const idle: AudioStatus = {
        available: false,
        capturing: false,
        speaking: false,
        backend: "",
        frames: 0,
        note: "",
        error: null,
      };
      setAudio(idle);
      audioRef.current = idle;
      return idle;
    }
  }, []);

  const pauseAudioListening = useCallback(async () => {
    if (!interviewOnRef.current) return;
    setAudioPaused(true);
    audioPausedRef.current = true;
    audioHearingRef.current = false;
    setAudioHearing(false);
    audioTranscribingRef.current = false;
    setAudioTranscribing(false);
    await stopSystemAudioCapture();
    const current = prefsRef.current;
    if (current) {
      await pushOverlay({
        mode: current.mode,
        creditBalance: userRef.current?.creditBalance,
        ...overlayMeta(),
        listening: false,
        audioHearing: false,
        audioTranscribing: false,
        audioStatus: audioRef.current,
      });
    }
  }, [overlayMeta, pushOverlay, stopSystemAudioCapture]);

  const resumeAudioListening = useCallback(async () => {
    if (!interviewOnRef.current) return;
    if (audioPauseTimerRef.current) {
      clearTimeout(audioPauseTimerRef.current);
      audioPauseTimerRef.current = null;
    }
    setAudioPaused(false);
    audioPausedRef.current = false;
    setError(null);
    const audioStatus = await startSystemAudio().catch(() => null);
    if (audioStatus) {
      setAudio(audioStatus);
      audioRef.current = audioStatus;
    }
    if (!audioStatus?.capturing) {
      setError(
        audioStatus?.error ??
          "Could not start audio capture. Play meeting audio through Zoom/Teams/Chrome or your speakers.",
      );
    }
    const current = prefsRef.current;
    if (current) {
      await pushOverlay({
        mode: current.mode,
        creditBalance: userRef.current?.creditBalance,
        ...overlayMeta(),
        listening: true,
        audioStatus: audioStatus ?? audioRef.current,
      });
    }
  }, [overlayMeta, pushOverlay]);

  /** Play/pause toggle for system-audio listening (independent of Start/Done). */
  const toggleAudioListening = useCallback(async () => {
    if (!interviewOnRef.current) return;
    if (audioPausedRef.current) {
      await resumeAudioListening();
    } else {
      await pauseAudioListening();
    }
  }, [pauseAudioListening, resumeAudioListening]);

  const stopInterview = useCallback(async () => {
    analyzeAbortRef.current?.abort();
    analyzeAbortRef.current = null;
    analyzingRef.current = false;
    setAnalyzing(false);
    setInterviewOn(false);
    interviewOnRef.current = false;
    clearInteractiveState();
    setAudioPaused(false);
    audioPausedRef.current = false;
    if (audioPauseTimerRef.current) {
      clearTimeout(audioPauseTimerRef.current);
      audioPauseTimerRef.current = null;
    }
    audioHearingRef.current = false;
    setAudioHearing(false);
    audioTranscribingRef.current = false;
    setAudioTranscribing(false);
    setError(null);
    bumpAudioReset();
    await setInterviewActive(false).catch(() => undefined);
    await stopSystemAudioCapture();
    const current = prefsRef.current;
    if (current) {
      await pushOverlay({
        mode: current.mode,
        creditBalance: userRef.current?.creditBalance,
        ...overlayMeta(),
        listening: false,
        audioHearing: false,
        audioTranscribing: false,
        audioStatus: audioRef.current,
        error: null,
        analyzing: false,
        streaming: false,
      });
    }
    await hideOverlay().catch(() => undefined);
    setOverlayOn(false);
  }, [bumpAudioReset, clearInteractiveState, overlayMeta, pushOverlay, stopSystemAudioCapture]);

  const takeScreenshot = useCallback(async () => {
    if (!requireInterview("taking a screenshot")) return;
    setError(null);
    void emit("screenshot-flash").catch(() => undefined);
    // Capture only — overwrites the single held image; do not touch audio / live drafts.
    try {
      const imageBase64 = await runActiveScreenshotCapture(
        activeScreenshotRef.current,
        async () => captureScreenshot(),
      );
      if (!imageBase64) throw new Error("Screenshot failed");
      holdScreenshot(imageBase64, "manual", { skipCommit: true });
      await showOverlay().catch(() => undefined);
      setOverlayOn(true);
      const current = prefsRef.current;
      if (current) {
        await pushOverlay({
          mode: current.mode,
          hasScreenshot: true,
          focusResponse: true,
          error: multiScreenshotErrorRef.current,
          creditBalance: userRef.current?.creditBalance,
          ...overlayMeta(),
        });
      }
    } catch (err) {
      // Do not clear an existing multi-shot collection when a new capture fails.
      const message = err instanceof Error ? err.message : "Screenshot failed";
      if (prefsRef.current?.multipleScreenshotMode) {
        multiScreenshotErrorRef.current = message;
      }
      setError(message);
    }
  }, [holdScreenshot, overlayMeta, pushOverlay, requireInterview]);

  const solve = useCallback(async () => {
    if (!requireInterview("answering")) return;
    await requestSolve().catch(() => undefined);
  }, [requireInterview]);

  const toggleOverlay = useCallback(async () => {
    await toggleAppVisibility();
  }, []);

  /** Drop held screenshot bytes; keep Interactive TaskSession when Live stays on. */
  const clearActiveScreenshotSlot = useCallback(() => {
    invalidateActiveScreenshotSession(activeScreenshotRef.current);
    lastCaptureRef.current = null;
    screenshotPendingRef.current = false;
    analyzingShotRef.current = null;
    lastSolveHadScreenRef.current = false;
    multiScreenshotsRef.current = clearMultiScreenshots();
    multiScreenshotErrorRef.current = null;
    void clearStoredCapture().catch(() => undefined);
  }, []);

  /** Ctrl+G — wipe screenshots, live questions, answers, and in-flight solves. */
  const clearSession = useCallback(async () => {
    const interviewActive = interviewOnRef.current;

    // Invalidate in-flight analyze so a late screenshot/audio result cannot restore Q&A.
    analyzeGenerationRef.current += 1;
    analyzeAbortRef.current?.abort();
    analyzeAbortRef.current = null;
    analyzingRef.current = false;
    analyzingShotRef.current = null;
    setAnalyzing(false);
    // Start over also forgets Auto Answer's request / duplicate memory.
    autoAnswerStateRef.current = createAutoAnswerState();
    autoAnswerUndoRef.current = null;

    clearActiveScreenshotSlot();
    if (!interviewActive) {
      clearInteractiveState();
    } else if (interactiveHandsOnRef.current) {
      // Keep Interactive on, but drop the old task/question thread.
      taskSessionRef.current = initializeInteractiveTaskSession();
    }

    lastAudioQuestionRef.current = null;
    lastAudioQuestionTextRef.current = null;
    lastVoiceAnsweredAtRef.current = 0;
    lastScreenshotSolveAtRef.current = 0;
    lastSolveHadScreenRef.current = false;
    heldCombineVoiceRef.current = null;
    liveDraftIdRef.current = null;
    pendingVoiceSolveRef.current = null;
    liveAudioTextRef.current = "";
    chatDraftRef.current = "";
    chatDocumentRef.current = null;
    answerHistoryRef.current = [];
    setLastResult(null);
    lastResultRef.current = null;
    setError(null);
    bumpAudioReset();
    void discardAudioChunk(0).catch(() => undefined);
    void emit("chat-question-cleared").catch(() => undefined);

    const current = prefsRef.current;
    if (current) {
      await pushOverlay({
        mode: current.mode,
        hasScreenshot: false,
        screenshotPending: false,
        result: null,
        answerHistory: [],
        listening: interviewOnRef.current && !audioPausedRef.current,
        audioHearing: audioHearingRef.current,
        audioStatus: audioRef.current,
        error: null,
        analyzing: false,
        streaming: false,
        creditBalance: userRef.current?.creditBalance,
        interactiveHandsOn: interviewActive && interactiveHandsOnRef.current,
        ...multiOverlayFields(),
      });
    }
  }, [
    bumpAudioReset,
    clearActiveScreenshotSlot,
    clearInteractiveState,
    multiOverlayFields,
    pushOverlay,
  ]);

  clearSessionRef.current = clearSession;

  const completeLogin = useCallback(
    (next: { prefs: Prefs; user: UserProfile }) => {
      setPrefs(next.prefs);
      prefsRef.current = next.prefs;
      // Login API payload only — /api/user + resume sync wait for Start Interview.
      setUser(next.user);
      userRef.current = next.user;
      setNeedsLogin(false);
      setBoot("");
      // New sign-in must not reuse a prior user's held screenshot or response stack.
      clearActiveScreenshotSlot();
      answerHistoryRef.current = [];
      setLastResult(null);
      lastResultRef.current = null;
      interviewSessionIdRef.current = null;
      interviewSessionStartedAtRef.current = null;
      // Overlay mounts before login and caches a revoked token — refresh it.
      void emit("prefs-updated", { overlayOpacity: next.prefs.overlayOpacity }).catch(
        () => undefined,
      );
    },
    [clearActiveScreenshotSlot],
  );

  const syncLocalQuestionsToDb = useCallback(async () => {
    const current = prefsRef.current;
    if (!current?.token) return;

    const partialDays = await listUnsyncedInterviewEntries(30).catch(() => []);
    const dates = unsyncedDates(partialDays);
    if (!dates.length) return;

    const payload: Array<{ date: string; question: string }> = [];
    for (const date of dates) {
      const fullDay = await loadInterviewDay(date).catch(() => null);
      if (!fullDay?.sessions?.length) continue;
      // Local heuristic clean before POST — fewer junk rows, no GPT.
      const cleaned = cleanInterviewDayForSync(fullDay);
      if (!cleaned.sessions.length) continue;
      payload.push({
        date,
        question: JSON.stringify(cleaned),
      });
    }
    if (!payload.length) return;

    const result = await syncInterviewDays(current, payload).catch((err) => {
      console.error("[interview-history] day sync failed", err);
      return null;
    });
    if (!result?.dates?.length && !(result && result.saved > 0)) return;

    const saved = new Set(result.dates.length ? result.dates : dates);
    for (const date of dates) {
      if (!saved.has(date)) continue;
      await markInterviewDaySynced(date).catch(() => undefined);
    }
  }, []);

  const logout = useCallback(async () => {
    if (interviewOnRef.current) {
      await stopInterview().catch(() => undefined);
    }
    await syncLocalQuestionsToDb().catch(() => undefined);
    interviewSessionIdRef.current = null;
    interviewSessionStartedAtRef.current = null;
    await clearSession().catch(() => undefined);
    await hideOverlay().catch(() => undefined);
    setOverlayOn(false);

    const current = prefsRef.current;
    if (!current) {
      setUser({ ...DEMO_USER });
      setNeedsLogin(true);
      return;
    }

    // Keep Remember-me credentials across logout (token only is cleared).
    const disk = await loadPrefs().catch(() => null);
    const rememberMe = Boolean(current.rememberMe || disk?.rememberMe);
    const rememberedEmail = rememberMe
      ? current.rememberedEmail || disk?.rememberedEmail || ""
      : "";
    const rememberedPassword = rememberMe
      ? current.rememberedPassword || disk?.rememberedPassword || ""
      : "";

    const cleared = await savePrefs({
      ...current,
      token: null,
      rememberMe,
      rememberedEmail,
      rememberedPassword,
    });
    prefsRef.current = cleared;
    setPrefs(cleared);
    setUser({ ...DEMO_USER });
    setNeedsLogin(true);
    setError(null);
    setBoot("");
  }, [clearSession, stopInterview, syncLocalQuestionsToDb]);

  const quitWithSync = useCallback(async () => {
    if (interviewOnRef.current) {
      await stopInterview().catch(() => undefined);
    }
    await syncLocalQuestionsToDb().catch((err) => {
      console.error("[interview-history] sync on quit failed", err);
    });
    interviewSessionIdRef.current = null;
    interviewSessionStartedAtRef.current = null;
    // Do not await — exit tears down the webview; awaiting can hang the UI.
    void quitApp().catch((err) => {
      console.error("[quit] quit_app failed", err);
    });
  }, [stopInterview, syncLocalQuestionsToDb]);

  return {
    prefs,
    setPrefs,
    user,
    needsLogin,
    completeLogin,
    logout,
    quitWithSync,
    analyzing,
    error,
    overlayOn,
    interviewOn,
    interviewStarting,
    lastResult,
    audio,
    audioHearing,
    audioTranscribing,
    audioPaused,
    boot,
    persist,
    startInterview,
    stopInterview,
    toggleAudioListening,
    takeScreenshot,
    solve,
    toggleOverlay,
    clearSession,
    runAnalyze,
  };
}

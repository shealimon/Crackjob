import type { CompanyType, InterviewModeId } from "./constants";

export type {
  InteractiveHandsOnCapability,
  TaskContext,
  TaskSession,
} from "./taskSession";

export type SolveResult = {
  headline: string;
  problemSummary: string;
  approach: string[];
  solution: string;
  complexity?: { time: string; space: string };
  talkingPoints: string[];
  followUps: string[];
  pitfalls: string[];
};

export type AnalyzeResponse = {
  jobId?: string;
  mode: InterviewModeId;
  demo?: boolean;
  creditsUsed: number;
  creditBalance: number;
  creditsLow?: boolean;
  exploreRemaining?: number | null;
  solvesToday?: number;
  answerTier?: "full" | "partial" | "blocked" | null;
  fullAccess?: boolean;
  plan?: string;
  planStatus?: string;
  endsAt?: string | null;
  partialAnswer?: boolean;
  upgradePrompt?: string | null;
  upgradeRequired?: boolean;
  usage?: { inputTokens: number; outputTokens: number };
  result: SolveResult;
  error?: string;
};

/**
 * How the question was captured.
 * Interactive / Hands-on is a session capability (`interactiveHandsOn` / TaskSession),
 * not a fourth AnswerSource or InterviewModeId.
 */
export type AnswerSource = "voice" | "screenshot" | "text";

export type AnswerEntry = {
  id: string;
  question: string;
  result: SolveResult;
  at: number;
  streaming?: boolean;
  questionStreaming?: boolean;
  /** Free explore teaser (questions 11–15): half answer + upgrade CTA. */
  partialAnswer?: boolean;
  upgradePrompt?: string | null;
  /** How the question was captured — drives the Q label icon. */
  source?: AnswerSource;
  /** Interactive / Hands-on capability solve (not an InterviewModeId). */
  interactiveHandsOn?: boolean;
};

/** Lightweight Auto Answer status shown in the overlay header. */
export type AutoAnswerStatus =
  | "listening"
  | "transcribing"
  | "detecting"
  | "generating"
  | "ready"
  | "error"
  | "paused";

export type OverlayPayload = {
  mode: InterviewModeId;
  analyzing?: boolean;
  streaming?: boolean;
  error?: string | null;
  creditsUsed?: number;
  creditBalance?: number;
  creditsLow?: boolean;
  usage?: { inputTokens: number; outputTokens: number };
  result?: SolveResult | null;
  answerHistory?: AnswerEntry[];
  hasScreenshot?: boolean;
  screenshotPending?: boolean;
  /** Multi Screenshot toggle — captures stay held in memory, not shown in output. */
  multipleScreenshotMode?: boolean;
  /** Auto Answer toggle state (audio workflow). */
  autoAnswer?: boolean;
  /** Auto Answer status chip — only meaningful while `autoAnswer` is on. */
  autoAnswerStatus?: AutoAnswerStatus;
  /** Short reason shown next to the status (error text, "waiting for the rest"…). */
  autoAnswerDetail?: string | null;
  /** Interactive / Hands-on capability armed for this interview. */
  interactiveHandsOn?: boolean;
  listening?: boolean;
  audioHearing?: boolean;
  /** True while speech-to-text is converting buffered speech to text. */
  audioTranscribing?: boolean;
  audioStatus?: AudioStatus | null;
  focusResponse?: boolean;
  partialAnswer?: boolean;
  upgradePrompt?: string | null;
  upgradeRequired?: boolean;
};

export type UserProfile = {
  id: string;
  name: string | null;
  email: string | null;
  creditBalance: number;
  creditsLow?: boolean;
  plan?: string;
  planStatus?: string;
  endsAt?: string | null;
  fullAccess?: boolean;
  exploreRemaining?: number | null;
  solvesToday?: number;
  answerTier?: "full" | "partial" | "blocked" | null;
};

export type StealthStatus = {
  supportsAudio: boolean;
  invisibleInDock: boolean;
  invisibleToScreenShare: boolean;
  invisibleToTray: boolean;
  invisibleToActivityMonitor: boolean;
  clickThrough: boolean;
  undetectableByBrowser: boolean;
  allActive: boolean;
  platform: string;
  captureProtectedWindows: number;
  audioCapturing: boolean;
  /** Entire-screen share: OS cursor hidden; local-only pointer drawn in UI. */
  localCursorActive: boolean;
};

export type Prefs = {
  apiUrl: string;
  token: string | null;
  deviceId: string;
  mode: InterviewModeId;
  outputLanguage: string;
  codeLanguage: string;
  databaseLanguage: string;
  companyType: CompanyType;
  meetingAudioLanguage: string;
  /**
   * When true, Ctrl+H appends to a temporary multi-shot collection
   * and Generate Answer / Ctrl+Enter submits all images together.
   * Every app launch starts false. Turning it on lasts only for that run.
   */
  multipleScreenshotMode: boolean;
  /**
   * Auto Answer for the audio workflow. Off by default (and for every existing
   * install). When on, a completed spoken interview question is answered
   * without Ctrl+Enter; Ctrl+Enter keeps working as a manual override.
   */
  autoAnswer: boolean;
  overlayOpacity: number;
  clickThrough: boolean;
  resumeText: string;
  rememberMe: boolean;
  rememberedEmail: string;
  rememberedPassword: string;
};

export type AudioStatus = {
  available: boolean;
  capturing: boolean;
  speaking?: boolean;
  backend: string;
  frames: number;
  bufferedMs?: number;
  note: string;
  error?: string | null;
};

export type AudioChunk = {
  audioBase64: string;
  durationMs: number;
  sampleRate: number;
  /** Progress preview heard only the end of a longer utterance. */
  tail?: boolean;
};

export type LivePcm = {
  pcmBase64: string;
  sampleRate: number;
  durationMs: number;
  speech: boolean;
};

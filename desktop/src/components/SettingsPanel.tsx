import { useRef, useState } from "react";
import {
  CODE_LANGUAGE_OPTIONS,
  COMPANY_TYPE_OPTIONS,
  DATABASE_LANGUAGE_OPTIONS,
  FREE_EXPLORE_SOLVES,
  MEETING_AUDIO_LANGUAGE_OPTIONS,
  OUTPUT_LANGUAGE_OPTIONS,
  RESUME_TEXT_MAX,
} from "../lib/constants";
import { parseResumeUpload, saveResumeText } from "../lib/api";
import { quitApp } from "../lib/tauri";
import { HotkeyGlyph, Kbd, type HotkeyIcon } from "./Kbd";
import { SelectField } from "./SelectField";
import type { Prefs, UserProfile } from "../lib/types";

type Props = {
  prefs: Prefs;
  user: UserProfile;
  onPersist: (next: Prefs) => void;
  onLogout?: () => void;
  onQuit?: () => void | Promise<void>;
  onClose?: () => void;
  onFileDialogStart?: () => void | Promise<void>;
  onFileDialogEnd?: () => void | Promise<void>;
};

const SHORTCUTS: { action: string; keys: string[]; icon: HotkeyIcon }[] = [
  { action: "Screenshot", keys: ["Ctrl", "H"], icon: "screenshot" },
  { action: "Answer", keys: ["Ctrl", "Enter"], icon: "solve" },
  { action: "Show / Hide", keys: ["Ctrl", "B"], icon: "toggle" },
  { action: "Clear output", keys: ["Ctrl", "G"], icon: "reset" },
  { action: "History", keys: ["Ctrl", "Y"], icon: "history" },
  { action: "Scroll Up", keys: ["Ctrl", "Shift", "↑"], icon: "scroll" },
  { action: "Scroll Down", keys: ["Ctrl", "Shift", "↓"], icon: "scrollDown" },
  { action: "Move Up", keys: ["Ctrl", "↑"], icon: "moveUp" },
  { action: "Move Left", keys: ["Ctrl", "←"], icon: "moveLeft" },
  { action: "Move Down", keys: ["Ctrl", "↓"], icon: "moveDown" },
  { action: "Move Right", keys: ["Ctrl", "→"], icon: "moveRight" },
];

const RESUME_ACCEPT =
  ".pdf,.doc,.docx,.txt,.md,.markdown,.rtf,.odt,.png,.jpg,.jpeg,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.oasis.opendocument.text,text/plain,text/markdown,application/rtf,image/png,image/jpeg";

function truncateLogin(value: string, max = 28) {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 3)}...`;
}

function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M18 6 6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 17l5-5-5-5M21 12H9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ClearResumeIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6h14Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M10 11v6M14 11v6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function QuitIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M18.36 6.64a9 9 0 1 1-12.73 0"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M12 2v10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function SettingsPanel({
  prefs,
  user,
  onPersist,
  onLogout,
  onQuit,
  onClose,
  onFileDialogStart,
  onFileDialogEnd,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [resumeUploading, setResumeUploading] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const loginLabel = truncateLogin(user.email || user.name || "candidate");
  const opacityPct = Math.round(prefs.overlayOpacity * 100);
  const resumeChars = prefs.resumeText.length;

  const finishFileDialog = () => {
    void onFileDialogEnd?.();
  };

  const openResumePicker = async () => {
    await onFileDialogStart?.();
    const input = fileInputRef.current;
    if (!input) {
      finishFileDialog();
      return;
    }
    let finished = false;
    const openedAt = performance.now();
    const cleanup = () => {
      input.removeEventListener("cancel", onCancel);
      window.removeEventListener("focus", onFocus);
    };
    const end = () => {
      if (finished) return;
      finished = true;
      cleanup();
      finishFileDialog();
    };
    const onCancel = () => end();
    // The click can focus the window before the picker is on screen.
    // Ignore that burst; a later focus means the picker closed.
    const onFocus = () => {
      window.setTimeout(() => {
        if (performance.now() - openedAt < 600) return;
        end();
      }, 200);
    };
    input.addEventListener("cancel", onCancel);
    window.addEventListener("focus", onFocus);
    input.click();
  };

  const handleResumeFile = (file: File) => {
    finishFileDialog();
    setResumeUploading(true);
    void parseResumeUpload(prefs, file)
      .then(({ text, warning, truncated }) => {
        onPersist({ ...prefs, resumeText: text });
        if (warning || truncated) {
          window.alert(
            warning ||
              `Only the first ${RESUME_TEXT_MAX.toLocaleString()} characters were saved.`,
          );
        }
        if (prefs.token) {
          void saveResumeText(prefs, text).catch(() => undefined);
        }
      })
      .catch((err) => {
        window.alert(err instanceof Error ? err.message : "Could not read resume file");
      })
      .finally(() => {
        setResumeUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
      });
  };

  return (
    <aside className="ic-settings">
      <header className="ic-settings-header">
        <h2 className="ic-settings-title">Settings</h2>
        {onClose ? (
          <button type="button" className="ic-settings-close" aria-label="Close settings" onClick={onClose}>
            <CloseIcon />
          </button>
        ) : null}
      </header>

      <div className="ic-settings-body">
        <label className="ic-field">
          <span className="ic-field-label">Output Language</span>
          <SelectField
            value={prefs.outputLanguage}
            options={OUTPUT_LANGUAGE_OPTIONS}
            onChange={(outputLanguage) => onPersist({ ...prefs, outputLanguage })}
          />
        </label>

        <label className="ic-field">
          <span className="ic-field-label">Code Language</span>
          <SelectField
            value={prefs.codeLanguage}
            options={CODE_LANGUAGE_OPTIONS}
            onChange={(codeLanguage) => onPersist({ ...prefs, codeLanguage })}
          />
        </label>

        <label className="ic-field">
          <span className="ic-field-label">Database Language</span>
          <SelectField
            value={prefs.databaseLanguage}
            options={DATABASE_LANGUAGE_OPTIONS}
            onChange={(databaseLanguage) => onPersist({ ...prefs, databaseLanguage })}
          />
        </label>

        <div className="ic-field">
          <span className="ic-field-label" id="company-type-label">
            Company Type
          </span>
          <div
            className="ic-company-switch"
            role="radiogroup"
            aria-labelledby="company-type-label"
          >
            {COMPANY_TYPE_OPTIONS.map((option) => {
              const selected = prefs.companyType === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`ic-company-switch-option${selected ? " is-selected" : ""}`}
                  onClick={() => onPersist({ ...prefs, companyType: option.value })}
                >
                  {option.label}
                </button>
              );
            })}
            <span
              className={`ic-company-switch-thumb is-${prefs.companyType === "product" ? "right" : "left"}`}
              aria-hidden
            />
          </div>
        </div>

        <label className="ic-field">
          <span className="ic-field-label">Meeting Audio Language</span>
          <SelectField
            value={prefs.meetingAudioLanguage}
            options={MEETING_AUDIO_LANGUAGE_OPTIONS}
            onChange={(meetingAudioLanguage) => onPersist({ ...prefs, meetingAudioLanguage })}
          />
        </label>

        <label className="ic-field ic-field-range">
          <div className="ic-range-header">
            <span className="ic-field-label">Transparency</span>
            <span className="ic-range-value">{opacityPct}%</span>
          </div>
          <input
            type="range"
            className="ic-range"
            min={0}
            max={1}
            step={0.05}
            value={Math.min(1, Math.max(0, prefs.overlayOpacity))}
            style={{
              ["--range-progress" as string]: `${Math.min(1, Math.max(0, prefs.overlayOpacity)) * 100}%`,
            }}
            onChange={(e) =>
              onPersist({
                ...prefs,
                overlayOpacity: Math.min(1, Math.max(0, Number(e.target.value))),
              })
            }
          />
        </label>

        <div className="ic-field ic-resume-field">
          <div className="ic-range-header">
            <span className="ic-field-label">Resume / CV</span>
            <span className="ic-range-value">
              {resumeUploading
                ? "Reading…"
                : resumeChars
                  ? `${resumeChars.toLocaleString()} chars`
                  : "Not set"}
            </span>
          </div>
          <div className="ic-resume-actions">
            <input
              ref={fileInputRef}
              type="file"
              accept={RESUME_ACCEPT}
              className="ic-resume-file-input"
              tabIndex={-1}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                handleResumeFile(file);
              }}
            />
            <button
              type="button"
              className="ic-panel-btn ic-resume-upload-btn"
              disabled={resumeUploading}
              onClick={() => void openResumePicker()}
            >
              {resumeUploading ? (
                <>
                  <span className="ic-spinner" aria-hidden />
                  Reading…
                </>
              ) : (
                "Upload Resume/CV"
              )}
            </button>
            {prefs.resumeText ? (
              <button
                type="button"
                className="ic-panel-btn ic-panel-btn-icon ic-panel-btn-muted ic-resume-clear-btn"
                aria-label="Clear resume"
                disabled={resumeUploading}
                onClick={() => {
                  onPersist({ ...prefs, resumeText: "" });
                  if (prefs.token) {
                    void saveResumeText(prefs, "").catch(() => undefined);
                  }
                }}
              >
                <ClearResumeIcon />
              </button>
            ) : null}
          </div>
        </div>

        <div className={`ic-shortcut-block${shortcutsOpen ? " is-open" : ""}`}>
          <button
            type="button"
            className="ic-shortcut-toggle"
            aria-expanded={shortcutsOpen}
            onClick={() => setShortcutsOpen((open) => !open)}
          >
            <span>Shortcuts</span>
            <span className="ic-shortcut-toggle-meta">
              {SHORTCUTS.length}
              <span className="ic-shortcut-chevron" aria-hidden />
            </span>
          </button>
          {shortcutsOpen ? (
            <div className="ic-shortcut-list">
              {SHORTCUTS.map((item) => (
                <div key={item.action} className="ic-shortcut-row">
                  <span className="ic-shortcut-action">
                    {item.action}
                    <span className="ic-shortcut-logo" aria-hidden>
                      <HotkeyGlyph icon={item.icon} />
                    </span>
                  </span>
                  <span className="ic-hotkey-keys">
                    {item.keys.map((key) => (
                      <Kbd key={key}>{key}</Kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div className="ic-settings-actions">
          <button
            type="button"
            className="ic-panel-btn ic-panel-btn-icon"
            aria-label="Logout"
            onClick={() => onLogout?.()}
          >
            <LogoutIcon />
          </button>
          <button
            type="button"
            className="ic-panel-btn ic-panel-btn-icon ic-panel-btn-danger"
            aria-label="Quit"
            onClick={() => void (onQuit ? onQuit() : quitApp())}
          >
            <QuitIcon />
          </button>
        </div>

        <p className="ic-settings-foot">
          <span className="ic-settings-foot-email" title={user.email || user.name || undefined}>
            {loginLabel}
          </span>
          <span className="ic-settings-foot-sep" aria-hidden>
            ·
          </span>
          <span className="ic-settings-foot-plan">
            {user.fullAccess ? (
              <>
                {user.plan === "month_1"
                  ? "1 month"
                  : user.plan === "month_3"
                    ? "3 months"
                    : user.plan === "year"
                      ? "Yearly"
                      : "Pro"}
                {user.endsAt
                  ? ` · until ${new Date(user.endsAt).toLocaleDateString()}`
                  : " · full access"}
              </>
            ) : (
              <>
                {user.planStatus === "expired" ? "Ended · " : ""}
                Free · {user.exploreRemaining ?? user.creditBalance ?? 0}/{FREE_EXPLORE_SOLVES}
                {user.answerTier === "partial" ? " · preview" : ""}
              </>
            )}
          </span>
        </p>
      </div>
    </aside>
  );
}

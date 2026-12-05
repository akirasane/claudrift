import { DEFAULT_SAVER_CONFIG, DEFAULT_SAVER_PARTS, type SaverConfig, type SaverParts } from './saver'
// P4 app-level contracts (prefs, auth status). Zod-free so the sandboxed preload can bundle it.

export interface NotificationPrefs {
  enabled: boolean
  permission: boolean
  turnDone: boolean
  turnDoneMinSeconds: number
  backgroundTask: boolean
  flashTaskbar: boolean
}

/** Auto-resume after a subscription usage limit (P4 WP14). Off by default. */
export interface AutoResumePrefs {
  enabled: boolean
  /** Sent to the paused session when the limit resets. Empty means DEFAULT_AUTO_RESUME_PROMPT. */
  prompt: string
}

export const DEFAULT_AUTO_RESUME_PROMPT = 'Continue where you left off.'

export interface AppPrefs {
  version: 1
  notifications: NotificationPrefs
  hotkey: { enabled: boolean; accelerator: string }
  confirmQuitWhileRunning: boolean
  autoResume: AutoResumePrefs
  /** Lets the permission-mode menu offer Bypass (dangerous). Off by default; Bypass itself is never persisted. */
  allowBypassMode: boolean
  /** Check GitHub releases for a newer version in the background (installed builds only). Manual checks always work. */
  autoUpdate: boolean
  /** Start Claudrift when you sign in to Windows (installed builds only). */
  startAtLogin: boolean
  /** Closing the window hides Claudrift to the tray instead of quitting, so scheduled tasks keep running. */
  keepRunningInTray: boolean
  /** Status bar: 5-hour / 7-day usage-limit bars. */
  showLimitsBar: boolean
  /** Status bar: the caveman plugin's token-savings badge. */
  showCavemanBadge: boolean
  /** Start sessions with `--chrome` (Claude in Chrome). Needs the Chrome extension; applies to new sessions. */
  claudeInChrome: boolean
  /** Tool cards (Edit, Read, Bash, ...) start expanded. Off: collapsed to their header line. */
  toolCardsExpanded: boolean
  /** Toast once per conversation when its total cost passes this many USD. 0 = off. */
  costAlertUsd: number
  /**
   * Compact a big chat (200k+ tokens) that has sat idle for about 50 minutes, just before its prompt cache lapses, so
   * coming back does not re-read the whole context at full price. Spends tokens while you are away. On by default.
   */
  idleCompact: boolean
  /**
   * Load the bundled Ponytail plugin (vendor/ponytail) into every new chat: Claude writes the smallest change that
   * works (reuse first, no unrequested abstractions). Claudrift only; needs `node` on PATH. On by default.
   */
  ponytail: boolean
  /**
   * With the rtk hook installed, `git log` becomes `rtk git log` and Claude Code, which no longer recognizes it as
   * read-only, asks. This lets read-only rtk commands (git status/log/diff/show, ls, tree, wc) through without asking,
   * unless one of your own ask/deny rules covers the command. On by default; it does nothing without rtk.
   */
  autoAllowRtk: boolean
  /**
   * Opening a large old chat (80k+ tokens, prompt cache expired) and sending a message continues from a model-written
   * summary in a fresh session, instead of re-reading the whole old context at full price. Each chat can still choose
   * to resume everything. On by default.
   */
  resumeAsSummary: boolean
  /**
   * New chats get an instruction to keep multi-step work as a checklist in TASKS.md at the project root (see
   * shared/task-file.ts), so progress survives compaction and new chats. On by default.
   */
  taskFile: boolean
  /** Ultra token-saver mode for new sessions (see shared/saver.ts). */
  ultraSaver: boolean
  ultraSaverParts: SaverParts
  /** What each saver part does (reply style, model, effort, thinking, compaction size). */
  ultraSaverConfig: SaverConfig
}

export const DEFAULT_PREFS: AppPrefs = {
  version: 1,
  notifications: {
    enabled: true,
    permission: true,
    turnDone: true,
    turnDoneMinSeconds: 15,
    backgroundTask: true,
    flashTaskbar: true
  },
  hotkey: { enabled: false, accelerator: 'Control+Alt+Space' },
  confirmQuitWhileRunning: true,
  autoResume: { enabled: false, prompt: DEFAULT_AUTO_RESUME_PROMPT },
  allowBypassMode: false,
  autoUpdate: true,
  startAtLogin: false,
  keepRunningInTray: false,
  showLimitsBar: true,
  showCavemanBadge: true,
  claudeInChrome: false,
  toolCardsExpanded: false,
  costAlertUsd: 0,
  idleCompact: true,
  ponytail: true,
  autoAllowRtk: true,
  resumeAsSummary: true,
  taskFile: true,
  ultraSaver: false,
  ultraSaverParts: { ...DEFAULT_SAVER_PARTS },
  ultraSaverConfig: { ...DEFAULT_SAVER_CONFIG }
}

export type AppPrefsPatch = {
  notifications?: Partial<NotificationPrefs>
  hotkey?: Partial<AppPrefs['hotkey']>
  confirmQuitWhileRunning?: boolean
  autoResume?: Partial<AutoResumePrefs>
  allowBypassMode?: boolean
  autoUpdate?: boolean
  startAtLogin?: boolean
  keepRunningInTray?: boolean
  showLimitsBar?: boolean
  showCavemanBadge?: boolean
  claudeInChrome?: boolean
  toolCardsExpanded?: boolean
  costAlertUsd?: number
  idleCompact?: boolean
  ponytail?: boolean
  autoAllowRtk?: boolean
  resumeAsSummary?: boolean
  taskFile?: boolean
  ultraSaver?: boolean
  ultraSaverParts?: Partial<SaverParts>
  ultraSaverConfig?: Partial<SaverConfig>
}

/** Renderer -> main (fire-and-forget): drives the pause/resume native notifications and the keep-awake lock. */
export interface AutoResumeReport {
  kind: 'paused' | 'resumed' | 'update'
  /** Pauses currently waiting for their reset (powerSaveBlocker is held while > 0). */
  pending: number
  /** Tab title only; never message content. */
  title?: string
  /** Epoch ms: the time the tab is paused until (paused) or the reset that passed (resumed). */
  resetAt?: number
}

export interface HotkeyStatus {
  enabled: boolean
  registered: boolean
  accelerator: string
  error?: string
}

export interface PrefsSetResult {
  prefs: AppPrefs
  hotkey: HotkeyStatus
}

export interface AuthStatus {
  state: 'signed_in' | 'signed_out' | 'unknown'
  method?: 'subscription' | 'api_key' | 'other'
  checkedAt: number
  /** Short reason for 'unknown' (timeout, binary missing, unparsable). Never account details. */
  reason?: string
}

/** In-app auto-update state (main -> renderer). Zod-free so the sandboxed preload can bundle it. */
export type UpdateState =
  | { kind: 'disabled' }
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'available'; version: string }
  | { kind: 'downloading'; version: string; percent: number }
  | { kind: 'ready'; version: string }
  | { kind: 'uptodate' }
  | { kind: 'error'; message: string }

import { existsSync } from 'node:fs'
import type { HistorySessionInfo, ProjectInfo, SessionContextInfo, SessionEvent } from '../../shared/events'
import { stripPastes } from '../../shared/pasted-text'
import { normalizeCwdKey } from '../paths'
import { sessionContext } from './session-context'
import { appendSummary, summarizeWithSdk, transcriptText, type SummarizeFn, type SummaryKind } from './session-summary'
import { loadSdkHistory, mapHistoryMessages, type HistoryApi, type RawSessionInfo, type RawSessionMessage } from './sdk-history'

export interface HistoryServiceDeps {
  api?: () => Promise<HistoryApi>
  exists?: (p: string) => boolean
  summarize?: SummarizeFn
  claudePath?: () => string | undefined
  appendMemory?: typeof appendSummary
}

function toInfo(s: RawSessionInfo, cwd: string): HistorySessionInfo {
  const info: HistorySessionInfo = {
    sessionId: s.sessionId,
    title: s.customTitle || s.summary || (s.firstPrompt ? stripPastes(s.firstPrompt) : '') || s.sessionId,
    cwd,
    lastModified: s.lastModified
  }
  if (s.firstPrompt) info.firstPrompt = stripPastes(s.firstPrompt)
  if (s.gitBranch) info.gitBranch = s.gitBranch
  if (s.createdAt != null) info.createdAt = s.createdAt
  if (s.fileSize != null) info.fileSize = s.fileSize
  return info
}

export class HistoryService {
  private apiP?: Promise<HistoryApi>
  private readonly getApi: () => Promise<HistoryApi>
  private readonly exists: (p: string) => boolean
  private readonly summarizeFn: SummarizeFn
  private readonly claudePath: () => string | undefined
  private readonly appendMemory: typeof appendSummary

  constructor(deps: HistoryServiceDeps = {}) {
    const loader = deps.api ?? loadSdkHistory
    this.getApi = () => (this.apiP ??= loader())
    this.exists = deps.exists ?? existsSync
    this.summarizeFn = deps.summarize ?? summarizeWithSdk
    this.claudePath = deps.claudePath ?? ((): undefined => undefined)
    this.appendMemory = deps.appendMemory ?? appendSummary
  }

  /** Distinct projects derived from all sessions, grouped by normalized cwd, newest first. */
  async listProjects(): Promise<ProjectInfo[]> {
    const api = await this.getApi()
    const all = await api.listSessions()
    const groups = new Map<string, ProjectInfo>()
    for (const s of all) {
      if (!s.cwd) continue
      const key = normalizeCwdKey(s.cwd)
      const g = groups.get(key)
      if (!g) {
        groups.set(key, { key, cwd: s.cwd, exists: false, sessionCount: 1, lastModified: s.lastModified })
      } else {
        g.sessionCount++
        if (s.lastModified > g.lastModified) {
          g.lastModified = s.lastModified
          g.cwd = s.cwd // display the most recent spelling
        }
      }
    }
    const out = [...groups.values()]
    for (const p of out) p.exists = this.exists(p.cwd)
    return out.sort((a, b) => b.lastModified - a.lastModified)
  }

  /** Sessions of one project (any slash form / drive-letter case), newest first. */
  async list(cwd: string): Promise<HistorySessionInfo[]> {
    const api = await this.getApi()
    const key = normalizeCwdKey(cwd)
    const match = (s: RawSessionInfo): s is RawSessionInfo & { cwd: string } =>
      !!s.cwd && normalizeCwdKey(s.cwd) === key
    let rows: Array<RawSessionInfo & { cwd: string }> = []
    try {
      rows = (await api.listSessions({ dir: cwd, includeWorktrees: false })).filter(match)
    } catch {
      /* fall through to the full scan */
    }
    if (rows.length === 0) rows = (await api.listSessions()).filter(match)
    return rows.map((s) => toInfo(s, s.cwd)).sort((a, b) => b.lastModified - a.lastModified)
  }

  /** Replayable events for one past session. */
  async load(sessionId: string, cwd?: string): Promise<SessionEvent[]> {
    const api = await this.getApi()
    let msgs = await api.getSessionMessages(sessionId, cwd ? { dir: cwd } : undefined)
    if (msgs.length === 0 && cwd) msgs = await api.getSessionMessages(sessionId)
    return mapHistoryMessages(msgs)
  }

  /** Permanently deletes a session's transcript. */
  async delete(sessionId: string, cwd?: string): Promise<void> {
    const api = await this.getApi()
    await api.deleteSession(sessionId, cwd ? { dir: cwd } : undefined)
  }

  async rename(sessionId: string, title: string, cwd?: string): Promise<void> {
    const api = await this.getApi()
    await api.renameSession(sessionId, title, cwd ? { dir: cwd } : undefined)
  }

  private async messages(sessionId: string, cwd: string): Promise<RawSessionMessage[]> {
    const api = await this.getApi()
    let msgs = await api.getSessionMessages(sessionId, { dir: cwd })
    if (msgs.length === 0) msgs = await api.getSessionMessages(sessionId)
    return msgs
  }

  /**
   * Model-written summary of a session: durable memory bullets (default) or, for 'handoff', where the work stands.
   * Throws when the session has no text to summarize.
   */
  async summarize(sessionId: string, cwd: string, kind: SummaryKind = 'memory'): Promise<string> {
    const transcript = transcriptText(await this.messages(sessionId, cwd))
    if (!transcript) throw new Error('This session has no conversation text to summarize')
    const claudePath = this.claudePath()
    return this.summarizeFn(transcript, { cwd, kind, ...(claudePath ? { claudePath } : {}) })
  }

  /** The context a saved session would carry on resume, and when it was last used. Reads the transcript; no model call. */
  async contextInfo(sessionId: string, cwd: string): Promise<SessionContextInfo> {
    return sessionContext(await this.messages(sessionId, cwd))
  }

  /** Appends the (possibly edited) summary to the project's CLAUDE.md; returns the file path. */
  saveSummary(cwd: string, title: string, summary: string): Promise<string> {
    return this.appendMemory(cwd, title, summary)
  }
}

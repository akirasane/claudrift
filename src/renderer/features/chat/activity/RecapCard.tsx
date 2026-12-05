import { History, X } from 'lucide-react'
import * as React from 'react'
import { cn } from '@/lib/cn'
import { getCachedCtxWindow, useChatStore } from '@/stores/chat-store'
import { assumedContextWindow } from '@shared/models'
import { Button, Spinner, toast } from '@/components/ui'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { DETAILED_COMPACT, summarizeToFreshChat } from '../model/fresh-start'
import { idleCompactedAt } from '../model/idle-compact'
import { cacheNote, buildRecap, recapPrompt, RECAP_MIN_USER_MESSAGES, type CacheNote, type Recap } from '../model/recap'
import { selectLiveContext } from '../model/selectors'
import { formatElapsed, formatTokens } from './format'

/** How long the window must have been out of focus before coming back shows a recap. */
export const AWAY_MS = 5 * 60_000
/** Opening an old chat whose last activity is at least this old shows a recap too. */
export const STALE_RESUME_MS = 60 * 60_000

export interface Returned {
  /** How long the window was away. */
  awayMs: number
  /** When the user came back (ms since the epoch). */
  at: number
}

/** Fires once each time the window regains focus after at least `thresholdMs` away. `dismiss` clears it. */
export function useReturnedAfter(thresholdMs: number): [Returned | null, () => void] {
  const [returned, setReturned] = React.useState<Returned | null>(null)
  React.useEffect(() => {
    let leftAt: number | null = null
    const left = (): void => {
      leftAt ??= Date.now()
    }
    const back = (): void => {
      if (leftAt === null) return
      const now = Date.now()
      const awayMs = now - leftAt
      leftAt = null
      if (awayMs >= thresholdMs) setReturned({ awayMs, at: now })
    }
    const vis = (): void => (document.visibilityState === 'hidden' ? left() : back())
    window.addEventListener('blur', left)
    window.addEventListener('focus', back)
    document.addEventListener('visibilitychange', vis)
    return () => {
      window.removeEventListener('blur', left)
      window.removeEventListener('focus', back)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [thresholdMs])
  return [returned, React.useCallback(() => setReturned(null), [])]
}

/**
 * An old chat opened from history (not live yet) whose last activity is at least `STALE_RESUME_MS` old: reported like a
 * return from away, once per opening. Hidden again once the chat goes live.
 */
export function useStaleResume(convId: string): [Returned | null, () => void] {
  const sessionId = useChatStore((s) => s.convs[convId]?.resumeSessionId)
  const cwd = useChatStore((s) => s.convs[convId]?.cwd)
  const live = useChatStore((s) => !!s.convs[convId]?.localId)
  const loaded = useChatStore((s) => (s.convs[convId]?.items.length ?? 0) > 0)
  const [stale, setStale] = React.useState<Returned | null>(null)
  React.useEffect(() => {
    const api = window.claudrift?.history
    if (!sessionId || !cwd || live || !loaded || !api?.contextInfo) {
      setStale(null)
      return
    }
    let cancelled = false
    api
      .contextInfo({ sessionId, cwd })
      .then((i) => {
        if (cancelled || i?.lastActivity === undefined) return
        const now = Date.now()
        if (now - i.lastActivity >= STALE_RESUME_MS) setStale({ awayMs: now - i.lastActivity, at: now })
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [sessionId, cwd, live, loaded])
  return [stale, React.useCallback(() => setStale(null), [])]
}

function Row({ label, children, testId }: { label: string; children: React.ReactNode; testId: string }): React.JSX.Element {
  return (
    <div data-testid={testId} className="flex gap-2">
      <span className="w-[72px] shrink-0 text-fg-3">{label}</span>
      <span className="min-w-0 flex-1 text-fg-2">{children}</span>
    </div>
  )
}

/** An automatic compaction that ran while the user was away. */
export interface AutoCompacted {
  failed: boolean
  preTokens?: number | undefined
  postTokens?: number | undefined
}

export function RecapBody({ recap, cache, compacted }: { recap: Recap; cache?: CacheNote | undefined; compacted?: AutoCompacted | undefined }): React.JSX.Element {
  return (
    <div className="space-y-1 px-3 py-2 text-xs">
      {recap.started && <Row label="Started" testId="recap-started">{recap.started}</Row>}
      {recap.lastAsk && <Row label="Last ask" testId="recap-ask">{recap.lastAsk}</Row>}
      {recap.lastReply && <Row label="Claude" testId="recap-reply">{recap.lastReply}</Row>}
      {recap.todos && (
        <Row label="Tasks" testId="recap-todos">
          <span className="tabular-nums">
            {recap.todos.done}/{recap.todos.total}
          </span>
          {recap.todos.current ? ` · now: ${recap.todos.current}` : recap.todos.next ? ` · next: ${recap.todos.next}` : ''}
        </Row>
      )}
      {recap.files.length > 0 && (
        <Row label="Edited" testId="recap-files">
          <span className="font-mono">{recap.files.join(', ')}</span>
          {recap.moreFiles > 0 ? ` +${recap.moreFiles} more` : ''}
        </Row>
      )}
      {recap.waitingOn && (
        <Row label="Waiting" testId="recap-waiting">
          <span className="text-warn">{recap.waitingOn} needs your approval</span>
        </Row>
      )}
      {compacted && (
        <div data-testid="recap-compacted" data-failed={compacted.failed} className={cn('pt-1', compacted.failed ? 'text-warn' : 'text-fg-2')}>
          {compacted.failed
            ? 'Compacting this chat while you were away failed. It continues as it was.'
            : `Compacted automatically while you were away${
                compacted.preTokens && compacted.postTokens
                  ? `: ${formatTokens(compacted.preTokens)} → ${formatTokens(compacted.postTokens)} tokens`
                  : ''
              }, so the cache stays cheap.`}
        </div>
      )}
      {cache && (
        <div data-testid="recap-cache" data-cold={cache.cold} className={cn('pt-1', cache.cold ? 'text-warn' : 'text-fg-3')}>
          {cache.cold
            ? `Idle ${formatElapsed(cache.idleMs)}: the prompt cache has lapsed, so your next message re-reads about ${formatTokens(cache.contextTokens)} tokens at full price. For unrelated work a new chat is cheaper.`
            : `Prompt cache is still warm (idle ${formatElapsed(cache.idleMs)}, context ${formatTokens(cache.contextTokens)} tokens).`}
        </div>
      )}
    </div>
  )
}

/** Opens a draft tab in the same project with the recap in its message box (not sent). */
export function continueInNewChat(cwd: string, text: string): void {
  const ws = useWorkspaceStore.getState()
  const before = ws.activeConvId
  ws.newTab(cwd)
  const after = useWorkspaceStore.getState().activeConvId
  if (after && after !== before) useChatStore.getState().setDraft(after, text)
}

/**
 * Shown when you come back to the window after a while away: where the chat stands, built locally from what is already
 * on screen (no model call, no tokens). Hides itself when a turn starts.
 */
export function RecapCard({ convId }: { convId: string }): React.JSX.Element | null {
  const [away, dismissAway] = useReturnedAfter(AWAY_MS)
  const [stale, dismissStale] = useStaleResume(convId)
  const returned = away ?? stale
  const dismiss = React.useCallback(() => {
    dismissAway()
    dismissStale()
  }, [dismissAway, dismissStale])
  const [summarizing, setSummarizing] = React.useState(false)
  const status = useChatStore((s) => s.convs[convId]?.status)
  const busy = status === 'running' || status === 'waiting_permission'
  React.useEffect(() => {
    if (busy) dismiss()
  }, [busy, dismiss])

  // Built once per return, from a snapshot: the card must not re-render with every streamed token.
  const view = React.useMemo(() => {
    if (!returned) return undefined
    const conv = useChatStore.getState().convs[convId]
    if (!conv) return undefined
    const recap = buildRecap(conv)
    if (!recap || recap.userMessages < RECAP_MIN_USER_MESSAGES) return undefined
    const ctx = selectLiveContext(conv, getCachedCtxWindow(conv.meta.model), assumedContextWindow(conv.meta.model))
    const lastEnd = conv.lastTurn?.endedAt
    const idleMs = lastEnd ? returned.at - lastEnd : returned.awayMs
    let compacted: AutoCompacted | undefined
    const at = idleCompactedAt(convId)
    if (at !== undefined && at >= returned.at - returned.awayMs) {
      const item = [...conv.items].reverse().find((i) => i.kind === 'compact')
      if (item && item.kind === 'compact' && !item.active) {
        compacted = { failed: item.failed === true, preTokens: item.preTokens, postTokens: item.postTokens }
      }
    }
    // After a compaction the context is the smaller, post-compaction one.
    const tokens = compacted && !compacted.failed && compacted.postTokens ? compacted.postTokens : ctx?.used
    const text = recapPrompt(recap)
    return {
      recap,
      cache: cacheNote(Math.max(idleMs, 0), tokens),
      compacted,
      awayMs: returned.awayMs,
      cwd: conv.cwd,
      text,
      // How this card was reached: back from away, or an old chat opened from history.
      resumed: !away,
      live: !!conv.localId,
      canSummarize: !!(conv.meta.sessionId ?? conv.resumeSessionId)
    }
  }, [returned, away, convId])

  const compact = (): void => {
    dismiss()
    void useChatStore.getState().submit(convId, DETAILED_COMPACT)
  }
  const fresh = async (): Promise<void> => {
    setSummarizing(true)
    try {
      await summarizeToFreshChat(convId)
    } catch (err) {
      toast.error('Could not summarize this chat', { description: err instanceof Error ? err.message : String(err) })
    } finally {
      setSummarizing(false)
    }
  }

  if (!view || busy) return null
  return (
    <section
      data-testid="recap-card"
      aria-label="Recap"
      className="ccw-fade-in mx-auto w-full max-w-[calc(var(--chat-max-w)+48px)] shrink-0 px-6 pb-2"
    >
      <div className="overflow-hidden rounded-md border border-border bg-bg-1">
        <div className="flex h-7 items-center gap-1.5 px-2 text-xs text-fg-2">
          <History size={12} aria-hidden className="shrink-0 text-accent-text" />
          <span>{view.resumed ? 'Where this chat stands' : 'Welcome back'}</span>
          <span className="text-fg-3">
            · {view.resumed ? `last active ${formatElapsed(view.awayMs)} ago` : `away ${formatElapsed(view.awayMs)}`}
          </span>
          <button
            type="button"
            aria-label="Dismiss recap"
            data-testid="recap-dismiss"
            onClick={dismiss}
            className="ml-auto grid size-5 place-items-center rounded-xs text-fg-3 hover:bg-bg-2 hover:text-fg-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent-from"
          >
            <X size={12} aria-hidden />
          </button>
        </div>
        <RecapBody recap={view.recap} cache={view.cache} compacted={view.compacted} />
        <div className="flex flex-wrap items-center gap-2 border-t border-border px-3 py-1.5">
          {view.live && (
            <Button
              size="sm"
              variant="secondary"
              data-testid="recap-compact"
              title="Runs /compact with instructions to keep nearly every detail: decisions, files, commands, errors, open tasks and the next step."
              onClick={compact}
            >
              Compact, keep details
            </Button>
          )}
          {view.canSummarize && (
            <Button
              size="sm"
              variant="secondary"
              data-testid="recap-fresh"
              disabled={summarizing}
              title="Claude writes a summary (goal, done, still open), a new chat opens with it in the message box, and this tab closes. The old chat stays in Sessions."
              onClick={() => void fresh()}
            >
              {summarizing && <Spinner size={12} />}
              Summarize &amp; start fresh
            </Button>
          )}
          <Button
            size="sm"
            variant={view.cache?.cold ? 'primary' : 'secondary'}
            data-testid="recap-new-chat"
            title="Opens a new chat in this project with this recap in the message box. Nothing is sent until you press Send."
            onClick={() => continueInNewChat(view.cwd, view.text)}
          >
            Continue in a new chat
          </Button>
        </div>
      </div>
    </section>
  )
}

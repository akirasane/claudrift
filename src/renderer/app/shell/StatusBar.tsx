import * as React from 'react'
import { formatElapsed, formatTokens } from '@/features/chat/activity/format'
import { TokenCount } from '@/features/chat/activity/TokenCount'
import { selectLiveContext, selectTurnSummary } from '@/features/chat/model/selectors'
import type { ConvState } from '@/features/chat/model/types'
import { Tooltip } from '@/components/ui'
import { useNow } from '@/lib/use-now'
import { useAppInfo } from '@/features/sessions/queries'
import { modelLabel, useModels } from '@/features/chat/ModelMenu'
import { assumedContextWindow } from '@shared/models'
import { effectiveMode, getCachedCtxWindow, useChatStore } from '@/stores/chat-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { GitBranch, ShieldAlert } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { gitKeys, useGitStatus } from '@/features/git/queries'
import { isBypass, modeLabel } from '@/features/chat/mode/modes'
import { CavemanBadge, LimitsCluster } from '@/features/limits/UsageCluster'
import { SaverToggle } from '@/features/limits/SaverToggle'
import { RemoteToggle } from '@/features/limits/RemoteToggle'
import { ContextPanel, ContextRing } from './ContextPanel'
import { CostMeter } from './CostMeter'

const STATE: Record<string, { label: string; dot: string }> = {
  idle: { label: 'Idle', dot: 'bg-ok' },
  running: { label: 'Running', dot: 'bg-info' },
  waiting_permission: { label: 'Waiting for approval', dot: 'bg-warn' },
  error: { label: 'Error', dot: 'bg-danger' }
}

/** Last folder of a path, so the status bar stays readable; the full path is in the title. */
export function shortPath(p: string): string {
  const parts = p.split(/[\\/]/).filter(Boolean)
  const slash = p.includes('\\') ? '\\' : '/'
  return parts.length > 1 ? `…${slash}${parts[parts.length - 1]}` : p
}

const sep = (
  <span className="text-fg-muted" aria-hidden>
    ·
  </span>
)

/**
 * How heavy the context is. Every request re-reads the whole context, so cost grows with its size, and on a 1M window
 * a low percentage can already be expensive: judge by absolute tokens as well as by the share of the window.
 */
export function contextLevel(used: number, fraction: number): 'ok' | 'warn' | 'high' {
  if (fraction >= 0.8 || used >= 400_000) return 'high'
  if (fraction >= 0.5 || used >= 200_000) return 'warn'
  return 'ok'
}

const CTX_TONE = { ok: '', warn: 'text-warn', high: 'font-medium text-danger' } as const
const CTX_HINT = {
  ok: '',
  warn: ' Every request re-reads all of it. Consider /compact, or a new chat for unrelated work.',
  high: ' Every request re-reads all of it, so this is getting expensive. Run /compact or start a new chat.'
} as const

const promptTokens = (u: { inputTokens: number; cacheReadTokens: number; cacheCreationTokens: number }): number =>
  u.inputTokens + u.cacheReadTokens + u.cacheCreationTokens

/** Live turn numbers while running, the last turn's exact numbers after; a tooltip with the session totals. */
function TurnSegment({ conv }: { conv: ConvState }): React.JSX.Element | null {
  const turn = selectTurnSummary(conv)
  const live = !!conv.turn
  const now = useNow(live)
  if (!turn) return null
  const elapsed = live ? now - turn.startedAt : (turn.durationMs ?? 0)
  const s = conv.session
  const u = s.usage
  const work = s.workMs + (live ? Math.max(0, now - turn.startedAt) : 0)
  const tip = (
    <div className="space-y-0.5 tabular-nums" data-testid="status-turn-tip">
      <div>Session: {s.turns} {s.turns === 1 ? 'turn' : 'turns'}</div>
      {u ? (
        <>
          <div>input {formatTokens(u.inputTokens)} · output {formatTokens(u.outputTokens)}</div>
          <div>cache read {formatTokens(u.cacheReadTokens)} · cache write {formatTokens(u.cacheCreationTokens)}</div>
          <div>cost ${u.costUsd.toFixed(4)}</div>
        </>
      ) : (
        <div>No completed turn yet</div>
      )}
      <div>work time {formatElapsed(work)} · API time {formatElapsed(s.apiMs)}</div>
    </div>
  )
  return (
    <>
      {sep}
      <Tooltip content={tip}>
        <span data-testid="status-turn" className="inline-flex items-center gap-1.5 tabular-nums">
          <span>turn {formatElapsed(elapsed)}</span>
          <span>↑ {formatTokens(promptTokens(turn.usage))}</span>
          <span className="inline-flex items-center gap-0.5">
            ↓ <TokenCount value={turn.usage.outputTokens} exact={!live || turn.exact} />
          </span>
        </span>
      </Tooltip>
    </>
  )
}

/** Live branch (refreshed on focus and when a turn ends), ahead/behind, dirty dot; tooltip adds the stack. Click opens Git. */
function ProjectSegment({ cwd, busy }: { cwd: string; busy: boolean }): React.JSX.Element | null {
  const git = useGitStatus(cwd).data
  const qc = useQueryClient()
  // A turn ended (Claude may have committed or switched branch): refresh. Focus refetch covers outside changes.
  React.useEffect(() => {
    if (!busy) void qc.invalidateQueries({ queryKey: gitKeys.status(cwd) })
  }, [busy, cwd, qc])
  const stack = useQuery({ queryKey: ['stack', cwd], queryFn: () => window.claudrift.files.stack({ cwd }), staleTime: 60_000 }).data ?? []
  if (!git?.ok && stack.length === 0) return null
  const branch = git?.ok ? (git.detached ? 'detached' : (git.branch ?? '?')) : undefined
  const tip = (
    <div className="space-y-0.5" data-testid="status-project-tip">
      {git?.ok && (
        <>
          <div className="font-mono">
            {branch}
            {git.upstream ? ` → ${git.upstream}` : ' (no upstream)'}
          </div>
          {(git.ahead > 0 || git.behind > 0) && (
            <div>
              {git.ahead} ahead · {git.behind} behind
            </div>
          )}
          <div>{git.total > 0 ? `${git.total} changed ${git.total === 1 ? 'file' : 'files'}` : 'Clean working tree'}</div>
        </>
      )}
      {stack.length > 0 && <div>Stack: {stack.join(' · ')}</div>}
      {git?.ok && <div className="text-fg-muted">Click to open Git</div>}
    </div>
  )
  const label = (
    <>
      {git?.ok && <GitBranch size={11} aria-hidden />}
      <span className="max-w-[160px] truncate">{branch ?? stack[0]}</span>
      {git?.ok && git.ahead > 0 && <span>↑{git.ahead}</span>}
      {git?.ok && git.behind > 0 && <span>↓{git.behind}</span>}
      {git?.ok && git.total > 0 && <span className="size-1.5 rounded-full bg-warn" aria-label="uncommitted changes" />}
    </>
  )
  return (
    <>
      {sep}
      <Tooltip content={tip}>
        {git?.ok ? (
          <button
            type="button"
            data-testid="status-branch"
            onClick={() => useWorkspaceStore.getState().setView('git')}
            className="-mx-1 inline-flex shrink-0 items-center gap-1 rounded-xs px-1 font-mono hover:bg-bg-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-from"
          >
            {label}
          </button>
        ) : (
          <span data-testid="status-branch" className="inline-flex shrink-0 items-center gap-1 font-mono">
            {label}
          </span>
        )}
      </Tooltip>
    </>
  )
}

export function StatusBar(): React.JSX.Element {
  const convId = useWorkspaceStore((s) => s.activeConvId)
  const conv = useChatStore((s) => (convId ? s.convs[convId] : undefined))
  const mode = useChatStore((s) => (convId ? effectiveMode(s, convId) : 'default'))
  const app = useAppInfo().data
  const models = useModels(conv?.localId)

  const st = STATE[conv?.status ?? 'idle'] ?? STATE.idle!
  const ctx = conv ? selectLiveContext(conv, getCachedCtxWindow(conv.meta.model), assumedContextWindow(conv.meta.model)) : undefined
  const bypass = isBypass(mode)
  const ctxLevel = ctx ? contextLevel(ctx.used, ctx.fraction) : 'ok'
  const claude = app ? `claude ${app.claudeVersion ?? '?'} (${app.claudeSource})` : undefined
  const [ctxOpen, setCtxOpen] = React.useState(false)

  return (
    <footer
      data-testid="status-bar"
      className="flex h-[26px] shrink-0 items-center gap-2 overflow-hidden whitespace-nowrap border-t border-border bg-bg-1 px-3 text-xs text-fg-3"
    >
      <span className="inline-flex items-center gap-1.5 text-fg-2" data-testid="status-state">
        <span className={`size-1.5 rounded-full ${st.dot}`} aria-hidden />
        {st.label}
      </span>
      {conv?.meta.model && (
        <>
          {sep}
          <span data-testid="status-model" className="font-mono text-fg-2" title={conv.meta.model}>
            {modelLabel(models, conv.meta.model)}
          </span>
        </>
      )}
      {sep}
      {/* Display-only: the mode is changed from the composer menu or the palette. */}
      <span
        data-testid="status-mode"
        data-bypass={bypass || undefined}
        title={bypass ? 'Bypass: every tool call runs without asking' : 'Permission mode'}
        className={bypass ? 'inline-flex items-center gap-1 rounded-xs border border-danger-border bg-danger-bg px-1.5 text-danger' : 'text-fg-2'}
      >
        {bypass && <ShieldAlert size={11} aria-hidden />}
        {modeLabel(mode)}
      </span>
      {ctx !== undefined && (
        <>
          {sep}
          <button
            type="button"
            data-testid="status-ctx"
            data-estimated={ctx.assumed || (!!conv?.turn && !ctx.exact)}
            data-level={ctxLevel}
            aria-haspopup="dialog"
            onClick={() => setCtxOpen(true)}
            className={`-mx-1 inline-flex items-center gap-1.5 rounded-xs px-1 tabular-nums hover:bg-bg-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-from ${CTX_TONE[ctxLevel]}`}
            title={
              (ctx.assumed
                ? 'Context window assumed until the first reply'
                : conv?.turn && !ctx.exact
                  ? 'Context window used (estimated while streaming)'
                  : 'Context window used') + `: ${formatTokens(ctx.used)} of ${formatTokens(ctx.window)} tokens.${CTX_HINT[ctxLevel]} Click for the breakdown.`
            }
          >
            <ContextRing fraction={ctx.fraction} className={ctxLevel === 'ok' ? 'text-accent-from' : undefined} />
            <span>
              {ctx.assumed || (conv?.turn && !ctx.exact) ? '~' : ''}
              {formatTokens(ctx.used)}
            </span>
            <span className="text-fg-muted">{Math.round(ctx.fraction * 100)}%</span>
          </button>
          {conv && ctxOpen && <ContextPanel conv={conv} used={ctx.used} limit={ctx.window} open onOpenChange={setCtxOpen} />}
        </>
      )}
      {conv && <TurnSegment conv={conv} />}
      {sep}
      <CostMeter value={conv?.lastResult?.costUsd} />
      <span className="ml-auto flex min-w-0 items-center gap-2">
        <RemoteToggle />
        <SaverToggle />
        <CavemanBadge />
        <LimitsCluster />
        {conv?.cwd && (
          <span data-testid="status-cwd" className="min-w-0 truncate font-mono" title={conv.cwd}>
            {shortPath(conv.cwd)}
          </span>
        )}
        {conv?.cwd && <ProjectSegment cwd={conv.cwd} busy={conv.status === 'running'} />}
        {claude && (
          <>
            {sep}
            <span data-testid="status-claude" className="shrink-0">
              {claude}
            </span>
          </>
        )}
      </span>
    </footer>
  )
}

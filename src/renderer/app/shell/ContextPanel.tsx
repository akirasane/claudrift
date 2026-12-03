import * as React from 'react'
import type { ContextBreakdown } from '@shared/ipc'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui'
import { formatTokens } from '@/features/chat/activity/format'
import type { ConvState } from '@/features/chat/model/types'
import { cn } from '@/lib/cn'

/** One colour per kind of content; the rest of the window (buffer, free) stays neutral. */
const CATEGORY_COLOR: Record<string, string> = {
  system_prompt: 'var(--color-chart-1)',
  system_tools: 'var(--color-chart-2)',
  mcp_tools: 'var(--color-chart-3)',
  mcp_instructions: 'var(--color-chart-3)',
  memory_files: 'var(--color-chart-4)',
  skills: 'var(--color-chart-5)',
  custom_agents: 'var(--color-chart-5)',
  messages: 'var(--color-chart-6)'
}
const BUFFER_COLOR = 'var(--color-bg-3)'
const FREE_COLOR = 'var(--color-bg-2)'

const colorOf = (c: ContextBreakdown['categories'][number], i: number): string =>
  c.kind === 'free' ? FREE_COLOR : c.kind === 'buffer' ? BUFFER_COLOR : (CATEGORY_COLOR[c.id ?? ''] ?? `var(--color-chart-${(i % 6) + 1})`)

/** A small progress ring, like opencode's context indicator. */
export function ContextRing({ fraction, className }: { fraction: number; className?: string }): React.JSX.Element {
  const r = 5
  const len = 2 * Math.PI * r
  const f = Math.max(0, Math.min(1, fraction))
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden className={cn('shrink-0 -rotate-90', className)}>
      <circle cx="7" cy="7" r={r} fill="none" stroke="var(--color-bg-3)" strokeWidth="2" />
      <circle cx="7" cy="7" r={r} fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray={`${f * len} ${len}`} strokeLinecap="round" />
    </svg>
  )
}

function Stat({ label, value }: { label: string; value: React.ReactNode }): React.JSX.Element {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-fg-3">{label}</span>
      <span className="font-mono text-sm tabular-nums text-fg">{value}</span>
    </div>
  )
}

const usd = (n: number | undefined): string => (n === undefined ? '-' : `$${n.toFixed(n >= 1 ? 2 : 3)}`)

export interface ContextPanelProps {
  conv: ConvState
  used: number
  /** The context window size in tokens. */
  limit: number
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** What fills the context window (asked of the CLI when opened, no model tokens) and the session's figures. */
export function ContextPanel({ conv, used, limit, open, onOpenChange }: ContextPanelProps): React.JSX.Element {
  const [data, setData] = React.useState<ContextBreakdown | null | undefined>(undefined)
  const localId = conv.localId
  React.useEffect(() => {
    if (!open) return
    setData(undefined)
    if (!localId || conv.closed) {
      setData(null)
      return
    }
    let live = true
    void Promise.resolve(window.claudrift?.session.contextUsage?.(localId))
      .then((d) => live && setData(d ?? null))
      .catch(() => live && setData(null))
    return () => {
      live = false
    }
    // Re-ask after each turn while it is open.
  }, [open, localId, conv.closed, conv.lastResult])

  const shown = data?.categories.filter((c) => c.kind !== 'deferred') ?? []
  const deferred = data?.categories.filter((c) => c.kind === 'deferred').reduce((n, c) => n + c.tokens, 0) ?? 0
  const max = data?.maxTokens ?? limit
  const total = data ? data.totalTokens : used
  const users = conv.items.filter((i) => i.kind === 'user').length
  const replies = conv.items.filter((i) => i.kind === 'assistant').length
  const last = conv.lastResult?.usage
  const s = conv.session.usage

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="context-panel" className="w-[560px]">
        <DialogTitle>Context</DialogTitle>
        <DialogDescription className="text-sm">
          {formatTokens(total)} of {formatTokens(max)} tokens ({Math.round((total / Math.max(1, max)) * 100)}%)
          {conv.meta.model ? ` · ${conv.meta.model}` : ''}
        </DialogDescription>

        <div className="mt-3 flex h-3 w-full overflow-hidden rounded-xs bg-bg-2" data-testid="context-bar">
          {data
            ? shown.map((c, i) => (
                <div key={`${c.id ?? c.name}`} title={`${c.name}: ${formatTokens(c.tokens)}`} style={{ width: `${(c.tokens / Math.max(1, max)) * 100}%`, background: colorOf(c, i) }} />
              ))
            : <div style={{ width: `${(used / Math.max(1, max)) * 100}%`, background: 'var(--color-chart-6)' }} />}
        </div>

        {data === undefined && <p className="mt-3 text-sm text-fg-3">Reading the context...</p>}
        {data === null && (
          <p className="mt-3 text-sm text-fg-3">The breakdown needs a live session. Send a message to see what fills the context.</p>
        )}
        {data && (
          <ul className="mt-3 space-y-1" data-testid="context-categories">
            {shown.map((c, i) => (
              <li key={c.id ?? c.name} className="flex items-center gap-2 text-sm">
                <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: colorOf(c, i) }} aria-hidden />
                <span className={cn('flex-1', c.kind === 'used' ? 'text-fg' : 'text-fg-3')}>{c.name}</span>
                <span className="font-mono tabular-nums text-fg-2">{formatTokens(c.tokens)}</span>
                <span className="w-10 text-right font-mono tabular-nums text-fg-3">{((c.tokens / Math.max(1, max)) * 100).toFixed(1)}%</span>
              </li>
            ))}
            {deferred > 0 && (
              <li className="pt-1 text-xs text-fg-3">
                Plus {formatTokens(deferred)} of deferred tool definitions, loaded only when a tool is used.
              </li>
            )}
            {data.memoryFiles.length > 0 && (
              <li className="pt-1 text-xs text-fg-3">
                Memory files: {data.memoryFiles.map((f) => `${f.path.split(/[\\/]/).pop()} (${formatTokens(f.tokens)})`).join(', ')}
              </li>
            )}
          </ul>
        )}

        <div className="mt-4 grid grid-cols-3 gap-x-4 gap-y-3 border-t border-border pt-4" data-testid="context-stats">
          <Stat label="Messages" value={`${users} you · ${replies} Claude`} />
          <Stat label="Turns" value={conv.session.turns} />
          <Stat label="Session cost" value={usd(s?.costUsd ?? conv.lastResult?.costUsd)} />
          <Stat label="Last input" value={last ? formatTokens(last.inputTokens) : '-'} />
          <Stat label="Last output" value={last ? formatTokens(last.outputTokens) : '-'} />
          <Stat label="Cache read / write" value={last ? `${formatTokens(last.cacheReadTokens)} / ${formatTokens(last.cacheCreationTokens)}` : '-'} />
          <Stat label="Session input" value={s ? formatTokens(s.inputTokens + s.cacheReadTokens + s.cacheCreationTokens) : '-'} />
          <Stat label="Session output" value={s ? formatTokens(s.outputTokens) : '-'} />
          <Stat label="Thinking" value={s?.thinkingTokens ? formatTokens(s.thinkingTokens) : '-'} />
        </div>
      </DialogContent>
    </Dialog>
  )
}

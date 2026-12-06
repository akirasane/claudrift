import { ChevronRight, FilePen, LoaderCircle, Search, ShieldAlert, SquareTerminal, Wrench } from 'lucide-react'
import * as React from 'react'
import { create } from 'zustand'
import { cn } from '@/lib/cn'
import { useChatStore } from '@/stores/chat-store'
import { summarizeActivity, type ActivityMode } from '../model/tool-activity'
import type { GroupItem } from '../model/tool-groups'
import type { ToolCallView } from '../model/types'
import { useToolCardsExpanded } from './tool-card-prefs'
import { argSummary } from './tool-format'
import { AssistantMessage } from '../AssistantMessage'
import { ToolCard } from './ToolCard'

interface ToolGroupState {
  /** Groups the reader opened or shut by hand. The rest follow the "expand tool cards" preference. */
  touched: Record<string, boolean>
  set: (key: string, open: boolean) => void
}

/**
 * Lives outside the component: the stream is virtualized, so a row unmounts when it scrolls away and its local state
 * would be lost.
 */
export const useToolGroupStore = create<ToolGroupState>((set) => ({
  touched: {},
  set: (key, open) => set((s) => ({ touched: { ...s.touched, [key]: open } }))
}))

const ICON: Record<ActivityMode, typeof Wrench> = { edit: FilePen, run: SquareTerminal, explore: Search, tool: Wrench, tasks: Wrench }

const EMPTY: Record<string, ToolCallView> = {}

/**
 * A run of tool calls as one line: what they added up to ("Explored 4 files, 2 searches"), and while one is running,
 * what it is doing. Click to unfold the calls one by one.
 */
export const ToolGroup = React.memo(function ToolGroup({
  convId,
  groupKey,
  items
}: {
  convId: string
  groupKey: string
  items: GroupItem[]
}): React.JSX.Element {
  const tools = useChatStore((s) => s.convs[convId]?.tools) ?? EMPTY
  const expandedPref = useToolCardsExpanded()
  const key = `${convId}:${groupKey}`
  const open = useToolGroupStore((s) => s.touched[key]) ?? expandedPref
  const summary = React.useMemo(() => {
    const calls = items.flatMap((it) => (it.kind === 'tool' ? [tools[it.toolUseId]] : [])).filter((t): t is ToolCallView => !!t)
    return summarizeActivity(calls)
  }, [items, tools])

  const Icon = ICON[summary.mode]
  const live = summary.running
  const bodyId = `tool-group-body-${groupKey}`
  const step = live ? argSummary(live.name, live.input) : ''
  const last = items[items.length - 1]
  const lastPart = last?.kind === 'assistant' ? last.parts[last.parts.length - 1] : undefined
  const thinking = !live && !summary.waiting && last?.kind === 'assistant' && last.streaming && lastPart?.kind === 'thinking' && lastPart.endedAt === undefined
  return (
    <div
      data-testid="tool-group"
      data-open={open}
      data-count={summary.total}
      data-running={!!live}
      data-failed={summary.failed}
      className="ccw-toast-in"
    >
      <button
        type="button"
        data-testid="tool-group-toggle"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => useToolGroupStore.getState().set(key, !open)}
        className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-sm text-fg-3 transition-colors duration-fast hover:bg-bg-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent-from"
      >
        <ChevronRight size={12} aria-hidden className={cn('shrink-0 transition-transform duration-fast', open && 'rotate-90')} />
        {summary.waiting ? (
          <ShieldAlert size={14} aria-hidden className="shrink-0 text-warn" />
        ) : live ? (
          <LoaderCircle size={14} aria-hidden className="shrink-0 animate-spin text-accent-from" />
        ) : (
          <Icon size={14} aria-hidden className="shrink-0" />
        )}
        <span data-testid="tool-group-label" className="shrink-0 whitespace-nowrap">
          <span>{summary.verb}</span> <span className="text-fg-2">{summary.main}</span>
          {summary.others.length > 0 && <span> · {summary.others.join(', ')}</span>}
        </span>
        {summary.failed > 0 && (
          <span data-testid="tool-group-failed" className="shrink-0 text-danger">
            {summary.failed} failed
          </span>
        )}
        {summary.waiting ? (
          <span data-testid="tool-group-waiting" className="shrink-0 text-warn">
            needs approval
          </span>
        ) : live ? (
          <span data-testid="tool-group-live" className="min-w-0 flex-1 truncate font-mono text-xs text-fg-3">
            {step || live.name}
          </span>
        ) : thinking ? (
          <span data-testid="tool-group-thinking" className="ccw-shimmer min-w-0 flex-1 truncate text-xs">
            Thinking
          </span>
        ) : null}
      </button>
      {open && (
        <div id={bodyId} data-testid="tool-group-body" className="ml-[13px] mt-1 space-y-2 border-l border-border pl-3">
          {items.map((it) =>
            it.kind === 'tool' ? (
              <ToolCard key={it.id} convId={convId} toolUseId={it.toolUseId} />
            ) : (
              <AssistantMessage key={it.id} item={it} />
            )
          )}
        </div>
      )}
    </div>
  )
})

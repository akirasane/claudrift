import { FilePen, X } from 'lucide-react'
import * as React from 'react'
import { cn } from '@/lib/cn'
import { useChatStore } from '@/stores/chat-store'
import { diffFromToolInput } from '../diff/compute-diff'
import { DiffView } from '../diff/DiffView'
import type { ToolCallView } from '../model/types'
import { partialEditInput, useLiveEditStore } from './live-edit'

const EDIT_TOOLS = new Set(['Edit', 'MultiEdit', 'Write'])
const LINGER_MS = 5000

/** The newest file-edit call of the conversation. */
function useLatestEdit(convId: string): ToolCallView | undefined {
  return useChatStore((s) => {
    const c = s.convs[convId]
    if (!c) return undefined
    for (let i = c.items.length - 1; i >= 0; i--) {
      const it = c.items[i]!
      const t = it.kind === 'tool' ? c.tools[it.toolUseId] : undefined
      if (t && EDIT_TOOLS.has(t.name)) return t
    }
    return undefined
  })
}

/**
 * Slides in from the right while Claude edits a file, showing the diff as it lands, then slides out a few seconds
 * after the edit finishes. Only edits seen running open it, so reopening an old chat stays quiet.
 */
export function LiveEditPanel({ convId }: { convId: string }): React.JSX.Element | null {
  const done = useLatestEdit(convId)
  const part = useLiveEditStore((s) => s.byConv[convId])
  // While the input is still streaming there is no tool call yet: build a running one from the partial JSON.
  const landed = useChatStore((s) => (part ? !!s.convs[convId]?.tools[part.toolUseId] : false))
  const streamed = React.useMemo<ToolCallView | undefined>(() => {
    if (!part || landed) return undefined
    const input = partialEditInput(part.name, part.json)
    return input ? { toolUseId: part.toolUseId, name: part.name, input, status: 'running' } : undefined
  }, [part, landed])
  const tool = streamed ?? done
  const [open, setOpen] = React.useState(false)
  const [shown, setShown] = React.useState<ToolCallView | undefined>()
  const id = tool?.toolUseId
  const status = tool?.status
  const live = status === 'running' || status === 'needs_approval'

  React.useEffect(() => {
    if (!tool) return
    if (live) {
      setShown(tool)
      setOpen(true)
      return
    }
    if (tool.toolUseId === shown?.toolUseId) {
      setShown(tool)
      const t = setTimeout(() => setOpen(false), LINGER_MS)
      return () => clearTimeout(t)
    }
    // eslint: `tool` object identity changes on every update; id + status are what matter.
  }, [id, status, streamed]) // eslint-disable-line react-hooks/exhaustive-deps

  const diff = shown ? diffFromToolInput(shown.name, shown.input) : undefined
  if (!shown || !diff) return null
  const path = String((shown.input as Record<string, unknown>).file_path ?? '')
  return (
    <aside
      data-testid="live-edit-panel"
      data-open={open}
      aria-hidden={!open}
      aria-label="Live edit"
      className={cn(
        'absolute bottom-24 right-3 top-12 z-20 flex w-[min(480px,45%)] flex-col overflow-hidden rounded-lg border border-border-strong bg-bg-1 shadow-lg transition-[transform,opacity] duration-base ease-out',
        open ? 'translate-x-0 opacity-100' : 'pointer-events-none translate-x-[110%] opacity-0'
      )}
    >
      <header className="flex h-8 shrink-0 items-center gap-2 border-b border-border px-3 text-xs text-fg-3">
        <FilePen size={13} aria-hidden className="shrink-0" />
        <span className="min-w-0 flex-1 truncate font-mono text-fg-2" title={path}>{path}</span>
        <span className="text-ok">+{diff.added}</span>
        <span className="text-danger">-{diff.removed}</span>
        <button
          type="button"
          aria-label="Close live edit"
          onClick={() => setOpen(false)}
          className="inline-flex size-5 items-center justify-center rounded-xs hover:bg-bg-3 hover:text-fg"
        >
          <X size={12} aria-hidden />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <DiffView diff={diff} flash={shown.status === 'done'} />
      </div>
    </aside>
  )
}

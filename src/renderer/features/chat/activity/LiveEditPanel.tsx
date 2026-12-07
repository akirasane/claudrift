import { ChevronLeft, FilePen, History, X } from 'lucide-react'
import * as React from 'react'
import { useShallow } from 'zustand/react/shallow'
import { cn } from '@/lib/cn'
import { useChatStore } from '@/stores/chat-store'
import { diffFromToolInput } from '../diff/compute-diff'
import { DiffView } from '../diff/DiffView'
import type { ToolCallView } from '../model/types'
import { partialEditInput, useEditPanelStore, useLiveEditStore } from './live-edit'

const EDIT_TOOLS = new Set(['Edit', 'MultiEdit', 'Write'])
const LINGER_MS = 5000
const KEPT = 30

/** The chat's file edits, oldest first (at most KEPT), plus the one still streaming in as a running tool. */
function useEdits(convId: string): ToolCallView[] {
  const done = useChatStore(
    useShallow((s) => {
      const c = s.convs[convId]
      const out: ToolCallView[] = []
      if (!c) return out
      for (let i = c.items.length - 1; i >= 0 && out.length < KEPT; i--) {
        const it = c.items[i]!
        const t = it.kind === 'tool' ? c.tools[it.toolUseId] : undefined
        if (t && EDIT_TOOLS.has(t.name)) out.unshift(t)
      }
      return out
    })
  )
  const part = useLiveEditStore((s) => s.byConv[convId])
  const landed = useChatStore((s) => (part ? !!s.convs[convId]?.tools[part.toolUseId] : false))
  return React.useMemo(() => {
    if (!part || landed) return done
    // Input still streaming: no tool call yet, so build a running one from the partial JSON.
    const input = partialEditInput(part.name, part.json)
    return input ? [...done, { toolUseId: part.toolUseId, name: part.name, input, status: 'running' as const }] : done
  }, [done, part, landed])
}

const pathOf = (t: ToolCallView): string => String((t.input as Record<string, unknown> | undefined)?.file_path ?? '')
const base = (p: string): string => p.split(/[\\/]/).pop() || p

/**
 * Opens (and auto-collapses a few seconds after the last edit) when Claude edits a file. Edits only seen running open
 * it, so reopening an old chat stays quiet. Pinned by hand it stays until closed.
 */
function useAutoOpen(convId: string, latest: ToolCallView | undefined): void {
  const id = latest?.toolUseId
  const live = latest?.status === 'running' || latest?.status === 'needs_approval'
  const seenLive = React.useRef<string | undefined>(undefined)
  React.useEffect(() => {
    const st = useEditPanelStore.getState()
    if (live && id) {
      seenLive.current = id
      st.setOpen(convId, true) // a new edit un-pins and follows the latest
      return
    }
    if (id && seenLive.current === id && !st.pinned[convId]) {
      const t = setTimeout(() => {
        if (!useEditPanelStore.getState().pinned[convId]) useEditPanelStore.getState().setOpen(convId, false)
      }, LINGER_MS)
      return () => clearTimeout(t)
    }
  }, [convId, id, live])
}

/** Docked column on the right of the chat: it takes width from the chat instead of floating over it. */
export function LiveEditPanel({ convId }: { convId: string }): React.JSX.Element {
  const edits = useEdits(convId)
  const latest = edits[edits.length - 1]
  useAutoOpen(convId, latest)
  const open = useEditPanelStore((s) => s.open[convId] ?? false)
  const picked = useEditPanelStore((s) => s.picked[convId])
  const [list, setList] = React.useState(false)
  const shown = (picked ? edits.find((e) => e.toolUseId === picked) : undefined) ?? latest
  const diff = shown ? diffFromToolInput(shown.name, shown.input) : undefined
  const close = (): void => {
    useEditPanelStore.getState().setOpen(convId, false)
    setList(false)
  }
  return (
    <aside
      data-testid="live-edit-panel"
      data-open={open}
      aria-hidden={!open}
      aria-label="Live edit"
      inert={!open}
      className={cn(
        'ccw-bone shrink-0 overflow-hidden border-l transition-[width,border-color] duration-base ease-out motion-reduce:transition-none',
        open ? 'w-[clamp(320px,42%,560px)] border-border-strong' : 'w-0 border-transparent'
      )}
    >
      <div className="flex h-full min-w-[320px] flex-col">
        <header className="flex h-9 shrink-0 items-center gap-2 border-b border-border px-3 text-xs text-fg-3">
          {list ? (
            <span className="flex-1 text-fg-2">Recent edits ({edits.length})</span>
          ) : (
            <>
              <FilePen size={13} aria-hidden className="shrink-0" />
              <span className="min-w-0 flex-1 truncate font-mono text-fg-2" title={shown ? pathOf(shown) : ''}>
                {shown ? pathOf(shown) : 'No edits yet'}
              </span>
            </>
          )}
          <button
            type="button"
            data-testid="live-edit-history"
            aria-pressed={list}
            aria-label={list ? 'Back to the edit' : 'Recent edits'}
            title={list ? 'Back' : 'Recent edits'}
            onClick={() => setList((v) => !v)}
            className="inline-flex size-6 items-center justify-center rounded-xs hover:bg-bg-3 hover:text-fg"
          >
            {list ? <ChevronLeft size={14} aria-hidden /> : <History size={14} aria-hidden />}
          </button>
          <button
            type="button"
            aria-label="Close live edit"
            onClick={close}
            className="inline-flex size-6 items-center justify-center rounded-xs hover:bg-bg-3 hover:text-fg"
          >
            <X size={13} aria-hidden />
          </button>
        </header>
        {!list && diff && (
          <div className="ccw-counts flex shrink-0 gap-4 border-b border-border px-3 py-2">
            <span>+{diff.added}</span>
            <span className="ccw-outline">-{diff.removed}</span>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {list ? (
            <ul className="m-0 list-none p-1">
              {[...edits].reverse().map((e) => {
                const d = diffFromToolInput(e.name, e.input)
                return (
                  <li key={e.toolUseId}>
                    <button
                      type="button"
                      data-testid="live-edit-entry"
                      onClick={() => {
                        useEditPanelStore.getState().pick(convId, e.toolUseId)
                        setList(false)
                      }}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-bg-3',
                        e.toolUseId === shown?.toolUseId && 'bg-bg-2'
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate font-mono text-fg-2" title={pathOf(e)}>{base(pathOf(e))}</span>
                      {e.status === 'running' && <span className="text-xs text-fg-3">writing…</span>}
                      {e.status === 'error' && <span className="text-xs text-danger">failed</span>}
                      {d && <span className="text-xs text-ok">+{d.added}</span>}
                      {d && <span className="text-xs text-danger">-{d.removed}</span>}
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : diff ? (
            <DiffView diff={diff} flash={shown?.status === 'done'} />
          ) : (
            <p className="m-0 p-4 text-sm text-fg-3">Edits Claude makes show up here.</p>
          )}
        </div>
      </div>
    </aside>
  )
}

/** Small tab on the chat's right edge to bring the panel back (shows the latest edit, or the history). */
export function LiveEditTab({ convId }: { convId: string }): React.JSX.Element | null {
  const count = useChatStore(
    (s) => s.convs[convId]?.items.reduce((n, it) => (it.kind === 'tool' && EDIT_TOOLS.has(s.convs[convId]!.tools[it.toolUseId]?.name ?? '') ? n + 1 : n), 0) ?? 0
  )
  const open = useEditPanelStore((s) => s.open[convId] ?? false)
  if (open || count === 0) return null
  return (
    <button
      type="button"
      data-testid="live-edit-tab"
      onClick={() => {
        useEditPanelStore.getState().pick(convId, undefined)
        useEditPanelStore.getState().setOpen(convId, true, true)
      }}
      className="ccw-fade-in absolute right-3 top-3 z-10 inline-flex h-7 items-center gap-1.5 rounded-full border border-border-strong bg-bg-2 px-2.5 text-xs text-fg-2 shadow-md hover:bg-bg-3 hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-from"
    >
      <History size={12} aria-hidden /> Edits ({count})
    </button>
  )
}

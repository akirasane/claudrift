import { Bot, Square } from 'lucide-react'
import * as React from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui'
import { useChatStore } from '@/stores/chat-store'
import { isLiveTask, isLostTask } from '../activity/format'
import { ItemView } from '../ItemView'
import { selectChildItems, selectTaskForTool } from '../model/selectors'
import { useAgentModal } from './agent-modal'
import { SubagentBody } from './SubagentCard'

const asRec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})

/** A sub-agent's full activity, opened from its card in the chat or its row in the running-agents dock. */
export function AgentModal({ convId }: { convId: string }): React.JSX.Element | null {
  const open = useAgentModal((s) => (s.open?.convId === convId ? s.open.toolUseId : undefined))
  const tool = useChatStore((s) => (open ? s.convs[convId]?.tools[open] : undefined))
  const task = useChatStore((s) => {
    const c = s.convs[convId]
    return c && open ? selectTaskForTool(c, open) : undefined
  })
  const count = useChatStore((s) => {
    const c = s.convs[convId]
    return c && open ? selectChildItems(c, open).length : 0
  })
  const closed = useChatStore((s) => s.convs[convId]?.closed)
  const scroller = React.useRef<HTMLDivElement>(null)
  const pinned = React.useRef(true)

  // Follow new activity while the reader is at the bottom; leave them be once they scroll up.
  React.useEffect(() => {
    const el = scroller.current
    if (el && pinned.current) el.scrollTop = el.scrollHeight
  }, [count, open])
  React.useEffect(() => {
    pinned.current = true
  }, [open])

  if (!open || !tool) return null
  const input = asRec(tool.input)
  const description = task?.description || (typeof input.description === 'string' ? input.description : '') || 'Agent'
  const subType = task?.subagentType ?? (typeof input.subagent_type === 'string' ? input.subagent_type : undefined)
  const live = task ? isLiveTask(task) && !isLostTask(closed, task) : tool.status === 'running'
  const canStop = !!task && live && task.status !== 'stopping'

  return (
    <Dialog open onOpenChange={(o) => !o && useAgentModal.getState().close()}>
      <DialogContent
        data-testid="agent-modal"
        className="flex h-[min(80vh,900px)] w-[min(960px,calc(100vw-48px))] max-w-none flex-col p-0"
        aria-describedby={undefined}
      >
        <div className="flex items-center gap-2 border-b border-border py-3 pl-4 pr-12">
          <Bot size={15} aria-hidden className="shrink-0 text-fg-3" />
          <DialogTitle className="min-w-0 truncate text-base">{description}</DialogTitle>
          {subType && <span className="shrink-0 rounded-xs border border-border bg-bg-2 px-1.5 text-2xs text-fg-2">{subType}</span>}
          <DialogDescription className="ml-auto shrink-0 text-xs text-fg-3">{live ? (task?.summary ?? 'Running') : 'Finished'}</DialogDescription>
          {canStop && (
            <button
              type="button"
              aria-label="Stop agent"
              onClick={() => void useChatStore.getState().stopTask(convId, task.taskId)}
              className="inline-flex h-5 shrink-0 items-center gap-1 rounded-xs border border-border px-1.5 text-xs text-fg-3 hover:bg-bg-3 hover:text-fg"
            >
              <Square size={9} fill="currentColor" aria-hidden />
              Stop
            </button>
          )}
        </div>
        <div
          ref={scroller}
          onScroll={(e) => {
            const el = e.currentTarget
            pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
          }}
          className="min-h-0 flex-1 overflow-y-auto px-4 py-3"
        >
          <SubagentBody convId={convId} toolUseId={open} renderItem={(it, d) => <ItemView convId={convId} item={it} depth={d} />} />
        </div>
      </DialogContent>
    </Dialog>
  )
}

import { CheckCheck, X } from 'lucide-react'
import * as React from 'react'
import { Button, Spinner, toast } from '@/components/ui'
import { useChatStore } from '@/stores/chat-store'
import { summarizeToFreshChat } from '../model/fresh-start'
import { buildRecap } from '../model/recap'
import type { ConvState } from '../model/types'

/**
 * Key of a finished task list: the turn that finished it and its size, or '' when there is none. A primitive, so the
 * card re-renders only when a turn ends, never per streamed token.
 */
export function finishedKey(c: ConvState | undefined): string {
  if (!c || c.status !== 'idle' || !c.localId || c.pending.length > 0) return ''
  const endedAt = c.lastTurn?.endedAt
  const todos = endedAt ? buildRecap(c)?.todos : undefined
  if (!todos || todos.total === 0 || todos.done < todos.total) return ''
  return `${endedAt}:${todos.total}`
}

/**
 * When Claude ticks off its whole task list: offers to wrap up. Summarize & start fresh carries the summary (goal,
 * done, still open) into a new chat and closes this one, so the next task does not drag the old context along.
 */
export function TaskDoneCard({ convId }: { convId: string }): React.JSX.Element | null {
  const key = useChatStore((s) => finishedKey(s.convs[convId]))
  const [dismissed, setDismissed] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  if (!key || key === dismissed) return null
  const total = key.split(':')[1]

  const fresh = async (): Promise<void> => {
    setBusy(true)
    try {
      await summarizeToFreshChat(convId)
    } catch (err) {
      toast.error('Could not summarize this chat', { description: err instanceof Error ? err.message : String(err) })
      setBusy(false)
    }
  }

  return (
    <section
      data-testid="task-done-card"
      aria-label="Tasks finished"
      className="ccw-fade-in mx-auto w-full max-w-[calc(var(--chat-max-w)+48px)] shrink-0 px-6 pb-2"
    >
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-ok-border bg-ok-bg px-3 py-2 text-sm">
        <CheckCheck size={14} aria-hidden className="shrink-0 text-ok" />
        <span className="min-w-0 flex-1 text-fg">
          All {total} tasks done.{' '}
          <span className="text-fg-2">Wrap up with a summary and start the next task in a clean chat?</span>
        </span>
        <Button
          size="sm"
          variant="primary"
          data-testid="task-done-fresh"
          disabled={busy}
          title="Claude writes a summary (goal, done, still open), a new chat opens with it in the message box, and this tab closes. The old chat stays in Sessions."
          onClick={() => void fresh()}
        >
          {busy && <Spinner size={12} />}
          Summarize &amp; start fresh
        </Button>
        <button
          type="button"
          aria-label="Keep going in this chat"
          data-testid="task-done-dismiss"
          onClick={() => setDismissed(key)}
          className="grid size-6 place-items-center rounded-xs text-fg-3 hover:bg-bg-2 hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-from"
        >
          <X size={13} aria-hidden />
        </button>
      </div>
    </section>
  )
}

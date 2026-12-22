import * as React from 'react'
import { useChatStore } from '@/stores/chat-store'
import './chat.css'
import { TodoPanel } from './activity/TodoPanel'
import { AgentDock } from './activity/AgentDock'
import { AgentModal } from './tools/AgentModal'
import { LiveEditPanel, LiveEditTab } from './activity/LiveEditPanel'
import { WorkingRow } from './activity/WorkingRow'
import { RecapCard } from './activity/RecapCard'
import { ResumeBanner } from './activity/ResumeBanner'
import { TaskDoneCard } from './activity/TaskDoneCard'
import { AutoResumeBanner } from '@/features/autoresume/AutoResumeBanner'
import { AuthHint } from '@/features/onboarding/AuthHint'
import { Composer } from './Composer'
import type { ChatTarget } from './model/types'
import { FindBar } from './FindBar'
import { MessageList } from './MessageList'
import { PermissionDialog } from './permission/PermissionDialog'

const norm = (p: string): string => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()

/** null while unknown (fail open: the main process reports a missing cwd on start anyway). */
function useCwdExists(cwd: string): boolean | null {
  const [exists, setExists] = React.useState<boolean | null>(null)
  React.useEffect(() => {
    let cancelled = false
    setExists(null)
    const api = typeof window !== 'undefined' ? window.claudrift?.history : undefined
    if (!api) return
    api
      .listProjects()
      .then((projects) => {
        if (cancelled) return
        const hit = projects.find((p) => norm(p.cwd) === norm(cwd) || norm(p.key) === norm(cwd))
        setExists(hit ? hit.exists : null)
      })
      .catch(() => {
        /* unknown */
      })
    return () => {
      cancelled = true
    }
  }, [cwd])
  return exists
}

function HistoryNotice({ convId }: { convId: string }): React.JSX.Element | null {
  const notice = useChatStore((s) => s.convs[convId]?.notice)
  if (!notice) return null
  return (
    <div
      role="status"
      data-testid="history-notice"
      className="mx-auto w-full max-w-[calc(var(--chat-max-w)+48px)] shrink-0 px-6 pt-3"
    >
      <div className="rounded-md border border-warn-border bg-warn-bg px-3 py-2 text-sm text-warn">{notice}</div>
    </div>
  )
}

export function ChatView({ target }: { target: ChatTarget }): React.JSX.Element {
  const { convId } = target
  const has = useChatStore((s) => convId in s.convs)
  React.useEffect(() => {
    if (!useChatStore.getState().convs[convId]) useChatStore.getState().createConv(target)
  }, [convId, target])
  const cwdExists = useCwdExists(target.cwd)
  const missing = cwdExists === false
  const mirror = useChatStore((s) => s.convs[convId]?.mirror === true)
  const [find, setFind] = React.useState<{ query: string; index: number } | null>(null)
  const [findCount, setFindCount] = React.useState(0)
  const step = (d: number): void =>
    setFind((f) => (f && findCount ? { ...f, index: (f.index + d + findCount) % findCount } : f))

  return (
    <div
      data-testid="chat-view"
      data-conv-id={convId}
      className="ccw-chat relative flex h-full min-h-0 min-w-0 bg-bg-0"
      onKeyDown={(e) => {
        // The terminal panel handles its own Ctrl+F (and prevents default) before this bubbles up.
        if (e.defaultPrevented || !e.ctrlKey || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'f') return
        e.preventDefault()
        setFind((f) => f ?? { query: '', index: 0 })
      }}
    >
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
      {has && <LiveEditTab convId={convId} />}
      {has && <HistoryNotice convId={convId} />}
      {find && (
        <FindBar
          query={find.query}
          index={findCount ? find.index % findCount : 0}
          count={findCount}
          onQueryChange={(query) => setFind({ query, index: 0 })}
          onNext={() => step(1)}
          onPrev={() => step(-1)}
          onClose={() => setFind(null)}
        />
      )}
      {has ? <MessageList convId={convId} cwd={target.cwd} {...(find ? { find: { ...find, onCount: setFindCount } } : {})} /> : <div className="flex-1" />}
      {has && (
        // One dock for everything between the chat and the composer. Capped so it never squeezes the chat away;
        // empty panels render nothing, so the dock collapses to zero height.
        <div data-testid="chat-dock" className="ccw-dock flex max-h-[40%] min-h-0 shrink-0 flex-col overflow-y-auto overscroll-contain [&>*]:shrink-0">
          <RecapCard convId={convId} />
          <TaskDoneCard convId={convId} />
          <ResumeBanner convId={convId} />
          <TodoPanel convId={convId} />
          <AgentDock convId={convId} />
          <AuthHint convId={convId} cwd={target.cwd} />
          <AutoResumeBanner convId={convId} />
        </div>
      )}
      {has && <WorkingRow convId={convId} />}
      <Composer
        convId={convId}
        disabled={missing || mirror}
        {...(missing
          ? { disabledReason: 'This project folder no longer exists.' }
          : mirror
            ? { disabledReason: 'Remote Control mirror (read-only). Reply from claude.ai/code or the phone app.' }
            : {})}
      />
      </div>
      {has && <LiveEditPanel convId={convId} />}
      <PermissionDialog convId={convId} />
      {has && <AgentModal convId={convId} />}
    </div>
  )
}

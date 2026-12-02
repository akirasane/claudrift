import * as React from 'react'
import { Button } from '@/components/ui'
import { useChatStore } from '@/stores/chat-store'
import type { SessionContextInfo } from '@shared/events'
import { shouldSummarizeResume } from '../model/handoff'
import { formatTokens } from './format'

/**
 * Above the composer of a large old chat whose prompt cache has lapsed: says what the next message will do (carry on
 * from a summary, or re-read everything) before any tokens are spent, and lets you switch.
 */
export function ResumeBanner({ convId }: { convId: string }): React.JSX.Element | null {
  const sessionId = useChatStore((s) => s.convs[convId]?.resumeSessionId)
  const cwd = useChatStore((s) => s.convs[convId]?.cwd)
  const live = useChatStore((s) => !!s.convs[convId]?.localId)
  const loaded = useChatStore((s) => (s.convs[convId]?.items.length ?? 0) > 0)
  const full = useChatStore((s) => s.resumeFull[convId] === true)
  const [info, setInfo] = React.useState<SessionContextInfo | undefined>()
  const [enabled, setEnabled] = React.useState(true)

  React.useEffect(() => {
    const api = window.claudrift?.prefs
    void Promise.resolve(api?.get?.())
      .then((p) => setEnabled(p?.resumeAsSummary !== false))
      .catch(() => undefined)
    const off = api?.onChanged?.((p) => setEnabled(p?.resumeAsSummary !== false))
    return () => {
      if (typeof off === 'function') off()
    }
  }, [])

  React.useEffect(() => {
    const api = window.claudrift?.history
    if (!sessionId || !cwd || live || !loaded || !api?.contextInfo) {
      setInfo(undefined)
      return
    }
    let cancelled = false
    api
      .contextInfo({ sessionId, cwd })
      .then((i) => !cancelled && setInfo(i))
      .catch(() => !cancelled && setInfo(undefined))
    return () => {
      cancelled = true
    }
  }, [sessionId, cwd, live, loaded])

  if (!enabled || live || !shouldSummarizeResume(info, Date.now())) return null
  const tokens = formatTokens(info?.tokens ?? 0)
  return (
    <section
      data-testid="resume-banner"
      data-mode={full ? 'full' : 'summary'}
      aria-label="Resuming a large old chat"
      className="mx-auto w-full max-w-[calc(var(--chat-max-w)+48px)] shrink-0 px-6 pb-2"
    >
      <div className="flex items-center gap-3 rounded-md border border-border bg-bg-1 px-3 py-2 text-xs text-fg-2">
        <span className="min-w-0 flex-1">
          {full
            ? `Resuming the full history: your next message re-reads about ${tokens} tokens at full price, because the prompt cache has expired.`
            : `Large old chat (about ${tokens} tokens) and its prompt cache has expired. Your next message starts fresh from a short summary of it, what was done and what is still open, instead of re-reading all of it.`}
        </span>
        <Button
          size="sm"
          variant="secondary"
          data-testid="resume-banner-toggle"
          onClick={() => useChatStore.getState().setResumeFull(convId, !full)}
        >
          {full ? 'Use a summary' : 'Resume everything instead'}
        </Button>
      </div>
    </section>
  )
}

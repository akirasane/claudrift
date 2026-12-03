import { useEffect } from 'react'
import { idleCompactCandidate, markIdleCompact } from '@/features/chat/model/idle-compact'
import { useChatStore } from '@/stores/chat-store'

/** How often to look. The window it looks for is 8 minutes wide, so this cannot miss it. */
export const IDLE_COMPACT_TICK_MS = 30_000

/**
 * On by default (`idleCompact` preference, like Claude Code's own idle compaction): compacts a big idle chat just before its prompt cache lapses. One attempt per idle
 * period. Only works while the app is open and the machine awake; otherwise the cache lapses as it would have anyway.
 */
export function useIdleCompact(): void {
  useEffect(() => {
    let enabled = false
    const api = window.claudrift?.prefs
    void Promise.resolve(api?.get?.())
      .then((p) => {
        enabled = p?.idleCompact !== false
      })
      .catch(() => undefined)
    const offPrefs = api?.onChanged?.((p) => {
      enabled = p?.idleCompact !== false
    })
    const tried = new Set<string>()
    const id = setInterval(() => {
      if (!enabled) return
      const now = Date.now()
      for (const c of Object.values(useChatStore.getState().convs)) {
        const cand = idleCompactCandidate(c, now)
        if (!cand) continue
        const key = `${c.convId}:${cand.endedAt}`
        if (tried.has(key)) continue
        tried.add(key)
        markIdleCompact(c.convId, now)
        void useChatStore.getState().submit(c.convId, '/compact')
      }
    }, IDLE_COMPACT_TICK_MS)
    return () => {
      clearInterval(id)
      if (typeof offPrefs === 'function') offPrefs()
    }
  }, [])
}

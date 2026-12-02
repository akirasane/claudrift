import { selectRunningTasks } from './selectors'
import type { ConvState } from './types'

// Compact a big chat shortly BEFORE its prompt cache lapses (the extended cache lives one hour). At that moment the
// compaction request reads the old context from cache at the cheap rate; once the cache is gone the same request would
// have to write the whole old context again at full price, and the next message would pay for it too.

/** Start looking this long after the last turn ended... */
export const IDLE_COMPACT_AFTER_MS = 50 * 60_000
/** ...and give up this long after it (the cache is about to be gone, so compacting would cost the rewrite). */
export const IDLE_COMPACT_UNTIL_MS = 58 * 60_000
/** Smaller contexts are not worth a model request. */
export const IDLE_COMPACT_MIN_TOKENS = 200_000

export interface IdleCompactCandidate {
  /** Identifies the idle period: one attempt each. */
  endedAt: number
  tokens: number
}

function contextTokens(c: ConvState): number {
  const live = c.lastTurn?.contextTokens
  if (live) return live
  const u = c.lastResult?.usage
  return u ? u.inputTokens + u.cacheReadTokens + u.cacheCreationTokens : 0
}

/** The chat is idle, big, and inside the window where compacting is still cheap. */
export function idleCompactCandidate(c: ConvState, now: number): IdleCompactCandidate | undefined {
  if (!c.localId || c.closed || c.mirror) return undefined
  if (c.status !== 'idle' || c.pending.length > 0 || selectRunningTasks(c).length > 0) return undefined
  // A usage limit stopped the last turn: a model request now would just fail.
  if (c.limit) return undefined
  if (c.items[c.items.length - 1]?.kind === 'compact') return undefined
  const endedAt = c.lastTurn?.endedAt
  if (!endedAt) return undefined
  const idle = now - endedAt
  if (idle < IDLE_COMPACT_AFTER_MS || idle >= IDLE_COMPACT_UNTIL_MS) return undefined
  const tokens = contextTokens(c)
  return tokens >= IDLE_COMPACT_MIN_TOKENS ? { endedAt, tokens } : undefined
}

const compactedAt = new Map<string, number>()
/** Remember that the app (not the user) started a compaction for this chat. */
export const markIdleCompact = (convId: string, at: number): void => void compactedAt.set(convId, at)
export const idleCompactedAt = (convId: string): number | undefined => compactedAt.get(convId)
export const clearIdleCompact = (convId: string): void => void compactedAt.delete(convId)

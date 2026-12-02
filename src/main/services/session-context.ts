import type { SessionContextInfo } from '../../shared/events'
import type { RawSessionMessage } from './sdk-history'

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/**
 * What resuming a saved session would carry: the context the last main-thread request had (input plus cache read plus
 * cache write, which is what the next request re-reads) and when the session was last used. Subagent messages are
 * skipped: they ran with a context of their own.
 */
export function sessionContext(msgs: readonly RawSessionMessage[]): SessionContextInfo {
  const out: SessionContextInfo = {}
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i]!
    if (out.lastActivity === undefined && m.timestamp) {
      const t = Date.parse(m.timestamp)
      if (Number.isFinite(t)) out.lastActivity = t
    }
    if (out.tokens === undefined && m.type === 'assistant' && !m.parent_tool_use_id) {
      const u = (m.message as { usage?: Record<string, unknown> } | null)?.usage
      if (u) {
        const tokens = num(u['input_tokens']) + num(u['cache_read_input_tokens']) + num(u['cache_creation_input_tokens'])
        if (tokens > 0) out.tokens = tokens
      }
    }
    if (out.tokens !== undefined && out.lastActivity !== undefined) break
  }
  return out
}

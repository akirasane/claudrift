import { describe, expect, it } from 'vitest'
import type { RawSessionMessage } from './sdk-history'
import { sessionContext } from './session-context'

const asst = (usage: Record<string, number> | undefined, over: Partial<RawSessionMessage> = {}): RawSessionMessage => ({
  type: 'assistant',
  uuid: 'a',
  session_id: 's',
  message: { content: [], ...(usage ? { usage } : {}) },
  parent_tool_use_id: null,
  ...over
})
const user = (timestamp?: string): RawSessionMessage => ({
  type: 'user',
  uuid: 'u',
  session_id: 's',
  message: { content: 'hi' },
  parent_tool_use_id: null,
  ...(timestamp ? { timestamp } : {})
})

describe('sessionContext', () => {
  it('sums the last main-thread request: input plus cache read plus cache write', () => {
    const msgs = [
      asst({ input_tokens: 1, cache_read_input_tokens: 10, cache_creation_input_tokens: 5 }),
      asst({ input_tokens: 2, cache_read_input_tokens: 280_000, cache_creation_input_tokens: 448, output_tokens: 880 })
    ]
    expect(sessionContext(msgs).tokens).toBe(280_450)
  })

  it('skips subagent messages and messages without usage', () => {
    const msgs = [
      asst({ input_tokens: 5, cache_read_input_tokens: 90_000 }),
      asst({ input_tokens: 9, cache_read_input_tokens: 5_000 }, { parent_tool_use_id: 'toolu_agent' }),
      asst(undefined)
    ]
    expect(sessionContext(msgs).tokens).toBe(90_005)
  })

  it('reads the time of the last message that has one', () => {
    const msgs = [user('2026-11-01T10:00:00.000Z'), asst({ input_tokens: 1 }, { timestamp: '2026-11-01T10:05:00.000Z' }), user()]
    expect(sessionContext(msgs).lastActivity).toBe(Date.parse('2026-11-01T10:05:00.000Z'))
  })

  it('leaves out what the transcript does not say', () => {
    expect(sessionContext([])).toEqual({})
    expect(sessionContext([user(), asst({ output_tokens: 3 })])).toEqual({})
    expect(sessionContext([user('not a date')])).toEqual({})
  })
})

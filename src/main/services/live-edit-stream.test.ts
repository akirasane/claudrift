import { describe, expect, it } from 'vitest'
import { mapMessage, type MapState } from './sdk-adapter'

describe('live edit stream', () => {
  it('batches Edit input deltas and flushes the rest at block stop', () => {
    let t = 1000
    const state: MapState = { msgId: 'm', now: () => t }
    const se = (event: unknown): never => ({ type: 'stream_event', event, parent_tool_use_id: null }) as never
    const ev = (m: unknown) => mapMessage(m as never, state)
    ev(se({ type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'tu', name: 'Edit' } }))
    const d = (s: string) => ev(se({ type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: s } }))
    const a = d('{"file_path":"a.ts",')
    t += 10
    const b = d('"new_string":"x')
    const stop = ev(se({ type: 'content_block_stop', index: 1 }))
    expect(a).toEqual([{ t: 'tool_input_delta', toolUseId: 'tu', toolName: 'Edit', text: '{"file_path":"a.ts",' }])
    expect(b).toEqual([])
    expect(stop).toEqual([{ t: 'tool_input_delta', toolUseId: 'tu', toolName: 'Edit', text: '"new_string":"x' }])
  })
})

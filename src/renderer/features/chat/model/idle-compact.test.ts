import { describe, expect, it } from 'vitest'
import {
  clearIdleCompact,
  idleCompactCandidate,
  idleCompactedAt,
  IDLE_COMPACT_AFTER_MS,
  IDLE_COMPACT_UNTIL_MS,
  markIdleCompact
} from './idle-compact'
import type { ConvState } from './types'

const NOW = 1_700_000_000_000
const usage = { inputTokens: 100, outputTokens: 10, cacheReadTokens: 299_000, cacheCreationTokens: 900 }

function conv(patch: Partial<ConvState> = {}, idleMs = 55 * 60_000, tokens = 300_000): ConvState {
  return {
    convId: 'c',
    cwd: 'C:\\p',
    localId: 'L1',
    items: [],
    tools: {},
    pending: [],
    meta: { tools: [], mcp: [], slashCommands: [] },
    status: 'idle',
    tasks: {},
    session: { workMs: 0, apiMs: 0, turns: 0 },
    seq: 0,
    lastTurn: { startedAt: NOW - idleMs - 1000, endedAt: NOW - idleMs, usage, exact: true, apiCalls: 1, contextTokens: tokens },
    ...patch
  }
}

describe('idleCompactCandidate', () => {
  it('picks a big chat idle inside the window', () => {
    expect(idleCompactCandidate(conv(), NOW)).toEqual({ endedAt: NOW - 55 * 60_000, tokens: 300_000 })
  })

  it('waits until about 50 minutes and stops before the cache is gone', () => {
    expect(idleCompactCandidate(conv({}, IDLE_COMPACT_AFTER_MS - 1), NOW)).toBeUndefined()
    expect(idleCompactCandidate(conv({}, IDLE_COMPACT_AFTER_MS), NOW)).toBeDefined()
    expect(idleCompactCandidate(conv({}, IDLE_COMPACT_UNTIL_MS), NOW)).toBeUndefined()
  })

  it('skips small contexts', () => {
    expect(idleCompactCandidate(conv({}, 55 * 60_000, 150_000), NOW)).toBeUndefined()
  })

  it('falls back to the last result when the turn has no live context figure', () => {
    const c = conv({ lastResult: { costUsd: 1, durationMs: 1, turns: 1, usage, isError: false } })
    c.lastTurn = { ...c.lastTurn!, contextTokens: undefined as unknown as number }
    expect(idleCompactCandidate(c, NOW)?.tokens).toBe(300_000)
  })

  it('leaves busy, closed, history-only, mirrored, limited and already compacted chats alone', () => {
    expect(idleCompactCandidate(conv({ status: 'running' }), NOW)).toBeUndefined()
    expect(idleCompactCandidate(conv({ status: 'waiting_permission' }), NOW)).toBeUndefined()
    expect(idleCompactCandidate(conv({ pending: [{ reqId: 'r', toolName: 'Bash', input: {} }] }), NOW)).toBeUndefined()
    expect(idleCompactCandidate(conv({ closed: true }), NOW)).toBeUndefined()
    expect(idleCompactCandidate(conv({ localId: undefined as unknown as string }), NOW)).toBeUndefined()
    expect(idleCompactCandidate(conv({ mirror: true }), NOW)).toBeUndefined()
    expect(idleCompactCandidate(conv({ limit: { at: NOW } }), NOW)).toBeUndefined()
    expect(idleCompactCandidate(conv({ items: [{ kind: 'compact', id: 'x', active: false }] }), NOW)).toBeUndefined()
  })

  it('leaves a chat with a running subagent alone', () => {
    const task = { taskId: 't', description: 'd', status: 'running' as const, startedAt: NOW }
    expect(idleCompactCandidate(conv({ tasks: { t: task } }), NOW)).toBeUndefined()
  })

  it('needs a finished turn', () => {
    expect(idleCompactCandidate(conv({ lastTurn: undefined }), NOW)).toBeUndefined()
  })
})

describe('idle compaction marker', () => {
  it('remembers and forgets', () => {
    markIdleCompact('x', 5)
    expect(idleCompactedAt('x')).toBe(5)
    clearIdleCompact('x')
    expect(idleCompactedAt('x')).toBeUndefined()
  })
})

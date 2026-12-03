import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useChatStore } from '@/stores/chat-store'
import { IDLE_COMPACT_TICK_MS, useIdleCompact } from './use-idle-compact'

const NOW = 1_700_000_000_000
const usage = { inputTokens: 100, outputTokens: 10, cacheReadTokens: 299_000, cacheCreationTokens: 900 }
const submit = vi.fn(async () => undefined)
let enabled = true
let listener: ((p: { idleCompact: boolean }) => void) | undefined

function seedIdle(idleMs: number): void {
  useChatStore.setState((s) => ({
    submit,
    convs: {
      ...s.convs,
      c1: {
        ...s.convs['c1']!,
        localId: 'L1',
        status: 'idle',
        lastTurn: { startedAt: NOW - idleMs - 1000, endedAt: NOW - idleMs, usage, exact: true, apiCalls: 1, contextTokens: 300_000 }
      }
    }
  }))
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  submit.mockClear()
  enabled = true
  listener = undefined
  ;(window as unknown as { claudrift: unknown }).claudrift = {
    prefs: {
      get: async () => ({ idleCompact: enabled }),
      onChanged: (cb: (p: { idleCompact: boolean }) => void) => {
        listener = cb
        return () => undefined
      }
    }
  }
  useChatStore.setState({ convs: {}, localToConv: {}, drafts: {}, draftImages: {} })
  useChatStore.getState().createConv({ convId: 'c1', cwd: 'C:\\p' })
})
afterEach(() => {
  vi.useRealTimers()
  delete (window as unknown as { claudrift?: unknown }).claudrift
})

const tick = async (ms = IDLE_COMPACT_TICK_MS): Promise<void> => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

describe('useIdleCompact', () => {
  it('compacts a big chat that is idle inside the window, once per idle period', async () => {
    seedIdle(51 * 60_000)
    renderHook(() => useIdleCompact())
    await tick()
    expect(submit).toHaveBeenCalledTimes(1)
    expect(submit).toHaveBeenCalledWith('c1', '/compact')
    await tick()
    await tick()
    expect(submit).toHaveBeenCalledTimes(1)
  })

  it('is on by default when the preference was never set', async () => {
    ;(window as unknown as { claudrift: { prefs: { get: () => Promise<unknown> } } }).claudrift.prefs.get = async () => ({})
    seedIdle(51 * 60_000)
    renderHook(() => useIdleCompact())
    await tick()
    expect(submit).toHaveBeenCalledTimes(1)
  })

  it('does nothing while the preference is off', async () => {
    enabled = false
    seedIdle(51 * 60_000)
    renderHook(() => useIdleCompact())
    await tick()
    expect(submit).not.toHaveBeenCalled()
  })

  it('follows the preference when it is switched on', async () => {
    enabled = false
    seedIdle(51 * 60_000)
    renderHook(() => useIdleCompact())
    await tick()
    expect(submit).not.toHaveBeenCalled()
    act(() => listener?.({ idleCompact: true }))
    await tick()
    expect(submit).toHaveBeenCalledTimes(1)
  })

  it('waits for the window and ignores chats that are not idle long enough', async () => {
    seedIdle(10 * 60_000)
    renderHook(() => useIdleCompact())
    await tick()
    expect(submit).not.toHaveBeenCalled()
  })
})

import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useChatStore } from '@/stores/chat-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { clearIdleCompact, markIdleCompact } from '../model/idle-compact'
import type { ChatItem, ConvState } from '../model/types'
import { AWAY_MS, RecapCard } from './RecapCard'

let now = 1_700_000_000_000
const items = (n: number): ChatItem[] =>
  Array.from({ length: n }, (_, i): ChatItem => (i % 2 === 0 ? { kind: 'user', id: 'u' + i, text: 'ask ' + i } : { kind: 'assistant', id: 'a' + i, msgId: 'a' + i, parts: [{ kind: 'text', text: 'reply ' + i }], streaming: false }))

function seed(patch: Partial<ConvState>): void {
  useChatStore.setState((s) => ({ convs: { ...s.convs, c1: { ...s.convs['c1']!, ...patch } } }))
}
const awayFor = (ms: number): void => {
  act(() => {
    fireEvent.blur(window)
  })
  now += ms
  act(() => {
    fireEvent.focus(window)
  })
}

beforeEach(() => {
  now = 1_700_000_000_000
  vi.spyOn(Date, 'now').mockImplementation(() => now)
  useChatStore.setState({ convs: {}, localToConv: {}, drafts: {}, draftImages: {} })
  clearIdleCompact('c1')
  useWorkspaceStore.setState({ tabs: [], activeConvId: undefined, cwd: undefined, view: 'chat' })
  useChatStore.getState().createConv({ convId: 'c1', cwd: 'C:\\p' })
})
afterEach(() => vi.restoreAllMocks())

describe('RecapCard', () => {
  it('shows nothing until you come back from a long enough absence', () => {
    seed({ items: items(5) })
    render(<RecapCard convId="c1" />)
    expect(screen.queryByTestId('recap-card')).toBeNull()
    awayFor(AWAY_MS - 1000)
    expect(screen.queryByTestId('recap-card')).toBeNull()
    awayFor(AWAY_MS)
    expect(screen.getByTestId('recap-card')).toBeTruthy()
    expect(screen.getByTestId('recap-ask').textContent).toContain('ask 4')
    expect(screen.getByText(/away 5m/)).toBeTruthy()
  })

  it('stays hidden for a chat with too few messages', () => {
    seed({ items: items(3) })
    render(<RecapCard convId="c1" />)
    awayFor(AWAY_MS * 2)
    expect(screen.queryByTestId('recap-card')).toBeNull()
  })

  it('can be dismissed', () => {
    seed({ items: items(5) })
    render(<RecapCard convId="c1" />)
    awayFor(AWAY_MS)
    fireEvent.click(screen.getByTestId('recap-dismiss'))
    expect(screen.queryByTestId('recap-card')).toBeNull()
  })

  it('hides itself when a turn starts', () => {
    seed({ items: items(5) })
    render(<RecapCard convId="c1" />)
    awayFor(AWAY_MS)
    expect(screen.getByTestId('recap-card')).toBeTruthy()
    act(() => seed({ status: 'running' }))
    expect(screen.queryByTestId('recap-card')).toBeNull()
  })

  it('warns that the cache lapsed after an hour, counting from the last turn', () => {
    const usage = { inputTokens: 1000, outputTokens: 10, cacheReadTokens: 299_000, cacheCreationTokens: 0 }
    seed({
      items: items(5),
      lastResult: { costUsd: 1, durationMs: 1, turns: 1, usage, isError: false, contextWindow: 1_000_000 },
      lastTurn: { startedAt: now - 100, endedAt: now, usage, exact: true, apiCalls: 1 }
    })
    render(<RecapCard convId="c1" />)
    awayFor(65 * 60_000)
    const note = screen.getByTestId('recap-cache')
    expect(note.getAttribute('data-cold')).toBe('true')
    expect(note.textContent).toContain('300k tokens')
  })

  it('says the cache is warm after a short break', () => {
    const usage = { inputTokens: 1000, outputTokens: 10, cacheReadTokens: 299_000, cacheCreationTokens: 0 }
    seed({
      items: items(5),
      lastResult: { costUsd: 1, durationMs: 1, turns: 1, usage, isError: false, contextWindow: 1_000_000 },
      lastTurn: { startedAt: now - 100, endedAt: now, usage, exact: true, apiCalls: 1 }
    })
    render(<RecapCard convId="c1" />)
    awayFor(10 * 60_000)
    expect(screen.getByTestId('recap-cache').getAttribute('data-cold')).toBe('false')
  })

  it('continues in a new chat with the recap as an unsent draft', () => {
    seed({ items: items(5) })
    useWorkspaceStore.setState({ cwd: 'C:\\p', activeConvId: 'c1' })
    render(<RecapCard convId="c1" />)
    awayFor(AWAY_MS)
    fireEvent.click(screen.getByTestId('recap-new-chat'))
    const ws = useWorkspaceStore.getState()
    expect(ws.activeConvId).not.toBe('c1')
    const conv = useChatStore.getState().convs[ws.activeConvId!]!
    expect(conv.cwd).toBe('C:\\p')
    expect(conv.items).toHaveLength(0)
    const draft = useChatStore.getState().drafts[ws.activeConvId!]!
    expect(draft).toContain('Last request: ask 4')
    expect(draft.endsWith('Next: ')).toBe(true)
  })

  it('says when the chat was compacted automatically while away', () => {
    const usage = { inputTokens: 1000, outputTokens: 10, cacheReadTokens: 99_000, cacheCreationTokens: 0 }
    seed({
      items: [...items(5), { kind: 'compact', id: 'k', active: false, preTokens: 412_000, postTokens: 61_000 }],
      lastTurn: { startedAt: now - 100, endedAt: now, usage, exact: true, apiCalls: 1, contextTokens: 100_000 }
    })
    render(<RecapCard convId="c1" />)
    now += 60_000
    markIdleCompact('c1', now)
    awayFor(AWAY_MS)
    const note = screen.getByTestId('recap-compacted')
    expect(note.textContent).toContain('412k → 61.0k')
    expect(note.getAttribute('data-failed')).toBe('false')
  })

  it('does not claim a compaction the user started themselves', () => {
    seed({ items: [...items(5), { kind: 'compact', id: 'k', active: false, preTokens: 412_000, postTokens: 61_000 }] })
    render(<RecapCard convId="c1" />)
    awayFor(AWAY_MS)
    expect(screen.queryByTestId('recap-compacted')).toBeNull()
  })
})

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useChatStore } from '@/stores/chat-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { MEMORY_MIN_CHARS, needsMemory } from '@/features/onboarding/MemorySuggest'
import { DETAILED_COMPACT, freshStartPrompt, summarizeToFreshChat } from '../model/fresh-start'
import type { ChatItem, ConvState } from '../model/types'
import { AWAY_MS, RecapCard, STALE_RESUME_MS } from './RecapCard'
import { finishedKey, TaskDoneCard } from './TaskDoneCard'

let now = 1_700_000_000_000
const items = (n: number): ChatItem[] =>
  Array.from({ length: n }, (_, i): ChatItem =>
    i % 2 === 0
      ? { kind: 'user', id: 'u' + i, text: 'ask ' + i }
      : { kind: 'assistant', id: 'a' + i, msgId: 'a' + i, parts: [{ kind: 'text', text: 'reply ' + i }], streaming: false }
  )
const todos = (statuses: string[]): ConvState['tools'] =>
  ({
    t1: { id: 't1', name: 'TodoWrite', status: 'done', input: { todos: statuses.map((status, i) => ({ content: 'step ' + i, status })) } }
  }) as unknown as ConvState['tools']

function seed(patch: Partial<ConvState>): void {
  useChatStore.setState((s) => ({ convs: { ...s.convs, c1: { ...s.convs['c1']!, ...patch } } }))
}
const conv = (): ConvState => useChatStore.getState().convs['c1']!

const summarize = vi.fn()
const contextInfo = vi.fn()
const submit = vi.fn()

beforeEach(() => {
  now = 1_700_000_000_000
  vi.spyOn(Date, 'now').mockImplementation(() => now)
  summarize.mockReset().mockResolvedValue('**Goal**\n- ship it\n**Still open**\n- tests')
  contextInfo.mockReset().mockResolvedValue(undefined)
  ;(window as unknown as { claudrift: unknown }).claudrift = { history: { summarize, contextInfo } }
  useChatStore.setState({ convs: {}, localToConv: {}, drafts: {}, draftImages: {} })
  useWorkspaceStore.setState({ tabs: [], activeConvId: undefined, cwd: 'C:\\p', view: 'chat' })
  useChatStore.getState().createConv({ convId: 'c1', cwd: 'C:\\p' })
  submit.mockReset().mockResolvedValue(undefined)
  useChatStore.setState({ submit } as unknown as Partial<ReturnType<typeof useChatStore.getState>>)
})
afterEach(() => vi.restoreAllMocks())

describe('detailed compact and fresh start', () => {
  it('the detailed compact is a /compact with keep-everything instructions', () => {
    expect(DETAILED_COMPACT.startsWith('/compact ')).toBe(true)
    expect(DETAILED_COMPACT).toMatch(/still open/)
  })

  it('the fresh-start prompt wraps the summary and leaves room for the next ask', () => {
    const p = freshStartPrompt('  - did X  ')
    expect(p).toContain('<previous-chat-summary>\n- did X\n</previous-chat-summary>')
    expect(p.endsWith('Next: ')).toBe(true)
  })

  it('summarizes, opens a new chat with the summary as its draft (not sent), and closes the old tab', async () => {
    seed({ items: items(5), meta: { ...conv().meta, sessionId: 'S1' } })
    const newTab = vi.fn(() => useWorkspaceStore.setState({ activeConvId: 'c2', tabs: [{ convId: 'c2', cwd: 'C:\\p' }] as never }))
    const closeTab = vi.fn(async () => undefined)
    useWorkspaceStore.setState({ activeConvId: 'c1', tabs: [{ convId: 'c1', cwd: 'C:\\p' }] as never, newTab, closeTab } as never)
    await summarizeToFreshChat('c1')
    expect(summarize).toHaveBeenCalledWith({ sessionId: 'S1', cwd: 'C:\\p', kind: 'handoff' })
    expect(useChatStore.getState().drafts['c2']).toContain('- ship it')
    expect(submit).not.toHaveBeenCalled()
    expect(closeTab).not.toHaveBeenCalled() // the old tab is no longer in the list once the new one replaced it
  })

  it('falls back to a local recap when the model summary fails', async () => {
    summarize.mockRejectedValue(new Error('offline'))
    seed({ items: items(5), meta: { ...conv().meta, sessionId: 'S1' } })
    const newTab = vi.fn(() =>
      useWorkspaceStore.setState({ activeConvId: 'c2', tabs: [{ convId: 'c1', cwd: 'C:\\p' }, { convId: 'c2', cwd: 'C:\\p' }] as never })
    )
    const closeTab = vi.fn(async () => undefined)
    useWorkspaceStore.setState({ activeConvId: 'c1', tabs: [{ convId: 'c1', cwd: 'C:\\p' }] as never, newTab, closeTab } as never)
    await summarizeToFreshChat('c1')
    expect(useChatStore.getState().drafts['c2']).toMatch(/Last request: ask 4/)
    expect(closeTab).toHaveBeenCalledWith('c1')
  })

  it('refuses when there is nothing to summarize', async () => {
    await expect(summarizeToFreshChat('c1')).rejects.toThrow(/Nothing to summarize/)
  })
})

describe('TaskDoneCard', () => {
  const done = { status: 'idle' as const, localId: 'L1', lastTurn: { endedAt: now } as ConvState['lastTurn'] }

  it('keys only an idle, live chat whose task list is all done', () => {
    seed({ ...done, items: items(3), tools: todos(['completed', 'completed']) })
    expect(finishedKey(conv())).toBe(`${now}:2`)
    seed({ tools: todos(['completed', 'in_progress']) })
    expect(finishedKey(conv())).toBe('')
    seed({ tools: todos(['completed']), status: 'running' })
    expect(finishedKey(conv())).toBe('')
    seed({ status: 'idle', localId: undefined })
    expect(finishedKey(conv())).toBe('')
  })

  it('offers Summarize & start fresh and can be dismissed', () => {
    seed({ ...done, items: items(3), tools: todos(['completed', 'completed', 'completed']) })
    render(<TaskDoneCard convId="c1" />)
    expect(screen.getByTestId('task-done-card').textContent).toContain('All 3 tasks done')
    fireEvent.click(screen.getByTestId('task-done-dismiss'))
    expect(screen.queryByTestId('task-done-card')).toBeNull()
  })
})

describe('RecapCard additions', () => {
  const awayFor = (ms: number): void => {
    act(() => void fireEvent.blur(window))
    now += ms
    act(() => void fireEvent.focus(window))
  }

  it('back from away in a live chat: offers a detailed compact', () => {
    seed({ items: items(5), localId: 'L1', meta: { ...conv().meta, sessionId: 'S1' } })
    render(<RecapCard convId="c1" />)
    awayFor(AWAY_MS)
    fireEvent.click(screen.getByTestId('recap-compact'))
    expect(submit).toHaveBeenCalledWith('c1', DETAILED_COMPACT)
    expect(screen.queryByTestId('recap-card')).toBeNull()
    expect(screen.queryByTestId('recap-fresh')).toBeNull()
  })

  it('an old chat opened from history over an hour after its last activity shows the recap without a focus change', async () => {
    contextInfo.mockResolvedValue({ tokens: 5000, lastActivity: now - STALE_RESUME_MS - 60_000 })
    seed({ items: items(5), resumeSessionId: 'S0' })
    render(<RecapCard convId="c1" />)
    await waitFor(() => expect(screen.getByTestId('recap-card')).toBeTruthy())
    expect(screen.getByTestId('recap-card').textContent).toMatch(/Where this chat stands.*last active .*1h.* ago/)
    expect(screen.queryByTestId('recap-compact')).toBeNull() // not live: nothing to compact
    expect(screen.getByTestId('recap-fresh')).toBeTruthy()
  })

  it('a recently active old chat does not show it', async () => {
    contextInfo.mockResolvedValue({ tokens: 5000, lastActivity: now - 10 * 60_000 })
    seed({ items: items(5), resumeSessionId: 'S0' })
    render(<RecapCard convId="c1" />)
    await waitFor(() => expect(contextInfo).toHaveBeenCalled())
    expect(screen.queryByTestId('recap-card')).toBeNull()
  })
})

describe('memory suggestion', () => {
  const snap = (exists: boolean, text = '') => ({ ref: { kind: 'memory', scope: 'project' }, path: 'x', exists, text, hash: null }) as never

  it('suggests a CLAUDE.md when none exists or the ones there are too thin', () => {
    expect(needsMemory([snap(false), snap(false)])).toBe(true)
    expect(needsMemory([snap(true, '# Title'), snap(false)])).toBe(true)
    expect(needsMemory([snap(false), snap(true, 'x'.repeat(MEMORY_MIN_CHARS))])).toBe(false)
  })
})

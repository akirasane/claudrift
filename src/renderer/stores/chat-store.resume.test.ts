import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatItem } from '@/features/chat/model/types'
import { useChatStore } from './chat-store'

const NOW = 1_700_000_000_000
const OLD = NOW - 3 * 3600_000
let start: ReturnType<typeof vi.fn>
let contextInfo: ReturnType<typeof vi.fn>
let summarize: ReturnType<typeof vi.fn>
let prefs: { resumeAsSummary?: boolean }

const oldItems: ChatItem[] = [
  { kind: 'user', id: 'i1', text: 'build the login page' },
  { kind: 'assistant', id: 'i2', msgId: 'm2', parts: [{ kind: 'text', text: 'Login page done.' }], streaming: false }
]
const conv = (): NonNullable<ReturnType<typeof useChatStore.getState>['convs'][string]> => useChatStore.getState().convs['c1']!

beforeEach(() => {
  vi.spyOn(Date, 'now').mockImplementation(() => NOW)
  start = vi.fn(async () => ({ localId: 'L1' }))
  contextInfo = vi.fn(async () => ({ tokens: 300_000, lastActivity: OLD }))
  summarize = vi.fn(async () => '**Done**\n- login page\n**Still open**\n- tests')
  prefs = {}
  ;(globalThis as unknown as { window: { claudrift: unknown } }).window.claudrift = {
    session: { start, send: vi.fn(async () => {}), close: vi.fn(async () => {}) },
    history: { contextInfo, summarize },
    prefs: { get: async () => prefs }
  }
  useChatStore.setState({ convs: {}, localToConv: {}, modes: {}, resumeFull: {}, drafts: {}, draftImages: {}, queues: {}, savers: {} })
  useChatStore.getState().createConv({ convId: 'c1', cwd: 'C:\\p', resumeSessionId: 'old' })
  useChatStore.setState((s) => ({ convs: { ...s.convs, c1: { ...s.convs['c1']!, items: oldItems, seq: 2 } } }))
})
afterEach(() => vi.restoreAllMocks())

describe('resuming a large old chat', () => {
  it('starts fresh from a summary instead of resuming', async () => {
    await useChatStore.getState().submit('c1', 'what is left?')
    expect(contextInfo).toHaveBeenCalledWith({ sessionId: 'old', cwd: 'C:\\p' })
    expect(summarize).toHaveBeenCalledWith({ sessionId: 'old', cwd: 'C:\\p', kind: 'handoff' })
    const args = start.mock.calls[0]![0]
    expect(args).not.toHaveProperty('resumeId')
    expect(args.prompt).toContain('<previous-session-summary>')
    expect(args.prompt).toContain('- login page')
    expect(args.prompt.endsWith('what is left?')).toBe(true)
  })

  it('shows the old messages, then a divider with the summary, then the new message', async () => {
    await useChatStore.getState().submit('c1', 'what is left?')
    const items = conv().items
    expect(items.map((i) => i.kind)).toEqual(['user', 'assistant', 'compact', 'user'])
    expect(items[2]).toMatchObject({ kind: 'compact', active: false, reset: true, preTokens: 300_000 })
    expect((items[2] as { summary: string }).summary).toContain('Still open')
    expect(items[3]).toMatchObject({ kind: 'user', text: 'what is left?' })
  })

  it('forgets the old session id, so a later resume continues the new one', async () => {
    await useChatStore.getState().submit('c1', 'go')
    expect(conv().localId).toBe('L1')
    expect(conv().resumeSessionId).toBeUndefined()
  })

  it('resumes whole when the session is small, recent, or the chat chose to', async () => {
    contextInfo.mockResolvedValueOnce({ tokens: 40_000, lastActivity: OLD })
    await useChatStore.getState().submit('c1', 'a')
    expect(start.mock.calls[0]![0]).toMatchObject({ resumeId: 'old', prompt: 'a' })

    useChatStore.setState((s) => ({ convs: { ...s.convs, c1: { ...s.convs['c1']!, localId: undefined as unknown as string } } }))
    delete (conv() as { localId?: string }).localId
    contextInfo.mockResolvedValueOnce({ tokens: 300_000, lastActivity: NOW - 60_000 })
    await useChatStore.getState().submit('c1', 'b')
    expect(start.mock.calls[1]![0]).toMatchObject({ resumeId: 'old', prompt: 'b' })
    expect(summarize).not.toHaveBeenCalled()
  })

  it('resumes whole when the chat chose to, without even reading the transcript', async () => {
    useChatStore.getState().setResumeFull('c1', true)
    await useChatStore.getState().submit('c1', 'go')
    expect(contextInfo).not.toHaveBeenCalled()
    expect(start.mock.calls[0]![0]).toMatchObject({ resumeId: 'old', prompt: 'go' })
  })

  it('resumes whole when the preference is off', async () => {
    prefs = { resumeAsSummary: false }
    await useChatStore.getState().submit('c1', 'go')
    expect(contextInfo).not.toHaveBeenCalled()
    expect(start.mock.calls[0]![0]).toMatchObject({ resumeId: 'old' })
  })

  it('falls back to a local recap when the model call fails', async () => {
    summarize.mockRejectedValueOnce(new Error('offline'))
    await useChatStore.getState().submit('c1', 'go')
    const args = start.mock.calls[0]![0]
    expect(args).not.toHaveProperty('resumeId')
    expect(args.prompt).toContain('Last request: build the login page')
  })

  it('resumes as usual, leaving no divider behind, when there is nothing to summarize', async () => {
    summarize.mockRejectedValueOnce(new Error('offline'))
    useChatStore.setState((s) => ({ convs: { ...s.convs, c1: { ...s.convs['c1']!, items: [] } } }))
    await useChatStore.getState().submit('c1', 'go')
    expect(start.mock.calls[0]![0]).toMatchObject({ resumeId: 'old', prompt: 'go' })
    expect(conv().items.some((i) => i.kind === 'compact')).toBe(false)
  })

  it('resumes as usual when the transcript cannot be read', async () => {
    contextInfo.mockRejectedValueOnce(new Error('gone'))
    await useChatStore.getState().submit('c1', 'go')
    expect(start.mock.calls[0]![0]).toMatchObject({ resumeId: 'old' })
  })

  it('leaves a new chat alone', async () => {
    useChatStore.getState().createConv({ convId: 'c2', cwd: 'C:\\p' })
    await useChatStore.getState().submit('c2', 'hello')
    expect(contextInfo).not.toHaveBeenCalled()
    expect(start.mock.calls[0]![0]).toMatchObject({ prompt: 'hello' })
  })
})

describe('forking a session', () => {
  it('starts a new session from the parent id with fork set, without summarizing, then clears the fork flag', async () => {
    useChatStore.getState().createConv({ convId: 'f1', cwd: 'C:\\p', resumeSessionId: 'old', forkOf: 'old' })
    await useChatStore.getState().submit('f1', 'try another way')
    expect(contextInfo).not.toHaveBeenCalled()
    expect(start.mock.calls[0]![0]).toMatchObject({ resumeId: 'old', fork: true, prompt: 'try another way' })
    expect(useChatStore.getState().convs['f1']!.forkOf).toBeUndefined()
  })

  it('a normal resume does not fork', async () => {
    await useChatStore.getState().submit('c1', 'go')
    expect(start.mock.calls[0]![0]).not.toHaveProperty('fork')
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useChatStore } from './chat-store'
import { useWorkspaceStore } from './workspace-store'

beforeEach(() => {
  ;(globalThis as unknown as { window: { claudrift: unknown } }).window.claudrift = {
    history: { load: vi.fn(async () => []) }
  }
  useChatStore.setState({ convs: {}, localToConv: {} })
  useWorkspaceStore.setState({ tabs: [], activeConvId: undefined })
})

describe('forkTab', () => {
  it('does nothing until the session has an id', async () => {
    useChatStore.getState().createConv({ convId: 'a', cwd: 'C:\\p' })
    expect(await useWorkspaceStore.getState().forkTab('a')).toBe(false)
    expect(useWorkspaceStore.getState().tabs).toHaveLength(0)
  })

  it('opens a labelled fork tab that branches from the parent id and keeps the parent untouched', async () => {
    useChatStore.getState().createConv({ convId: 'a', cwd: 'C:\\p', resumeSessionId: 'S1' })
    useWorkspaceStore.setState({ tabs: [{ convId: 'a', cwd: 'C:\\p', sessionId: 'S1', title: 'Login', openedAt: 1, lastActiveAt: 1 }] })
    expect(await useWorkspaceStore.getState().forkTab('a')).toBe(true)
    const { tabs, activeConvId } = useWorkspaceStore.getState()
    expect(tabs).toHaveLength(2)
    const fork = tabs.find((t) => t.convId === activeConvId)!
    expect(fork.title).toBe('Fork: Login')
    expect(fork.sessionId).toBeUndefined()
    expect(useChatStore.getState().convs[fork.convId]).toMatchObject({ forkOf: 'S1', resumeSessionId: 'S1' })
    expect(useChatStore.getState().convs['a']!.forkOf).toBeUndefined()
  })
})

describe('editMessage', () => {
  const seed = (): void => {
    useChatStore.getState().createConv({ convId: 'a', cwd: 'C:\\p', resumeSessionId: 'S1' })
    useChatStore.getState().seedFromHistory('a', [
      { t: 'user_message', text: 'first', uuid: 'u1' },
      { t: 'user_message', text: 'second', uuid: 'u2', pastes: ['big'] }
    ])
  }

  it('opens a fork ending before the message, with its text and pastes in the composer', async () => {
    seed()
    const id = useChatStore.getState().convs['a']!.items[1]!.id
    expect(await useWorkspaceStore.getState().editMessage('a', id)).toBe(true)
    const { tabs, activeConvId } = useWorkspaceStore.getState()
    const fork = useChatStore.getState().convs[activeConvId!]!
    expect(tabs.find((t) => t.convId === activeConvId)!.title).toBe('Edit: second')
    expect(fork).toMatchObject({ forkOf: 'S1', resumeSessionId: 'S1', forkAt: 'u2' })
    expect(fork.items.map((i) => i.kind === 'user' && i.text)).toEqual(['first'])
    expect(useChatStore.getState().drafts[activeConvId!]).toBe('second')
    expect(useChatStore.getState().draftPastes[activeConvId!]).toEqual(['big'])
    expect(useChatStore.getState().convs['a']!.items).toHaveLength(2)
  })

  it('starts a fresh chat when editing the first message', async () => {
    seed()
    const id = useChatStore.getState().convs['a']!.items[0]!.id
    await useWorkspaceStore.getState().editMessage('a', id)
    const fork = useChatStore.getState().convs[useWorkspaceStore.getState().activeConvId!]!
    expect(fork.forkOf).toBeUndefined()
    expect(fork.items).toHaveLength(0)
  })
})

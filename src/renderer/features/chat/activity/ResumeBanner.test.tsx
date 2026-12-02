import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useChatStore } from '@/stores/chat-store'
import { CompactDivider } from '../CompactDivider'
import { ResumeBanner } from './ResumeBanner'

const NOW = 1_700_000_000_000
let info: { tokens?: number; lastActivity?: number }
let prefs: { resumeAsSummary?: boolean }

const seed = (patch: Record<string, unknown> = {}): void =>
  useChatStore.setState((s) => ({
    convs: {
      ...s.convs,
      c1: { ...s.convs['c1']!, items: [{ kind: 'user', id: 'i1', text: 'hi' }], ...patch } as never
    }
  }))
const mount = async (): Promise<void> => {
  render(<ResumeBanner convId="c1" />)
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

beforeEach(() => {
  vi.spyOn(Date, 'now').mockImplementation(() => NOW)
  info = { tokens: 412_000, lastActivity: NOW - 3 * 3600_000 }
  prefs = {}
  ;(window as unknown as { claudrift: unknown }).claudrift = {
    prefs: { get: async () => prefs, onChanged: () => () => undefined },
    history: { contextInfo: vi.fn(async () => info) }
  }
  useChatStore.setState({ convs: {}, localToConv: {}, resumeFull: {} })
  useChatStore.getState().createConv({ convId: 'c1', cwd: 'C:\\p', resumeSessionId: 'old' })
})
afterEach(() => {
  vi.restoreAllMocks()
  delete (window as unknown as { claudrift?: unknown }).claudrift
})

describe('ResumeBanner', () => {
  it('says the next message continues from a summary, with the size', async () => {
    seed()
    await mount()
    const b = screen.getByTestId('resume-banner')
    expect(b.getAttribute('data-mode')).toBe('summary')
    expect(b.textContent).toContain('412k tokens')
    expect(b.textContent).toContain('short summary')
  })

  it('switches to resuming everything and back', async () => {
    seed()
    await mount()
    fireEvent.click(screen.getByTestId('resume-banner-toggle'))
    expect(useChatStore.getState().resumeFull['c1']).toBe(true)
    expect(screen.getByTestId('resume-banner').getAttribute('data-mode')).toBe('full')
    expect(screen.getByTestId('resume-banner').textContent).toContain('re-reads about 412k tokens')
    fireEvent.click(screen.getByTestId('resume-banner-toggle'))
    expect(screen.getByTestId('resume-banner').getAttribute('data-mode')).toBe('summary')
  })

  it.each([
    ['a small session', () => (info = { tokens: 30_000, lastActivity: NOW - 9 * 3600_000 })],
    ['a recent session', () => (info = { tokens: 412_000, lastActivity: NOW - 60_000 })],
    ['the preference off', () => (prefs = { resumeAsSummary: false })]
  ])('is hidden for %s', async (_name, arrange) => {
    arrange()
    seed()
    await mount()
    expect(screen.queryByTestId('resume-banner')).toBeNull()
  })

  it('is hidden once the session is live, or before its history has loaded', async () => {
    seed({ localId: 'L1' })
    await mount()
    expect(screen.queryByTestId('resume-banner')).toBeNull()
  })
  it('waits for the history to load', async () => {
    seed({ items: [] })
    await mount()
    expect(screen.queryByTestId('resume-banner')).toBeNull()
  })
})

describe('CompactDivider for a chat continued from a summary', () => {
  it('shows how much smaller it got and the summary on request', () => {
    render(
      <CompactDivider
        item={{ kind: 'compact', id: 'x', active: false, reset: true, preTokens: 412_000, postTokens: 1_100, summary: '**Done**\n- login page' }}
      />
    )
    expect(screen.getByTestId('compact-reset').textContent).toContain('Continuing from a summary of the earlier chat: 412k → ~1.1k tokens')
    expect(screen.getByTestId('compact-reset-summary').textContent).toContain('- login page')
  })
  it('shows progress while the summary is written', () => {
    render(<CompactDivider item={{ kind: 'compact', id: 'x', active: true, reset: true }} />)
    expect(screen.getByText('Summarizing the earlier chat...')).toBeTruthy()
  })
})

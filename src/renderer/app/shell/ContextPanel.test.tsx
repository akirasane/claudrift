import { render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createConvState } from '@/features/chat/model/reducer'
import { ContextPanel } from './ContextPanel'

const breakdown = {
  categories: [
    { id: 'system_prompt', name: 'System prompt', tokens: 2000, kind: 'used' as const },
    { id: 'messages', name: 'Messages', tokens: 48000, kind: 'used' as const },
    { id: 'mcp_tools_deferred', name: 'MCP tools (deferred)', tokens: 50000, kind: 'deferred' as const },
    { id: 'autocompact_buffer', name: 'Autocompact buffer', tokens: 33000, kind: 'buffer' as const },
    { id: 'free_space', name: 'Free space', tokens: 117000, kind: 'free' as const }
  ],
  totalTokens: 50000,
  maxTokens: 200000,
  percentage: 25,
  model: 'claude-test',
  memoryFiles: [{ path: 'C:\\p\\CLAUDE.md', tokens: 1200 }]
}

afterEach(() => {
  delete (window as unknown as { claudrift?: unknown }).claudrift
})

describe('ContextPanel', () => {
  it('asks the live session for its breakdown and lists it, deferred tools as a note', async () => {
    const contextUsage = vi.fn(async () => breakdown)
    ;(window as unknown as { claudrift: unknown }).claudrift = { session: { contextUsage } }
    const conv = { ...createConvState({ convId: 'c1', cwd: 'C:\\p' }), localId: 'L1' }
    render(<ContextPanel conv={conv} used={50000} limit={200000} open onOpenChange={() => {}} />)
    const list = await screen.findByTestId('context-categories')
    expect(contextUsage).toHaveBeenCalledWith('L1')
    expect(within(list).getByText('Messages')).toBeInTheDocument()
    expect(within(list).queryByText('MCP tools (deferred)')).toBeNull()
    expect(list).toHaveTextContent('Plus 50.0k of deferred tool definitions')
    expect(list).toHaveTextContent('CLAUDE.md (1.2k)')
    expect(screen.getByTestId('context-panel')).toHaveTextContent('50.0k of 200k tokens (25%)')
  })

  it('without a live session shows the totals and says why there is no breakdown', () => {
    const conv = createConvState({ convId: 'c1', cwd: 'C:\\p' })
    render(<ContextPanel conv={conv} used={1000} limit={200000} open onOpenChange={() => {}} />)
    expect(screen.getByText(/needs a live session/)).toBeInTheDocument()
    expect(screen.getByTestId('context-stats')).toBeInTheDocument()
  })
})

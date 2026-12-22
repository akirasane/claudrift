import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from '@/components/ui/toaster'
import { useChatStore } from '@/stores/chat-store'
import { onRunInTerminal, resetTerminalBus, type RunInTerminalRequest } from '@/lib/terminal-bus'
import { buildCopyCommand, buildResumeCommand, continueInTerminal } from './continue-in-terminal'

vi.mock('@/components/ui/toaster', async (orig) => {
  const real = await orig<typeof import('@/components/ui/toaster')>()
  return { ...real, toast: Object.assign(vi.fn(), { error: vi.fn(), warning: vi.fn() }) }
})

const CLI = 'C:\\Users\\me\\bin\\claude.exe'

describe('command builders', () => {
  it('quotes the CLI path per shell', () => {
    expect(buildResumeCommand('gitbash', 's1', CLI)).toBe('"C:/Users/me/bin/claude.exe" --resume s1')
    expect(buildResumeCommand('powershell', 's1', CLI)).toBe(`& "${CLI}" --resume s1`)
    expect(buildResumeCommand('cmd', 's1', CLI)).toBe(`"${CLI}" --resume s1`)
  })
  it('copy command cds first, with a separator the shell understands', () => {
    expect(buildCopyCommand('gitbash', 'D:\\p q', 's1')).toBe('cd "D:/p q" && claude --resume s1')
    expect(buildCopyCommand('powershell', 'D:\\p', 's1')).toBe('Set-Location -LiteralPath "D:\\p"; claude --resume s1')
  })
})

describe('continueInTerminal', () => {
  beforeEach(() => {
    vi.mocked(toast.error).mockClear()
    resetTerminalBus()
    useChatStore.setState({ convs: {}, localToConv: {} })
    useChatStore.getState().createConv({ convId: 'c', cwd: 'D:\\proj' })
    ;(window as unknown as { claudrift: unknown }).claudrift = {
      claudeCli: { status: vi.fn(async () => ({ active: { path: CLI, source: 'bundled' } })) }
    }
  })

  it('errors when the session has no id', async () => {
    await continueInTerminal('c')
    expect(toast.error).toHaveBeenCalled()
  })

  it('requests a resume in the session cwd using the active CLI', async () => {
    useChatStore.setState((s) => ({ convs: { ...s.convs, c: { ...s.convs.c!, resumeSessionId: 'abc' } } }))
    const got: RunInTerminalRequest[] = []
    onRunInTerminal((r) => got.push(r))
    await continueInTerminal('c')
    expect(got[0]!.cwd).toBe('D:\\proj')
    expect(got[0]!.commandFor!('powershell')).toBe(`& "${CLI}" --resume abc`)
  })

  it('errors when no CLI is found', async () => {
    useChatStore.setState((s) => ({ convs: { ...s.convs, c: { ...s.convs.c!, resumeSessionId: 'abc' } } }))
    ;(window as unknown as { claudrift: unknown }).claudrift = {
      claudeCli: { status: vi.fn(async () => ({ active: { source: 'bundled' } })) }
    }
    await continueInTerminal('c')
    expect(toast.error).toHaveBeenCalled()
  })
})

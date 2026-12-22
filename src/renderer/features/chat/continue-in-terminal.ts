import type { ShellId } from '@shared/config'
import { toast } from '@/components/ui/toaster'
import { useChatStore } from '@/stores/chat-store'
import { requestRunInTerminal } from '@/lib/terminal-bus'
import { useTerminalStore } from '@/features/terminal/terminal-store'

const isBash = (s: ShellId): boolean => s === 'gitbash' || s === 'wsl'

/** The program part of the command: the detected CLI path quoted for the shell, else bare `claude`. */
function cliInvocation(shell: ShellId, cliPath: string | undefined): string {
  if (!cliPath || shell === 'wsl') return 'claude'
  if (isBash(shell)) return `"${cliPath.replace(/\\/g, '/')}"`
  const q = `"${cliPath}"`
  return shell === 'cmd' ? q : `& ${q}`
}

/** `claude --resume <id>` as typed into `shell` (no cd: the terminal tab already opens in the cwd). */
export function buildResumeCommand(shell: ShellId, sessionId: string, cliPath?: string): string {
  return `${cliInvocation(shell, cliPath)} --resume ${sessionId}`
}

/** cd + resume for an external terminal. PowerShell 5 has no `&&`, so it uses `;`. */
export function buildCopyCommand(shell: ShellId, cwd: string, sessionId: string, cliPath?: string): string {
  const resume = buildResumeCommand(shell, sessionId, cliPath)
  if (shell === 'powershell' || shell === 'pwsh') return `Set-Location -LiteralPath "${cwd}"; ${resume}`
  if (isBash(shell)) return `cd "${cwd.replace(/\\/g, '/')}" && ${resume}`
  return `cd /d "${cwd}" && ${resume}`
}

interface Target {
  sessionId: string
  cwd: string
  cliPath: string | undefined
}

async function resolve(convId: string): Promise<Target | undefined> {
  const c = useChatStore.getState().convs[convId]
  const sessionId = c?.meta.sessionId ?? c?.resumeSessionId
  if (!c || !sessionId) {
    toast.error('Cannot continue in terminal', { description: 'This session has no session ID yet. Send a message first.' })
    return undefined
  }
  let cliPath: string | undefined
  try {
    cliPath = (await window.claudrift.claudeCli.status({})).active.path
  } catch {
    cliPath = undefined
  }
  if (!cliPath) {
    toast.error('Cannot continue in terminal', { description: 'The claude CLI was not found. Check Settings > Claude CLI.' })
    return undefined
  }
  return { sessionId, cwd: c.cwd, cliPath }
}

/** Opens the terminal in the session's cwd with `claude --resume <id>` typed (Enter is left to the user). */
export async function continueInTerminal(convId: string): Promise<void> {
  const t = await resolve(convId)
  if (!t) return
  requestRunInTerminal({
    cwd: t.cwd,
    command: buildResumeCommand('gitbash', t.sessionId, t.cliPath),
    commandFor: (shell) => buildResumeCommand(shell, t.sessionId, t.cliPath)
  })
  toast.warning('Session opened in the terminal', {
    description: 'Press Enter to resume. Do not send messages here while the CLI is using this session.'
  })
}

/** Copies a cd + resume command for the default terminal shell. */
export async function copyResumeCommand(convId: string): Promise<void> {
  const t = await resolve(convId)
  if (!t) return
  const shell = useTerminalStore.getState().defaultShell ?? 'powershell'
  try {
    await navigator.clipboard.writeText(buildCopyCommand(shell, t.cwd, t.sessionId, t.cliPath))
    toast('Resume command copied')
  } catch (err) {
    toast.error('Could not copy', { description: err instanceof Error ? err.message : String(err) })
  }
}

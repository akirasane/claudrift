import { useQuery } from '@tanstack/react-query'
import { BrainCircuit, X } from 'lucide-react'
import * as React from 'react'
import type { ConfigSnapshot } from '@shared/config'
import { Button } from '@/components/ui'
import { useChatStore } from '@/stores/chat-store'

/** Below this much text a CLAUDE.md is too thin to work as a map of the system. */
export const MEMORY_MIN_CHARS = 400
const DISMISSED_KEY = 'claudrift.memorySuggest.dismissed'

export const MEMORY_PROMPT = [
  'Create (or improve, if one exists) a CLAUDE.md at the project root that works as a map of this system, so a future',
  'session can understand it without reading all the code. Read the project first: README, manifest files, entry points',
  'and the main folders. Include:',
  '- what the project does, in two or three sentences',
  '- the stack and key libraries',
  '- a folder map: one line per important folder or file',
  '- entry points and how data flows between the main parts',
  '- exact commands to build, run, test and lint',
  '- conventions and patterns to follow, and gotchas',
  'Keep it under about 150 lines. Link to deeper docs instead of copying them. Keep anything already in the file that is still true.'
].join('\n')

function dismissedFor(cwd: string): boolean {
  try {
    return (JSON.parse(window.localStorage.getItem(DISMISSED_KEY) ?? '[]') as string[]).includes(cwd)
  } catch {
    return false
  }
}

function dismissFor(cwd: string): void {
  try {
    const list = JSON.parse(window.localStorage.getItem(DISMISSED_KEY) ?? '[]') as string[]
    window.localStorage.setItem(DISMISSED_KEY, JSON.stringify([...new Set([...list, cwd])]))
  } catch {
    /* storage unavailable: dismissed for this view only */
  }
}

/** True when neither CLAUDE.md nor .claude/CLAUDE.md holds enough to describe the project. */
export function needsMemory(snaps: (ConfigSnapshot | undefined)[]): boolean {
  return !snaps.some((s) => s?.exists && s.text.trim().length >= MEMORY_MIN_CHARS)
}

/**
 * Empty-chat suggestion: a project without a real CLAUDE.md makes every session re-read the code to find its way.
 * The button fills the composer with a prompt that writes one (not sent, so it can be edited first).
 */
export function MemorySuggest({ convId, cwd }: { convId: string; cwd: string }): React.JSX.Element | null {
  const [hidden, setHidden] = React.useState(() => dismissedFor(cwd))
  const read = (scope: 'project' | 'projectDotClaude') => (): Promise<ConfigSnapshot> =>
    window.claudrift.config.read({ kind: 'memory', scope, cwd })
  const root = useQuery({ queryKey: ['memory-suggest', cwd, 'project'], queryFn: read('project'), retry: false })
  const dot = useQuery({ queryKey: ['memory-suggest', cwd, 'projectDotClaude'], queryFn: read('projectDotClaude'), retry: false })
  if (hidden || root.isLoading || dot.isLoading || root.isError) return null
  if (!needsMemory([root.data, dot.data])) return null
  const thin = !!(root.data?.exists || dot.data?.exists)

  const pick = (): void => {
    useChatStore.getState().setDraft(convId, MEMORY_PROMPT)
    requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message"]')?.focus())
  }

  return (
    <section
      data-testid="memory-suggest"
      aria-label="Project memory"
      className="flex w-full max-w-[560px] items-start gap-3 rounded-md border border-border bg-bg-1 p-3"
    >
      <BrainCircuit size={16} aria-hidden className="mt-0.5 shrink-0 text-fg-2" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <div className="text-base text-fg">{thin ? 'Fill out the project memory' : 'Give Claude a map of this project'}</div>
          <p className="text-sm text-fg-3">
            {thin ? 'CLAUDE.md is nearly empty' : 'There is no CLAUDE.md yet'}, so each session reads code to find its way around. A short
            system map (stack, folders, entry points, commands, conventions) is loaded into every session instead.
          </p>
        </div>
        <div>
          <Button size="sm" data-testid="memory-suggest-create" onClick={pick}>
            {thin ? 'Improve CLAUDE.md' : 'Create CLAUDE.md'}
          </Button>
        </div>
      </div>
      <button
        type="button"
        aria-label="Don't suggest this for this project"
        data-testid="memory-suggest-dismiss"
        onClick={() => {
          dismissFor(cwd)
          setHidden(true)
        }}
        className="grid size-6 shrink-0 place-items-center rounded-xs text-fg-3 hover:bg-bg-2 hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-from"
      >
        <X size={13} aria-hidden />
      </button>
    </section>
  )
}

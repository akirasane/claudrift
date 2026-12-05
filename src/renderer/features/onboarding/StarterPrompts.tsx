import { BookOpen, FlaskConical, GitCompare, ListChecks } from 'lucide-react'
import { useChatStore } from '@/stores/chat-store'

export const STARTERS = [
  {
    title: 'Explain this codebase',
    sub: 'Folders, entry points, data flow',
    icon: BookOpen,
    prompt: 'Explain how this codebase is organized: the main folders, the entry points, and how data flows between them.'
  },
  {
    title: 'Review my uncommitted changes',
    sub: 'Bugs and cleanup before a commit',
    icon: GitCompare,
    prompt: 'Review my uncommitted changes (git diff) for bugs, and list anything I should clean up before committing.'
  },
  {
    title: 'Find and fix a failing test',
    sub: 'Runs the tests first',
    icon: FlaskConical,
    prompt: 'Run the test suite, find any failing tests, and fix the cause.'
  },
  {
    title: 'Plan a feature',
    sub: 'A plan before any code',
    icon: ListChecks,
    prompt: 'Help me plan a new feature before writing any code. Ask me what it should do, then propose a step-by-step plan.'
  }
] as const

/** Empty-chat shortcuts: a click fills the composer (it does not send), so the prompt can be edited first. */
export function StarterPrompts({ convId }: { convId: string }): React.JSX.Element {
  const pick = (prompt: string): void => {
    useChatStore.getState().setDraft(convId, prompt)
    requestAnimationFrame(() => {
      const ta = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message"]')
      if (!ta) return
      ta.focus()
      ta.setSelectionRange(ta.value.length, ta.value.length)
    })
  }
  return (
    <section aria-label="Start with" data-testid="starter-prompts" className="w-full max-w-[560px]">
      <h2 className="mb-2 text-xs font-medium uppercase tracking-wide text-fg-3">Start with</h2>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {STARTERS.map(({ title, sub, icon: Icon, prompt }) => (
          <button
            key={title}
            type="button"
            data-testid="starter-prompt"
            onClick={() => pick(prompt)}
            className="flex items-start gap-2.5 rounded-md border border-border bg-bg-1 p-3 text-left transition-colors duration-fast hover:border-border-strong hover:bg-bg-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-from"
          >
            <Icon size={15} aria-hidden className="mt-0.5 shrink-0 text-fg-2" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-base text-fg">{title}</span>
              <span className="text-sm text-fg-3">{sub}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

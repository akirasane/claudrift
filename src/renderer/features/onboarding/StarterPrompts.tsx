import { useChatStore } from '@/stores/chat-store'

export const STARTERS = [
  {
    title: 'Explain this codebase',
    sub: 'Folders, entry points, data flow',
    prompt: 'Explain how this codebase is organized: the main folders, the entry points, and how data flows between them.'
  },
  {
    title: 'Review my uncommitted changes',
    sub: 'Bugs and cleanup before a commit',
    prompt: 'Review my uncommitted changes (git diff) for bugs, and list anything I should clean up before committing.'
  },
  {
    title: 'Find and fix a failing test',
    sub: 'Runs the tests first',
    prompt: 'Run the test suite, find any failing tests, and fix the cause.'
  },
  {
    title: 'Plan a feature',
    sub: 'A plan before any code',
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
    <>
    <h1 className="ccw-hero w-full max-w-[560px]" aria-label="Build. Review. Ship.">
      <span aria-hidden><span>Build<b>.</b></span></span>
      <span aria-hidden><span className="ccw-outline">Review<b>.</b></span></span>
      <span aria-hidden><span>Ship<b>.</b></span></span>
    </h1>
    <section aria-label="Start with" data-testid="starter-prompts" className="w-full max-w-[560px]">
      <h2 className="m-0 border-b border-border pb-2 text-xs font-medium uppercase text-fg-3">Start with</h2>
      {STARTERS.map(({ title, sub, prompt }) => (
        <button
          key={title}
          type="button"
          data-testid="starter-prompt"
          onClick={() => pick(prompt)}
          className="ccw-row flex min-h-11 w-full flex-wrap items-center justify-between gap-x-4 border-b border-border px-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-from"
        >
          <span className="text-md font-medium text-fg">{title}</span>
          <span className="font-mono text-sm text-fg-3">{sub}</span>
        </button>
      ))}
    </section>
    </>
  )
}

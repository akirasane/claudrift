import { ArrowDown, ArrowUp, X } from 'lucide-react'
import * as React from 'react'

const iconBtn =
  'inline-flex size-6 items-center justify-center rounded-xs text-fg-3 transition-colors duration-fast hover:bg-bg-3 hover:text-fg focus-visible:outline-none focus-visible:shadow-[var(--accent-ring)]'

export interface FindBarProps {
  query: string
  /** 0-based index of the active match. */
  index: number
  count: number
  onQueryChange: (q: string) => void
  onNext: () => void
  onPrev: () => void
  onClose: () => void
}

export function FindBar({ query, index, count, onQueryChange, onNext, onPrev, onClose }: FindBarProps): React.JSX.Element {
  const ref = React.useRef<HTMLInputElement>(null)
  React.useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])
  const label = query.trim() === '' ? '' : count === 0 ? 'No results' : `${index + 1} of ${count}`
  return (
    <div
      role="search"
      aria-label="Find in conversation"
      className="absolute right-4 top-2 z-10 flex items-center gap-1 rounded-sm border border-border-glass bg-glass-strong px-2 py-1 shadow-md backdrop-blur-[var(--blur-glass)]"
    >
      <input
        ref={ref}
        value={query}
        aria-label="Find"
        placeholder="Find in conversation"
        spellCheck={false}
        onChange={(e) => onQueryChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            if (e.shiftKey) onPrev()
            else onNext()
          } else if (e.key === 'Escape') {
            // preventDefault: the composer's global Esc handler skips defaultPrevented, so a running reply is not interrupted.
            e.preventDefault()
            e.stopPropagation()
            onClose()
          }
        }}
        className="h-6 w-48 rounded-xs bg-transparent px-1 text-sm text-fg placeholder:text-fg-muted focus:outline-none"
      />
      <span aria-live="polite" data-testid="find-count" className="min-w-14 text-right text-xs text-fg-3">
        {label}
      </span>
      <button type="button" aria-label="Previous match" className={iconBtn} onClick={onPrev}>
        <ArrowUp size={14} />
      </button>
      <button type="button" aria-label="Next match" className={iconBtn} onClick={onNext}>
        <ArrowDown size={14} />
      </button>
      <button type="button" aria-label="Close find" className={iconBtn} onClick={onClose}>
        <X size={14} />
      </button>
    </div>
  )
}

import { QueryClientContext } from '@tanstack/react-query'
import { useVirtualizer } from '@tanstack/react-virtual'
import { ArrowDown } from 'lucide-react'
import * as React from 'react'
import { cn } from '@/lib/cn'
import { useChatStore } from '@/stores/chat-store'
import { FirstRunCard } from '@/features/onboarding/FirstRunCard'
import { MemorySuggest } from '@/features/onboarding/MemorySuggest'
import { StarterPrompts } from '@/features/onboarding/StarterPrompts'
import { ItemView } from './ItemView'
import { findRows } from './find'
import { selectRows } from './model/selectors'
import type { ChatRow } from './model/tool-groups'
import { ToolGroup } from './tools/ToolGroup'

const GAP = 14
const STICK_PX = 48
const EMPTY: ChatRow[] = []

/**
 * Virtualized stream. Content is max 760 wide with 24px side padding and a 14px gap. Sticks to the bottom while
 * streaming unless the user scrolled up. Only newly appended items get a transform/opacity enter, applied to the
 * inner element (the absolutely positioned virtual row is never animated).
 */
export interface FindState {
  query: string
  /** Index into the matching rows. */
  index: number
  onCount: (n: number) => void
}

export function MessageList({ convId, cwd, find }: { convId: string; cwd?: string; find?: FindState }): React.JSX.Element {
  const items =
    useChatStore((s) => {
      const c = s.convs[convId]
      return c ? selectRows(c) : undefined
    }) ?? EMPTY
  const hasQueryClient = !!React.useContext(QueryClientContext)
  const scrollRef = React.useRef<HTMLDivElement>(null)
  const stick = React.useRef(true)
  // Mirrors `stick` for rendering the "Latest" button (the ref alone does not re-render).
  const [away, setAway] = React.useState(false)
  const seen = React.useRef<Set<string>>(new Set())
  const animated = React.useRef<Set<string>>(new Set())
  const initialized = React.useRef(false)

  for (const it of items) {
    if (!seen.current.has(it.key)) {
      seen.current.add(it.key)
      if (initialized.current) animated.current.add(it.key)
    }
  }
  React.useEffect(() => {
    initialized.current = true
    if (animated.current.size === 0) return
    const t = setTimeout(() => animated.current.clear(), 400)
    return () => clearTimeout(t)
  }, [items])

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 96,
    overscan: 6,
    gap: GAP,
    getItemKey: (i) => items[i]?.key ?? i
  })

  const total = virtualizer.getTotalSize()
  React.useLayoutEffect(() => {
    const el = scrollRef.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [total, items.length])

  // Panels above the composer (recap, todos, banners) shrink this box without a scroll event: keep the bottom in view.
  React.useEffect(() => {
    const el = scrollRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      if (stick.current) el.scrollTop = el.scrollHeight
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const findQuery = find?.query ?? ''
  const matches = React.useMemo(() => findRows(items, findQuery), [items, findQuery])
  const onCount = find?.onCount
  React.useEffect(() => onCount?.(matches.length), [matches.length, onCount])
  const activeRow = matches.length ? matches[((find?.index ?? 0) % matches.length + matches.length) % matches.length] : undefined
  React.useEffect(() => {
    if (activeRow === undefined) return
    stick.current = false
    setAway(true)
    virtualizer.scrollToIndex(activeRow, { align: 'center' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRow, findQuery])

  const toLatest = (): void => {
    const el = scrollRef.current
    if (!el) return
    stick.current = true
    setAway(false)
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }

  // Tabbing into an earlier row must not be undone by the stick-to-bottom layout effect.
  const onFocus = (e: React.FocusEvent<HTMLDivElement>): void => {
    const row = (e.target as HTMLElement).closest('[data-index]')
    const idx = row ? Number(row.getAttribute('data-index')) : NaN
    if (Number.isFinite(idx) && idx < items.length - 1) stick.current = false
  }

  const onScroll = (): void => {
    const el = scrollRef.current
    if (!el) return
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_PX
    setAway(!stick.current)
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onScroll={onScroll}
        onFocus={onFocus}
        style={{ scrollPaddingBlock: '24px 96px' }}
        data-testid="message-list"
        className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
      >
        {items.length === 0 ? (
          <div className="flex min-h-full flex-col items-center px-6 py-4 text-base text-fg-3">
            <div className="my-auto flex w-full flex-col items-center gap-4">
              {hasQueryClient && <FirstRunCard {...(cwd ? { cwd } : {})} />}
              {cwd ? <StarterPrompts convId={convId} /> : <span>Send a message to start the session.</span>}
              {cwd && hasQueryClient && <MemorySuggest convId={convId} cwd={cwd} />}
            </div>
          </div>
        ) : (
          <div
            className="relative mx-auto w-full max-w-[calc(var(--chat-max-w)+48px)] px-6 pb-6 pt-6"
            style={{ height: total + 48, boxSizing: 'border-box' }}
          >
            <div className="relative w-full" style={{ height: total }}>
              {virtualizer.getVirtualItems().map((v) => {
                const item = items[v.index]
                if (!item) return null
                return (
                  <div
                    key={v.key}
                    data-index={v.index}
                    data-testid="message-row"
                    data-find-active={v.index === activeRow ? 'true' : undefined}
                    ref={virtualizer.measureElement}
                    className={cn('absolute left-0 top-0 w-full', matches.includes(v.index) && 'rounded-md', v.index === activeRow && 'outline outline-2 outline-accent-from')}
                    style={{ transform: `translateY(${v.start}px)` }}
                  >
                    <div
                      className={cn(
                        animated.current.has(item.key) && 'ccw-item-in',
                        item.kind === 'item' && 'parentToolUseId' in item.item && item.item.parentToolUseId && 'pl-4'
                      )}
                    >
                      {item.kind === 'group' ? (
                        <ToolGroup convId={convId} groupKey={item.key} items={item.items} />
                      ) : (
                        <ItemView convId={convId} item={item.item} />
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
      {away && items.length > 0 && (
        <button
          type="button"
          data-testid="jump-latest"
          onClick={toLatest}
          className="ccw-fade-in absolute bottom-3 left-1/2 flex h-7 -translate-x-1/2 items-center gap-1.5 rounded-full border border-border-strong bg-bg-2 px-3 text-sm text-fg-2 shadow-md transition-colors duration-fast hover:bg-bg-3 hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-from"
        >
          <ArrowDown size={13} aria-hidden /> Latest
        </button>
      )}
    </div>
  )
}

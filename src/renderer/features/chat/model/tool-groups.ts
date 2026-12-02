import type { ChatItem, ToolCallView } from './types'

export type ToolItem = Extract<ChatItem, { kind: 'tool' }>

/** One line of the stream: a chat item, or a run of tool calls folded into one row. */
export type ChatRow =
  | { kind: 'item'; key: string; item: ChatItem }
  | { kind: 'group'; key: string; items: ToolItem[] }

/**
 * Folds runs of consecutive tool calls into one row each. A call stays on its own row when `standalone` says so (a
 * subagent, a question to the user): those are things the reader should not have to open a fold to find. A group is
 * keyed by its first call, which never changes while the group grows, so its open / shut state survives.
 */
export function groupRows(items: readonly ChatItem[], tools: Record<string, ToolCallView>, standalone: (name: string) => boolean): ChatRow[] {
  const rows: ChatRow[] = []
  let run: ToolItem[] = []
  const flush = (): void => {
    if (run.length === 0) return
    rows.push({ kind: 'group', key: `group:${run[0]!.id}`, items: run })
    run = []
  }
  for (const item of items) {
    if (item.kind === 'tool') {
      const name = tools[item.toolUseId]?.name
      if (name !== undefined && standalone(name)) {
        flush()
        rows.push({ kind: 'item', key: item.id, item })
      } else run.push(item)
      continue
    }
    flush()
    rows.push({ kind: 'item', key: item.id, item })
  }
  flush()
  return rows
}

const sameRow = (a: ChatRow, b: ChatRow): boolean => {
  if (a.kind !== b.kind || a.key !== b.key) return false
  if (a.kind === 'item' && b.kind === 'item') return a.item === b.item
  if (a.kind === 'group' && b.kind === 'group') return a.items.length === b.items.length && a.items.every((it, i) => it === b.items[i])
  return false
}

/** Reuses the previous row object wherever nothing changed, so memoized rows do not re-render. */
export function reuseRows(prev: readonly ChatRow[] | undefined, next: ChatRow[]): ChatRow[] {
  if (!prev) return next
  const byKey = new Map(prev.map((r) => [r.key, r]))
  let allSame = prev.length === next.length
  const out = next.map((r, i) => {
    const old = byKey.get(r.key)
    const keep = old && sameRow(old, r) ? old : r
    if (keep !== prev[i]) allSame = false
    return keep
  })
  return allSame ? (prev as ChatRow[]) : out
}

import type { ChatRow } from './model/tool-groups'

/** Searchable text of one row. Tool cards, diffs and thinking blocks are not searched. */
export function rowText(row: ChatRow): string {
  if (row.kind === 'group') return ''
  const it = row.item
  switch (it.kind) {
    case 'user':
      return [it.text, ...(it.pastes ?? [])].join('\n')
    case 'assistant':
      return it.parts.map((p) => (p.kind === 'text' ? p.text : '')).join('\n')
    case 'error':
      return it.message
    case 'compact':
      return it.summary ?? ''
    default:
      return ''
  }
}

/** Indices of the rows containing `query` (case-insensitive). */
export function findRows(rows: readonly ChatRow[], query: string): number[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const out: number[] = []
  rows.forEach((r, i) => {
    if (rowText(r).toLowerCase().includes(q)) out.push(i)
  })
  return out
}

import { describe, expect, it } from 'vitest'
import { groupRows, reuseRows } from './tool-groups'
import type { ChatItem, ToolCallView } from './types'

const user = (id: string): ChatItem => ({ kind: 'user', id, text: id })
const asst = (id: string): ChatItem => ({ kind: 'assistant', id, msgId: id, parts: [{ kind: 'text', text: id }], streaming: false })
const tool = (id: string): ChatItem => ({ kind: 'tool', id: 'i-' + id, toolUseId: id })
const view = (id: string, name: string): ToolCallView => ({ toolUseId: id, name, input: {}, status: 'done' })
const standalone = (n: string): boolean => n === 'Agent' || n === 'AskUserQuestion'

describe('groupRows', () => {
  const tools = { a: view('a', 'Read'), b: view('b', 'Grep'), c: view('c', 'Edit'), ag: view('ag', 'Agent'), q: view('q', 'AskUserQuestion') }

  it('folds consecutive calls into one group, even a single call', () => {
    const rows = groupRows([user('u'), tool('a'), tool('b'), asst('x'), tool('c')], tools, standalone)
    expect(rows.map((r) => r.kind)).toEqual(['item', 'group', 'item', 'group'])
    const g1 = rows[1]!
    const g2 = rows[3]!
    expect(g1.kind === 'group' && g1.items.map((i) => (i.kind === 'tool' ? i.toolUseId : i.id))).toEqual(['a', 'b'])
    expect(g2.kind === 'group' && g2.items.map((i) => (i.kind === 'tool' ? i.toolUseId : i.id))).toEqual(['c'])
  })

  it('folds thinking-only messages between calls into the group', () => {
    const think = (id: string): ChatItem => ({ kind: 'assistant', id, msgId: id, parts: [{ kind: 'thinking', text: 't' }], streaming: false })
    const rows = groupRows([think('t0'), tool('a'), think('t1'), tool('b'), asst('x'), think('t2')], tools, standalone)
    expect(rows.map((r) => r.kind)).toEqual(['group', 'item', 'item'])
    const g = rows[0]!
    expect(g.kind === 'group' && g.items.map((i) => i.id)).toEqual(['t0', 'i-a', 't1', 'i-b'])
  })

  it('keys a group by its first call, so the key survives growth', () => {
    const before = groupRows([tool('a')], tools, standalone)[0]!
    const after = groupRows([tool('a'), tool('b')], tools, standalone)[0]!
    expect(after.key).toBe(before.key)
  })

  it('keeps subagents and questions on their own row and splits the run around them', () => {
    const rows = groupRows([tool('a'), tool('ag'), tool('b'), tool('q'), tool('c')], tools, standalone)
    expect(rows.map((r) => r.kind)).toEqual(['group', 'item', 'group', 'item', 'group'])
  })

  it('groups a call it knows nothing about', () => {
    expect(groupRows([tool('zz')], tools, standalone).map((r) => r.kind)).toEqual(['group'])
  })

  it('has no rows for no items', () => {
    expect(groupRows([], tools, standalone)).toEqual([])
  })
})

describe('reuseRows', () => {
  const tools = { a: view('a', 'Read'), b: view('b', 'Read') }
  const items = [user('u'), tool('a'), asst('x')]

  it('returns the previous array when nothing changed', () => {
    const first = groupRows(items, tools, standalone)
    expect(reuseRows(first, groupRows(items, tools, standalone))).toBe(first)
  })

  it('keeps the rows that did not change when another one did', () => {
    const first = groupRows(items, tools, standalone)
    const next = reuseRows(first, groupRows([...items, tool('b')], tools, standalone))
    expect(next).not.toBe(first)
    expect(next[0]).toBe(first[0])
    expect(next[1]).toBe(first[1])
    expect(next).toHaveLength(4)
  })

  it('replaces a group that grew', () => {
    const first = groupRows([tool('a')], tools, standalone)
    const next = reuseRows(first, groupRows([tool('a'), tool('b')], tools, standalone))
    const grown = next[0]!
    expect(grown).not.toBe(first[0])
    expect(grown.kind === 'group' && grown.items).toHaveLength(2)
  })
})

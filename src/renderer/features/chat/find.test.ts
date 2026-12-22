import { describe, expect, it } from 'vitest'
import { findRows } from './find'
import type { ChatRow } from './model/tool-groups'

const user = (id: string, text: string): ChatRow => ({ kind: 'item', key: id, item: { kind: 'user', id, text } })
const asst = (id: string, text: string): ChatRow => ({
  kind: 'item',
  key: id,
  item: { kind: 'assistant', id, msgId: id, streaming: false, parts: [{ kind: 'thinking', text: 'secret' }, { kind: 'text', text }] }
})

describe('findRows', () => {
  const rows = [user('a', 'Hello World'), asst('b', 'the world is big'), asst('c', 'nothing'), { kind: 'group', key: 'g', items: [] } as ChatRow]
  it('matches case-insensitively across rows', () => expect(findRows(rows, 'WORLD')).toEqual([0, 1]))
  it('ignores empty query and thinking text', () => {
    expect(findRows(rows, '  ')).toEqual([])
    expect(findRows(rows, 'secret')).toEqual([])
  })
})

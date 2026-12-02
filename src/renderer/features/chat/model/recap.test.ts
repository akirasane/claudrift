import { describe, expect, it } from 'vitest'
import { buildRecap, cacheNote, clip, plainText, recapPrompt } from './recap'
import type { ChatItem, ConvState, ToolCallView } from './types'

function conv(items: ChatItem[], tools: ToolCallView[] = [], extra: Partial<ConvState> = {}): ConvState {
  return {
    convId: 'c',
    cwd: 'C:\\p',
    items,
    tools: Object.fromEntries(tools.map((t) => [t.toolUseId, t])),
    pending: [],
    meta: { tools: [], mcp: [], slashCommands: [] },
    status: 'idle',
    tasks: {},
    session: { workMs: 0, apiMs: 0, turns: 0 },
    seq: 0,
    ...extra
  }
}
const user = (id: string, text: string): ChatItem => ({ kind: 'user', id, text })
const asst = (id: string, text: string, parent?: string): ChatItem => ({
  kind: 'assistant',
  id,
  msgId: id,
  parts: [{ kind: 'text', text }],
  streaming: false,
  ...(parent ? { parentToolUseId: parent } : {})
})
const tool = (id: string, name: string, input: unknown, status: ToolCallView['status'] = 'done'): ToolCallView => ({
  toolUseId: id,
  name,
  input,
  status
})

describe('buildRecap', () => {
  it('is undefined for an empty chat', () => {
    expect(buildRecap(conv([]))).toBeUndefined()
  })

  it('keeps the first and the latest ask, one line each', () => {
    const r = buildRecap(conv([user('1', 'build the\n  login page'), asst('2', 'done'), user('3', 'now add tests')]))!
    expect(r.started).toBe('build the login page')
    expect(r.lastAsk).toBe('now add tests')
    expect(r.userMessages).toBe(2)
  })

  it('omits "started" when there is only one ask', () => {
    expect(buildRecap(conv([user('1', 'hi'), asst('2', 'hello')]))!.started).toBeUndefined()
  })

  it('ends the reply at its conclusion and strips markdown', () => {
    const long = 'First sentence here. '.repeat(20) + '**Final answer:** the `bug` is fixed.'
    const r = buildRecap(conv([user('1', 'fix it'), asst('2', long)]))!
    expect(r.lastReply!.length).toBeLessThanOrEqual(260)
    expect(r.lastReply!.endsWith('Final answer: the bug is fixed.')).toBe(true)
  })

  it('ignores subagent text and replies that come before the latest ask', () => {
    const c = conv([user('1', 'a'), asst('2', 'sub text', 'toolu_agent'), asst('3', 'main text'), asst('4', 'sub again', 'toolu_agent')])
    expect(buildRecap(c)!.lastReply).toBe('main text')
    expect(buildRecap(conv([user('1', 'a'), asst('2', 'old'), user('3', 'b')]))!.lastReply).toBeUndefined()
  })

  it('lists edited files, newest first, once each, skipping failed and subagent edits', () => {
    const r = buildRecap(
      conv(
        [user('1', 'go')],
        [
          tool('t1', 'Edit', { file_path: 'C:\\p\\src\\a.ts' }),
          tool('t2', 'Write', { file_path: '/p/src/b.ts' }),
          tool('t3', 'Edit', { file_path: 'C:\\p\\src\\a.ts' }),
          tool('t4', 'Edit', { file_path: '/p/c.ts' }, 'error'),
          { ...tool('t5', 'Edit', { file_path: '/p/d.ts' }), parentToolUseId: 'x' },
          tool('t6', 'Read', { file_path: '/p/e.ts' })
        ]
      )
    )!
    expect(r.files).toEqual(['a.ts', 'b.ts'])
    expect(r.moreFiles).toBe(0)
  })

  it('caps the file list and counts the rest', () => {
    const tools = ['a', 'b', 'c', 'd', 'e', 'f'].map((n, i) => tool('t' + i, 'Write', { file_path: '/p/' + n + '.ts' }))
    const r = buildRecap(conv([user('1', 'go')], tools), 4)!
    expect(r.files).toHaveLength(4)
    expect(r.moreFiles).toBe(2)
  })

  it('reports todo progress with the current or next task', () => {
    const todos = tool('t1', 'TodoWrite', {
      todos: [
        { content: 'Write', status: 'completed', activeForm: 'Writing' },
        { content: 'Test', status: 'in_progress', activeForm: 'Testing' },
        { content: 'Ship', status: 'pending', activeForm: 'Shipping' }
      ]
    })
    expect(buildRecap(conv([user('1', 'go')], [todos]))!.todos).toEqual({ done: 1, total: 3, current: 'Testing', next: 'Ship' })
  })

  it('flags a tool waiting for approval', () => {
    const r = buildRecap(conv([user('1', 'go')], [], { pending: [{ reqId: 'r', toolName: 'Bash', input: {} }] }))!
    expect(r.waitingOn).toBe('Bash')
  })
})

describe('cacheNote', () => {
  it('stays quiet for a small context', () => {
    expect(cacheNote(2 * 3600_000, 20_000)).toBeUndefined()
    expect(cacheNote(2 * 3600_000, undefined)).toBeUndefined()
  })
  it('is warm before the hour and cold after', () => {
    expect(cacheNote(10 * 60_000, 300_000)).toMatchObject({ cold: false, contextTokens: 300_000 })
    expect(cacheNote(56 * 60_000, 300_000)!.cold).toBe(true)
    expect(cacheNote(3 * 3600_000, 300_000)!.cold).toBe(true)
  })
})

describe('text helpers', () => {
  it('clip collapses whitespace and adds an ellipsis', () => {
    expect(clip('a   b\n c', 20)).toBe('a b c')
    expect(clip('abcdefghij', 5)).toBe('abcd…')
  })
  it('plainText drops fences, headings, bullets, emphasis and link targets', () => {
    expect(plainText('# T\n- **bold** [link](http://x)\n```js\ncode\n```\nend').replace(/\s+/g, ' ').trim()).toBe('T bold link end')
  })
})

describe('recapPrompt', () => {
  it('carries the recap as an unsent draft that ends where the user types', () => {
    const r = buildRecap(
      conv(
        [user('1', 'build the login page'), asst('2', 'Login page is done.'), user('3', 'now add tests')],
        [tool('t1', 'Write', { file_path: '/p/login.ts' })]
      )
    )!
    const text = recapPrompt(r)
    expect(text).toContain('Started with: build the login page')
    expect(text).toContain('Last request: now add tests')
    expect(text).toContain('Files edited: login.ts')
    expect(text.endsWith('\n\nNext: ')).toBe(true)
  })

  it('leaves out what is missing', () => {
    const text = recapPrompt(buildRecap(conv([user('1', 'hi')]))!)
    expect(text).not.toContain('Started with')
    expect(text).not.toContain('Tasks')
    expect(text).not.toContain('Files edited')
  })
})

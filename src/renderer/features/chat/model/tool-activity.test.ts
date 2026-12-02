import { describe, expect, it } from 'vitest'
import { summarizeActivity } from './tool-activity'
import type { ToolCallView } from './types'

let n = 0
const call = (name: string, input: unknown = {}, status: ToolCallView['status'] = 'done'): ToolCallView => ({
  toolUseId: 't' + ++n,
  name,
  input,
  status
})
const read = (p: string): ToolCallView => call('Read', { file_path: p })

describe('summarizeActivity', () => {
  it('names a reading group by files and searches', () => {
    const s = summarizeActivity([read('/a.ts'), read('/b.ts'), call('Grep', { pattern: 'x' }), call('Glob', { pattern: '*.ts' })])
    expect(s.text).toBe('Explored 2 files, 2 searches')
    expect(s.mode).toBe('explore')
  })

  it('counts a file once however many times it was read', () => {
    expect(summarizeActivity([read('/a.ts'), read('/a.ts'), read('/a.ts')]).text).toBe('Explored 1 file')
  })

  it('names a group by its edits, with the rest after the dot', () => {
    const s = summarizeActivity([
      read('/a.ts'),
      read('/b.ts'),
      call('Edit', { file_path: '/a.ts' }),
      call('Edit', { file_path: '/a.ts' }),
      call('Write', { file_path: '/c.ts' }),
      call('Bash', { command: 'npm test' })
    ])
    expect(s.text).toBe('Edited 2 files · 2 reads, 1 command')
    expect(s.mode).toBe('edit')
  })

  it('ranks running a command over reading', () => {
    const s = summarizeActivity([read('/a.ts'), call('Bash', { command: 'ls' }), call('Bash', { command: 'pwd' })])
    expect(s.text).toBe('Ran 2 commands · 1 read')
  })

  it('names other tools, including MCP ones', () => {
    expect(summarizeActivity([call('mcp__github__list_prs'), call('mcp__github__get_pr'), read('/a.ts')]).text).toBe('Used 2 tools · 1 read')
  })

  it('counts web fetches, web searches and skills as exploring', () => {
    const s = summarizeActivity([call('WebFetch'), call('WebSearch'), call('WebSearch'), call('Skill')])
    expect(s.text).toBe('Explored 1 page, 2 web searches, 1 skill')
  })

  it('does not count a command follow-up as a command', () => {
    expect(summarizeActivity([call('Bash', { command: 'dev' }), call('BashOutput'), call('KillShell')]).text).toBe('Ran 1 command')
  })

  it('calls a group of only task-list updates what it is', () => {
    expect(summarizeActivity([call('TodoWrite'), call('TaskUpdate')]).text).toBe('Updated tasks')
  })

  it('lets reading name the group over task-list updates', () => {
    expect(summarizeActivity([call('TodoWrite'), read('/a.ts')]).text).toBe('Explored 1 file')
  })

  it('reports failures, the running step and a call waiting for approval', () => {
    const running = call('Read', { file_path: '/slow.ts' }, 'running')
    const waiting = call('Bash', { command: 'rm x' }, 'needs_approval')
    const s = summarizeActivity([call('Grep', { pattern: 'a' }, 'error'), call('Grep', { pattern: 'b' }, 'error'), running, waiting])
    expect(s.failed).toBe(2)
    expect(s.running).toBe(running)
    expect(s.waiting).toBe(waiting)
    expect(s.total).toBe(4)
  })

  it('has something to say about a group it cannot classify', () => {
    expect(summarizeActivity([call('BashOutput')]).text).toBe('Used 1 tool')
  })
})

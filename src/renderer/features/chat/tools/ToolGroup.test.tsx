import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useChatStore } from '@/stores/chat-store'
import type { ToolItem } from '../model/tool-groups'
import type { ToolCallView } from '../model/types'
import { ToolGroup, useToolGroupStore } from './ToolGroup'
import { resetToolCardPrefsForTest } from './tool-card-prefs'

const tv = (id: string, name: string, input: unknown, status: ToolCallView['status'] = 'done'): ToolCallView => ({
  toolUseId: id,
  name,
  input,
  status
})
const items = (...ids: string[]): ToolItem[] => ids.map((id) => ({ kind: 'tool', id: 'i-' + id, toolUseId: id }))

function seed(list: ToolCallView[]): void {
  useChatStore.setState((s) => ({
    convs: { ...s.convs, c1: { ...s.convs['c1']!, tools: Object.fromEntries(list.map((t) => [t.toolUseId, t])) } }
  }))
}
const mount = (...ids: string[]): ReturnType<typeof render> => render(<ToolGroup convId="c1" groupKey="group:i-a" items={items(...ids)} />)

beforeEach(() => {
  resetToolCardPrefsForTest(false)
  useToolGroupStore.setState({ touched: {} })
  useChatStore.setState({ convs: {}, localToConv: {}, drafts: {}, draftImages: {} })
  useChatStore.getState().createConv({ convId: 'c1', cwd: 'C:\\p' })
})

describe('ToolGroup', () => {
  it('is one line until opened', () => {
    seed([tv('a', 'Read', { file_path: '/a.ts' }), tv('b', 'Read', { file_path: '/b.ts' }), tv('c', 'Grep', { pattern: 'x' })])
    mount('a', 'b', 'c')
    expect(screen.getByTestId('tool-group-label').textContent).toBe('Explored 2 files, 1 search')
    expect(screen.getByTestId('tool-group').getAttribute('data-open')).toBe('false')
    expect(screen.queryAllByTestId('tool-card')).toHaveLength(0)
  })

  it('unfolds into one card per call and folds again', () => {
    seed([tv('a', 'Read', { file_path: '/a.ts' }), tv('b', 'Read', { file_path: '/b.ts' })])
    mount('a', 'b')
    fireEvent.click(screen.getByTestId('tool-group-toggle'))
    expect(screen.getAllByTestId('tool-card')).toHaveLength(2)
    expect(screen.getByTestId('tool-group-toggle').getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(screen.getByTestId('tool-group-toggle'))
    expect(screen.queryAllByTestId('tool-card')).toHaveLength(0)
  })

  it('remembers it was opened when the row unmounts and comes back', () => {
    seed([tv('a', 'Read', { file_path: '/a.ts' })])
    const first = mount('a')
    fireEvent.click(screen.getByTestId('tool-group-toggle'))
    first.unmount()
    mount('a')
    expect(screen.getAllByTestId('tool-card')).toHaveLength(1)
  })

  it('starts unfolded when tool cards are set to expand by default, unless you shut it', () => {
    resetToolCardPrefsForTest(true)
    seed([tv('a', 'Read', { file_path: '/a.ts' })])
    mount('a')
    expect(screen.getByTestId('tool-group').getAttribute('data-open')).toBe('true')
    fireEvent.click(screen.getByTestId('tool-group-toggle'))
    expect(screen.getByTestId('tool-group').getAttribute('data-open')).toBe('false')
  })

  it('shows the step that is running while folded, and settles when it ends', () => {
    seed([tv('a', 'Read', { file_path: '/a.ts' }), tv('b', 'Read', { file_path: '/src/slow.ts' }, 'running')])
    mount('a', 'b')
    const group = screen.getByTestId('tool-group')
    expect(group.getAttribute('data-running')).toBe('true')
    expect(screen.getByTestId('tool-group-live').textContent).toBe('/src/slow.ts')
    act(() => seed([tv('a', 'Read', { file_path: '/a.ts' }), tv('b', 'Read', { file_path: '/src/slow.ts' })]))
    expect(group.getAttribute('data-running')).toBe('false')
    expect(screen.queryByTestId('tool-group-live')).toBeNull()
  })

  it('grows its label as calls arrive', () => {
    seed([tv('a', 'Read', { file_path: '/a.ts' })])
    const { rerender } = mount('a')
    expect(screen.getByTestId('tool-group-label').textContent).toBe('Explored 1 file')
    act(() => seed([tv('a', 'Read', { file_path: '/a.ts' }), tv('b', 'Bash', { command: 'ls' })]))
    rerender(<ToolGroup convId="c1" groupKey="group:i-a" items={items('a', 'b')} />)
    expect(screen.getByTestId('tool-group-label').textContent).toBe('Ran 1 command · 1 read')
  })

  it('flags failures and a call waiting for approval without opening', () => {
    seed([tv('a', 'Bash', { command: 'x' }, 'error'), tv('b', 'Bash', { command: 'rm y' }, 'needs_approval')])
    mount('a', 'b')
    expect(screen.getByTestId('tool-group-failed').textContent).toBe('1 failed')
    expect(screen.getByTestId('tool-group-waiting').textContent).toBe('needs approval')
    expect(screen.getByTestId('tool-group').getAttribute('data-open')).toBe('false')
  })
})

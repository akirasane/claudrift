import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import type { SessionEvent } from '@shared/events'
import { useChatStore } from '@/stores/chat-store'
import { useEditPanelStore } from './live-edit'
import { LiveEditPanel, LiveEditTab } from './LiveEditPanel'

const edit = (id: string, file: string): SessionEvent =>
  ({ t: 'tool_use', toolUseId: id, name: 'Edit', input: { file_path: file, old_string: 'a', new_string: 'b' } }) as SessionEvent

const res = (id: string): SessionEvent => ({ t: 'tool_result', toolUseId: id, content: 'ok', isError: false }) as SessionEvent

beforeEach(() => {
  useEditPanelStore.setState({ open: {}, pinned: {}, picked: {} })
  useChatStore.setState({ convs: {}, localToConv: {}, drafts: {}, draftImages: {} })
  useChatStore.getState().createConv({ convId: 'c1', cwd: 'C:\p' })
})

describe('LiveEditPanel', () => {
  it('stays shut for edits loaded from history, and the tab reopens it with the history', () => {
    render(
      <>
        <LiveEditTab convId="c1" />
        <LiveEditPanel convId="c1" />
      </>
    )
    act(() => useChatStore.getState().seedFromHistory('c1', [edit('t1', 'a.ts'), res('t1'), edit('t2', 'b.ts'), res('t2')]))
    expect(screen.getByTestId('live-edit-panel').getAttribute('data-open')).toBe('false')
    fireEvent.click(screen.getByTestId('live-edit-tab'))
    expect(screen.getByTestId('live-edit-panel').getAttribute('data-open')).toBe('true')
    fireEvent.click(screen.getByTestId('live-edit-history'))
    expect(screen.getAllByTestId('live-edit-entry').map((e) => e.textContent)).toEqual(['b.ts+1-1', 'a.ts+1-1'])
    fireEvent.click(screen.getAllByTestId('live-edit-entry')[1]!)
    expect(screen.getByTestId('live-edit-panel').textContent).toContain('a.ts')
  })
})

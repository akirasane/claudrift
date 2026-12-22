import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { FindBar } from './FindBar'

describe('FindBar', () => {
  const setup = () => {
    const p = { onQueryChange: vi.fn(), onNext: vi.fn(), onPrev: vi.fn(), onClose: vi.fn() }
    render(<FindBar query="x" index={1} count={3} {...p} />)
    return p
  }
  it('shows the count and navigates with Enter / Shift+Enter', () => {
    const p = setup()
    expect(screen.getByTestId('find-count').textContent).toBe('2 of 3')
    const input = screen.getByLabelText('Find')
    fireEvent.keyDown(input, { key: 'Enter' })
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true })
    expect(p.onNext).toHaveBeenCalledTimes(1)
    expect(p.onPrev).toHaveBeenCalledTimes(1)
  })
  it('Esc closes and is default-prevented so a running reply is not interrupted', () => {
    const p = setup()
    const notPrevented = fireEvent.keyDown(screen.getByLabelText('Find'), { key: 'Escape' })
    expect(p.onClose).toHaveBeenCalled()
    expect(notPrevented).toBe(false)
  })
})

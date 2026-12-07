import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { Welcome, WELCOME_SEEN_KEY } from './Welcome'

describe('Welcome', () => {
  beforeEach(() => window.localStorage.clear())

  it('shows once, then stays hidden', () => {
    const first = render(<Welcome />)
    fireEvent.click(screen.getByRole('button', { name: 'Get started' }))
    expect(screen.queryByTestId('welcome')).toBeNull()
    expect(window.localStorage.getItem(WELCOME_SEEN_KEY)).toBe('1')
    first.unmount()
    render(<Welcome />)
    expect(screen.queryByTestId('welcome')).toBeNull()
  })
})

import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { UserMessage } from './UserMessage'

describe('UserMessage', () => {
  it('renders attached images and text', () => {
    render(<UserMessage text="what is this" images={[{ mediaType: 'image/png', data: 'AAAA' }]} />)
    const img = screen.getByAltText('Attached image 1') as HTMLImageElement
    expect(img.src).toBe('data:image/png;base64,AAAA')
    expect(screen.getByText('what is this')).toBeTruthy()
  })
  it('renders an image-only message without an empty paragraph', () => {
    const { container } = render(<UserMessage text="" images={[{ mediaType: 'image/png', data: 'AAAA' }]} />)
    expect(container.querySelector('p')).toBeNull()
  })
})

describe('UserMessage pasted text', () => {
  it('shows a card and opens the full text in a modal', async () => {
    const { fireEvent } = await import('@testing-library/react')
    render(<UserMessage text="see log" pastes={['line1\nline2\nline3']} />)
    expect(screen.queryByText(/line3/, { selector: 'pre' })).toBeNull()
    fireEvent.click(screen.getByTestId('pasted-text-card').querySelector('button')!)
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(document.querySelector('pre')?.textContent).toBe('line1\nline2\nline3')
  })
})

import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { useChatStore } from '@/stores/chat-store'
import { ChatView } from './ChatView'
import { eventFixtures } from './model/fixtures'

const target = { convId: 's1', cwd: 'C:\\fixture\\proj' }
type Cb = (entries: unknown[]) => void
const observers: { cb: Cb; els: Set<Element> }[] = []

/** Fire every ResizeObserver that watches `el`, the way the browser would after a layout change. */
function resize(el: HTMLElement): void {
  const entry = { target: el, contentRect: el.getBoundingClientRect(), borderBoxSize: [{ inlineSize: 800, blockSize: 600 }] }
  for (const o of observers) if (o.els.has(el)) o.cb([entry])
}

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 600 })
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 800 })
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 60 })
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 800 })
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, get: () => 2000 })
  HTMLElement.prototype.getBoundingClientRect = () =>
    ({ width: 800, height: 60, top: 0, left: 0, right: 800, bottom: 60, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect
  class RO {
    private o: { cb: Cb; els: Set<Element> }
    constructor(cb: Cb) {
      this.o = { cb, els: new Set() }
      observers.push(this.o)
    }
    observe(el: Element): void {
      this.o.els.add(el)
    }
    unobserve(el: Element): void {
      this.o.els.delete(el)
    }
    disconnect(): void {
      this.o.els.clear()
    }
  }
  vi.stubGlobal('ResizeObserver', RO)
})

beforeEach(() => {
  useChatStore.setState({ convs: {}, localToConv: {}, modes: {} })
  ;(window as unknown as { claudrift: unknown }).claudrift = {
    session: { start: vi.fn(), send: vi.fn(), interrupt: vi.fn(), setPermissionMode: vi.fn(), permissionReply: vi.fn() },
    history: { listProjects: vi.fn().mockResolvedValue([]) }
  }
  useChatStore.getState().createConv({ ...target, localId: 'L1' })
  useChatStore.getState().seedFromHistory(target.convId, eventFixtures.textTurn)
})

/** jsdom ignores scrollTop writes: give the scroller a plain writable value and a scrollTo spy. */
function scroller(): { el: HTMLElement; scrollTo: ReturnType<typeof vi.fn> } {
  const el = screen.getByTestId('message-list')
  const scrollTo = vi.fn()
  Object.defineProperty(el, 'scrollTop', { configurable: true, writable: true, value: 1400 })
  Object.defineProperty(el, 'scrollTo', { configurable: true, value: scrollTo })
  return { el, scrollTo }
}

describe('MessageList scrolling', () => {
  it('keeps the last message in view when panels above the composer shrink the list', async () => {
    render(<ChatView target={target} />)
    await screen.findByTestId('assistant-message')
    const { el } = scroller()
    el.scrollTop = 1200 // the list got shorter: the bottom slid out of view
    act(() => resize(el))
    expect(el.scrollTop).toBe(2000)
  })

  it('does not yank the view when the user has scrolled up', async () => {
    render(<ChatView target={target} />)
    await screen.findByTestId('assistant-message')
    const { el } = scroller()
    el.scrollTop = 100
    fireEvent.scroll(el)
    act(() => resize(el))
    expect(el.scrollTop).toBe(100)
  })

  it('shows a Latest button while scrolled up; it scrolls down and hides', async () => {
    render(<ChatView target={target} />)
    await screen.findByTestId('assistant-message')
    expect(screen.queryByTestId('jump-latest')).toBeNull()
    const { el, scrollTo } = scroller()
    el.scrollTop = 100
    fireEvent.scroll(el)
    fireEvent.click(await screen.findByTestId('jump-latest'))
    expect(scrollTo).toHaveBeenCalledWith({ top: 2000, behavior: 'smooth' })
    expect(screen.queryByTestId('jump-latest')).toBeNull()
  })

  it('panels between the chat and the composer live in one capped dock', async () => {
    render(<ChatView target={target} />)
    const dock = await screen.findByTestId('chat-dock')
    expect(dock.className).toMatch(/max-h-\[40%\]/)
    expect(dock.className).toMatch(/overflow-y-auto/)
  })
})

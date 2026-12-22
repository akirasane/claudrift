import { describe, expect, it } from 'vitest'
import { buildPrompt, fileToPaste, splitFilePaste, isLongPaste, parsePrompt, stripPastes } from './pasted-text'

describe('pasted-text', () => {
  it('threshold: over 1000 chars or over 15 lines', () => {
    expect(isLongPaste('x'.repeat(1000))).toBe(false)
    expect(isLongPaste('x'.repeat(1001))).toBe(true)
    expect(isLongPaste(Array(15).fill('a').join('\n'))).toBe(false)
    expect(isLongPaste(Array(16).fill('a').join('\n'))).toBe(true)
  })
  it('builds the prompt with typed text first and returns it untouched without pastes', () => {
    expect(buildPrompt('hi')).toBe('hi')
    expect(buildPrompt('hi', ['a\nb'])).toBe('hi\n\n<pasted_text>\na\nb\n</pasted_text>')
    expect(buildPrompt('', ['a'])).toBe('<pasted_text>\na\n</pasted_text>')
  })
  it('round-trips, including pasted content that contains the marker', () => {
    const tricky = 'before </pasted_text> mid <pasted_text>\nx\n</pasted_text> end'
    const r = parsePrompt(buildPrompt('question', ['one\n\n\n\ntwo', tricky]))
    expect(r.text).toBe('question')
    expect(r.pastes).toEqual(['one\n\n\n\ntwo', tricky])
  })
  it('leaves plain text alone', () => {
    expect(parsePrompt('hello')).toEqual({ text: 'hello', pastes: [] })
  })
  it('stripPastes gives a short label for titles', () => {
    expect(stripPastes(buildPrompt('fix this', ['log']))).toBe('fix this [Pasted text]')
    expect(stripPastes('plain')).toBe('plain')
  })
})

describe('file pastes', () => {
  it('round-trips through the prompt', () => {
    const p = fileToPaste('a.log', 'l1\nl2')
    expect(splitFilePaste(p)).toEqual({ name: 'a.log', body: 'l1\nl2' })
    expect(parsePrompt(buildPrompt('hi', [p])).pastes).toEqual([p])
    expect(splitFilePaste('plain')).toEqual({ body: 'plain' })
  })
})

import { describe, expect, it } from 'vitest'
import { estimateTokens, handoffPrompt, RESUME_BIG_TOKENS, RESUME_COLD_MS, shouldSummarizeResume } from './handoff'

const NOW = 1_700_000_000_000

describe('shouldSummarizeResume', () => {
  it('summarizes a big session whose cache has lapsed', () => {
    expect(shouldSummarizeResume({ tokens: 300_000, lastActivity: NOW - 3 * 3600_000 }, NOW)).toBe(true)
  })
  it('resumes a small session whole', () => {
    expect(shouldSummarizeResume({ tokens: RESUME_BIG_TOKENS - 1, lastActivity: NOW - 9 * 3600_000 }, NOW)).toBe(false)
    expect(shouldSummarizeResume({ tokens: RESUME_BIG_TOKENS, lastActivity: NOW - 9 * 3600_000 }, NOW)).toBe(true)
  })
  it('resumes a recent session whole: its cache is still warm', () => {
    expect(shouldSummarizeResume({ tokens: 300_000, lastActivity: NOW - RESUME_COLD_MS + 1 }, NOW)).toBe(false)
    expect(shouldSummarizeResume({ tokens: 300_000, lastActivity: NOW - RESUME_COLD_MS }, NOW)).toBe(true)
  })
  it('counts a session of unknown age as old, and one of unknown size as small', () => {
    expect(shouldSummarizeResume({ tokens: 300_000 }, NOW)).toBe(true)
    expect(shouldSummarizeResume({ lastActivity: NOW - 9 * 3600_000 }, NOW)).toBe(false)
    expect(shouldSummarizeResume(undefined, NOW)).toBe(false)
  })
})

describe('handoffPrompt', () => {
  it('puts the summary first as background and the question last', () => {
    const p = handoffPrompt('  **Done**\n- a  ', 'what is left?')
    expect(p).toContain('<previous-session-summary>\n**Done**\n- a\n</previous-session-summary>')
    expect(p.endsWith('\n\nwhat is left?')).toBe(true)
  })
})

describe('estimateTokens', () => {
  it('is about four characters a token', () => {
    expect(estimateTokens('a'.repeat(400))).toBe(100)
    expect(estimateTokens('')).toBe(0)
  })
})

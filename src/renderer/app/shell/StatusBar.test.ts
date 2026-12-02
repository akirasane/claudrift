import { describe, expect, it } from 'vitest'
import { contextLevel } from './StatusBar'

describe('contextLevel', () => {
  it('is ok for a small context', () => {
    expect(contextLevel(30_000, 0.15)).toBe('ok')
    expect(contextLevel(150_000, 0.75 * 0.2)).toBe('ok')
  })
  it('warns at half a window or 200k tokens', () => {
    expect(contextLevel(100_000, 0.5)).toBe('warn')
    // a 1M window at 20% is already expensive
    expect(contextLevel(200_000, 0.2)).toBe('warn')
  })
  it('is high at 80% of the window or 400k tokens', () => {
    expect(contextLevel(160_000, 0.8)).toBe('high')
    expect(contextLevel(400_000, 0.4)).toBe('high')
  })
})

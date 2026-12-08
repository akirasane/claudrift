import { homedir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isRealHomePath } from '../../tests/real-home'
import { claudeConfigDir, claudeGlobalConfigPath } from './paths'

describe('test isolation guard (tests/setup-node.ts)', () => {
  const realHome = process.env['CLAUDRIFT_TEST_REAL_HOME']
  const sandbox = process.env['CLAUDRIFT_TEST_HOME']!
  const isReal = (p: string): boolean => isRealHomePath(p, sandbox)

  it('recorded the real home before redirecting', () => {
    expect(realHome).toBeTruthy()
  })

  it('home env vars point at the temp sandbox, not the real home', () => {
    expect(sandbox).not.toBe(realHome)
    expect(sandbox).toContain('claudrift-test-home-') // the exemption must be the throwaway dir, nothing wider
    expect(process.env['USERPROFILE']).toBe(sandbox)
    expect(process.env['HOME']).toBe(sandbox)
    expect(homedir()).toBe(sandbox)
    expect(isReal(sandbox)).toBe(false) // only catches a sandbox inside the real ~/.claude
  })

  it('claudeConfigDir() and the global config path are not under the real home', () => {
    expect(isReal(claudeConfigDir())).toBe(false)
    expect(isReal(claudeGlobalConfigPath())).toBe(false)
    expect(claudeConfigDir()).toBe(join(process.env['CLAUDRIFT_TEST_HOME']!, '.claude'))
  })

  it('even with CLAUDE_CONFIG_DIR unset, the home fallback stays in the sandbox', () => {
    const noEnv = {} as Record<string, string | undefined>
    expect(isReal(claudeConfigDir(noEnv))).toBe(false)
    expect(isReal(claudeGlobalConfigPath(noEnv))).toBe(false)
  })

  it('flags real-home paths, including ones reached by traversal out of the sandbox', () => {
    const real = [
      [],
      ['.claude'],
      ['.claude', 'settings.json'],
      ['.CLAUDE', 'skills'],
      ['.claude.json'],
      ['Documents', 'x'],
      ['..foo']
    ].map((parts) => join(realHome!, ...parts))
    for (const p of real) expect(isReal(p), p).toBe(true)
    // A made-up sandbox inside the home: CI's temp dir is an 8.3 path that is not textually under it.
    const inside = join(realHome!, 'tmp', 'box')
    for (const p of [join(inside, '..', 'other'), `${inside}-sibling`]) expect(isRealHomePath(p, inside), p).toBe(true)
    expect(isRealHomePath(join(inside, 'x'), inside)).toBe(false)
    expect(isRealHomePath(join(realHome!, '.claude'), realHome!)).toBe(true)
  })
})

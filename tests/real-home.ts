import { isAbsolute, join, relative, sep } from 'node:path'

function isUnder(child: string, parent: string): boolean {
  const rel = relative(parent.toLowerCase(), child.toLowerCase())
  return rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
}

/**
 * True if `p` is the user's real data. On Windows tmpdir() is inside the home dir, so the one throwaway dir the
 * test created (`sandbox`) is exempt; the real ~/.claude never is.
 */
export function isRealHomePath(p: string, sandbox: string): boolean {
  const home = process.env['CLAUDRIFT_TEST_REAL_HOME']
  if (!home) throw new Error('tests/setup-node.ts did not record the real home')
  return isUnder(p, join(home, '.claude')) || (isUnder(p, home) && !isUnder(p, sandbox))
}

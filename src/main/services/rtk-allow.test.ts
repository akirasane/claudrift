import { describe, expect, it } from 'vitest'
import { askDenyBashRules, bashRuleMatches, readOnlyRtkCommand, settingsFiles, shouldAutoAllowRtk, type RtkAllowDeps } from './rtk-allow'

const CWD = 'C:\\proj\\app'
const ENV = { CLAUDE_CONFIG_DIR: 'C:\\home\\.claude' } as NodeJS.ProcessEnv
const key = (p: string): string => p.replace(/\\/g, '/').toLowerCase()

/** A settings "disk": path (any slash style) to file text. A value of null makes the read throw. */
function disk(files: Record<string, string | null>): RtkAllowDeps {
  const map = new Map(Object.entries(files).map(([p, t]) => [key(p), t]))
  return {
    env: ENV,
    platform: 'win32',
    read: (p) => {
      const t = map.get(key(p))
      if (t === null) throw Object.assign(new Error('EACCES'), { code: 'EACCES' })
      return t
    }
  }
}
const rules = (ask: string[] = [], deny: string[] = []): string => JSON.stringify({ permissions: { ask, deny, allow: ['Bash(git log:*)'] } })
const req = (command: string, extra: Record<string, unknown> = {}, over: Record<string, unknown> = {}) => ({
  toolName: 'Bash',
  toolInput: { command, ...extra },
  cwd: CWD,
  decisionReason: 'This command requires approval',
  ...over
})

describe('readOnlyRtkCommand', () => {
  it.each([
    ['rtk git status', 'git status'],
    ['rtk git status --short', 'git status --short'],
    ['rtk git log --oneline -3', 'git log --oneline -3'],
    ['rtk git log main..HEAD --stat', 'git log main..HEAD --stat'],
    ['rtk git log --format=%h:%s -5', 'git log --format=%h:%s -5'],
    ['rtk git diff HEAD~2 -- src/app.ts', 'git diff HEAD~2 -- src/app.ts'],
    ['rtk git show HEAD:src/a.ts', 'git show HEAD:src/a.ts'],
    ['rtk ls -la src', 'ls -la src'],
    ['rtk tree -L 2 src', 'tree -L 2 src'],
    ['rtk wc -l package.json', 'wc -l package.json'],
    ['  rtk git status  ', 'git status']
  ])('accepts %s', (cmd, original) => {
    expect(readOnlyRtkCommand(cmd)).toBe(original)
  })

  it.each([
    'git status',
    'rtk',
    'rtk git',
    'rtk git push',
    'rtk git commit -m x',
    'rtk git reset --hard',
    'rtk git branch -D x',
    'rtk git status; rm -rf x',
    'rtk git status && rm x',
    'rtk git log | sh',
    'rtk git log > out.txt',
    'rtk git log >> out.txt',
    'rtk git log < in',
    'rtk git log $(id)',
    'rtk git log `id`',
    'rtk git log "a b"',
    "rtk git log 'a'",
    'rtk git log --grep=a\\b',
    'rtk git log\nrm x',
    'rtk git log\tx',
    'rtk git log *',
    'rtk git log {a,b}',
    'rtk git log !x',
    'rtk -v git log',
    'rtk git -c core.pager=x log',
    'rtk git --git-dir=x log'
  ])('rejects %j', (cmd) => {
    expect(readOnlyRtkCommand(cmd)).toBeUndefined()
  })

  it.each([
    'rtk git diff --output=x',
    'rtk git diff --output x',
    'rtk git diff --out=x',
    'rtk git diff --o=x',
    'rtk git log --ext-diff',
    'rtk git log --textconv',
    'rtk git diff --no-index a b',
    'rtk git diff -Oorder',
    'rtk git show --exec-path',
    'rtk git log --upload-pack=x'
  ])('rejects git options that write or run programs: %s', (cmd) => {
    expect(readOnlyRtkCommand(cmd)).toBeUndefined()
  })

  it.each([
    'rtk git log /etc/passwd',
    'rtk git diff -- /etc/passwd',
    'rtk git log ~/x',
    'rtk git diff -- ../secrets',
    'rtk git diff -- a/../../b',
    'rtk git diff --relative=/x',
    'rtk git log C:/Windows',
    'rtk ls ..',
    'rtk ls ../x',
    'rtk ls /',
    'rtk ls ~',
    'rtk ls C:/Windows',
    'rtk tree ../..',
    'rtk wc --files0-from=/etc/x',
    'rtk wc ../x'
  ])('rejects paths outside the project: %s', (cmd) => {
    expect(readOnlyRtkCommand(cmd)).toBeUndefined()
  })

  it.each(['rtk tree -o out.txt', 'rtk tree -ao out', 'rtk tree --output=x', 'rtk tree --output x'])('rejects tree writing a file: %s', (cmd) => {
    expect(readOnlyRtkCommand(cmd)).toBeUndefined()
  })

  it.each(['rtk read x', 'rtk grep x', 'rtk find . -delete', 'rtk cat x', 'rtk gain', 'rtk bypass git push', 'rtk npm test', 'rtk run x'])(
    'leaves other rtk commands to the prompt: %s',
    (cmd) => {
      expect(readOnlyRtkCommand(cmd)).toBeUndefined()
    }
  )

  it('rejects a very long command', () => {
    expect(readOnlyRtkCommand('rtk git log ' + 'a'.repeat(500))).toBeUndefined()
  })
})

describe('bashRuleMatches', () => {
  it('matches by prefix on a word boundary', () => {
    expect(bashRuleMatches('Bash(git log:*)', 'git log')).toBe(true)
    expect(bashRuleMatches('Bash(git log:*)', 'git log --oneline')).toBe(true)
    expect(bashRuleMatches('Bash(git log:*)', 'git logger')).toBe(false)
    expect(bashRuleMatches('Bash(git:*)', 'git status')).toBe(true)
  })
  it('matches globs and exact commands', () => {
    expect(bashRuleMatches('Bash(git *)', 'git status')).toBe(true)
    expect(bashRuleMatches('Bash(git * --stat)', 'git log --stat')).toBe(true)
    expect(bashRuleMatches('Bash(git status)', 'git status')).toBe(true)
    expect(bashRuleMatches('Bash(git status)', 'git status --short')).toBe(false)
    expect(bashRuleMatches('Bash(a.b)', 'axb')).toBe(false)
  })
  it('treats a bare Bash rule, or an empty one, as covering everything', () => {
    expect(bashRuleMatches('Bash', 'anything')).toBe(true)
    expect(bashRuleMatches('Bash()', 'anything')).toBe(true)
    expect(bashRuleMatches('Bash(*)', 'anything')).toBe(true)
  })
  it('ignores rules for other tools', () => {
    expect(bashRuleMatches('Read(git log)', 'git log')).toBe(false)
    expect(bashRuleMatches('WebFetch', 'git log')).toBe(false)
  })
})

describe('askDenyBashRules', () => {
  it('is empty when there are no settings files', () => {
    expect(askDenyBashRules(CWD, disk({}))).toEqual([])
  })
  it('gathers Bash ask and deny rules from user, project and local files, and skips allow rules and other tools', () => {
    const d = disk({
      'C:\\home\\.claude\\settings.json': rules(['Bash(git log:*)', 'Read(secret)'], ['Bash(rm:*)']),
      'C:\\proj\\app\\.claude\\settings.local.json': rules(['Bash(ls:*)']),
      'C:\\proj\\.claude\\settings.json': rules(['Bash(wc:*)'])
    })
    expect(askDenyBashRules(CWD, d)?.sort()).toEqual(['Bash(git log:*)', 'Bash(ls:*)', 'Bash(rm:*)', 'Bash(wc:*)'])
  })
  it('gives up when a settings file cannot be read or parsed', () => {
    expect(askDenyBashRules(CWD, disk({ 'C:\\home\\.claude\\settings.json': '{ nope' }))).toBeUndefined()
    expect(askDenyBashRules(CWD, disk({ 'C:\\home\\.claude\\settings.json': null }))).toBeUndefined()
  })
  it('looks in the working directory and every directory above it, and in the managed file', () => {
    const files = settingsFiles(CWD, ENV, 'win32').map(key)
    expect(files).toContain('c:/home/.claude/settings.json')
    expect(files).toContain('c:/proj/app/.claude/settings.local.json')
    expect(files).toContain('c:/proj/.claude/settings.json')
    expect(files).toContain('c:/.claude/settings.json')
    expect(files).toContain('c:/programdata/claudecode/managed-settings.json')
    expect(settingsFiles('/work/app', ENV, 'linux').at(-1)).toBe('/etc/claude-code/managed-settings.json')
  })
})

describe('shouldAutoAllowRtk', () => {
  const clean = disk({ 'C:\\home\\.claude\\settings.json': rules() })

  it('lets a read-only rtk command through when nothing of the user\'s covers it', () => {
    expect(shouldAutoAllowRtk(req('rtk git log --oneline -3'), clean)).toBe(true)
    expect(shouldAutoAllowRtk(req('rtk git status', { description: 'check', timeout: 5000 }), disk({}))).toBe(true)
  })

  it('does not, when an ask or deny rule covers the plain command', () => {
    const ask = (r: string[], d: string[] = []): RtkAllowDeps => disk({ 'C:\\home\\.claude\\settings.json': rules(r, d) })
    expect(shouldAutoAllowRtk(req('rtk git log --oneline'), ask(['Bash(git log:*)']))).toBe(false)
    expect(shouldAutoAllowRtk(req('rtk git log --oneline'), ask(['Bash(git *)']))).toBe(false)
    expect(shouldAutoAllowRtk(req('rtk git log --oneline'), ask([], ['Bash(git log:*)']))).toBe(false)
    expect(shouldAutoAllowRtk(req('rtk git log --oneline'), ask(['Bash']))).toBe(false)
    expect(shouldAutoAllowRtk(req('rtk git log --oneline'), ask(['Bash(rtk git log:*)']))).toBe(false)
    expect(shouldAutoAllowRtk(req('rtk git status'), ask(['Bash(git log:*)']))).toBe(true)
  })

  it('does not, when the rule is in a project or local file', () => {
    const local = disk({ 'C:\\proj\\app\\.claude\\settings.local.json': rules(['Bash(ls:*)']) })
    expect(shouldAutoAllowRtk(req('rtk ls -la'), local)).toBe(false)
  })

  it('does not, when the settings cannot be read', () => {
    expect(shouldAutoAllowRtk(req('rtk git status'), disk({ 'C:\\home\\.claude\\settings.json': '{ nope' }))).toBe(false)
    expect(shouldAutoAllowRtk(req('rtk git status'), disk({ 'C:\\home\\.claude\\settings.json': null }))).toBe(false)
  })

  it('does not, for anything that is not the plain "asks by default" case', () => {
    expect(shouldAutoAllowRtk(req('rtk git status', {}, { blockedPath: 'C:\\other' }), clean)).toBe(false)
    expect(shouldAutoAllowRtk(req('rtk git status', {}, { decisionReason: 'Path is outside the allowed directories' }), clean)).toBe(false)
    expect(shouldAutoAllowRtk(req('rtk git status', {}, { decisionReason: undefined }), clean)).toBe(false)
    expect(shouldAutoAllowRtk(req('rtk git status', {}, { toolName: 'Write' }), clean)).toBe(false)
    expect(shouldAutoAllowRtk(req('rtk git status', { run_in_background: true }), clean)).toBe(false)
    expect(shouldAutoAllowRtk(req('rtk git status', { dangerouslyDisableSandbox: true }), clean)).toBe(false)
    expect(shouldAutoAllowRtk({ ...req('x'), toolInput: {} }, clean)).toBe(false)
  })

  it('does not, for commands that are not read-only rtk commands', () => {
    expect(shouldAutoAllowRtk(req('rtk git push'), clean)).toBe(false)
    expect(shouldAutoAllowRtk(req('git status'), clean)).toBe(false)
    expect(shouldAutoAllowRtk(req('rtk git status; rm x'), clean)).toBe(false)
  })
})

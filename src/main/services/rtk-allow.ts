import { readFileSync } from 'node:fs'
import { dirname, join, parse } from 'node:path'
import { claudeConfigDir } from '../paths'

// rtk (https://github.com/rtk-ai/rtk) rewrites `git log` to `rtk git log` in a PreToolUse hook. Claude Code
// auto-allows read-only commands like `git log`, but it does not know `rtk git log` and asks. This lets a small
// set of read-only rtk commands through without asking, as the original would have gone, and only then:
//  - the command is exactly `rtk <git status|log|diff|show | ls | tree | wc> <plain args>`, every argument vetted;
//  - the original command (without rtk) matches none of the user's `ask` / `deny` Bash rules;
//  - the settings files could be read (an unreadable file means "ask").
// Anything else is left to the normal permission prompt.

const GIT_READ = new Set(['status', 'log', 'diff', 'show'])
const OTHER_READ = new Set(['ls', 'tree', 'wc'])
/** Plain words only: no quotes, no shell metacharacters, no whitespace beyond single spaces. */
const SAFE_TOKEN = /^[A-Za-z0-9_@%+=,:.^~/-]+$/
/** git options that write a file or run a program. Long options may be abbreviated, so prefixes count too. */
const GIT_DANGEROUS = ['--output', '--ext-diff', '--textconv', '--no-index', '--open-files-in-pager', '--upload-pack', '--exec', '--exec-path', '--config-env', '--git-dir', '--work-tree']
const MAX_COMMAND = 400

/** An argument (or an option's value) that points outside the working directory. */
function escapes(tok: string, range: boolean): boolean {
  const values = tok.includes('=') ? [tok, tok.slice(tok.indexOf('=') + 1)] : [tok]
  return values.some(
    (v) =>
      v.startsWith('/') ||
      v.startsWith('~') ||
      /^[A-Za-z]:/.test(v) ||
      // git revision ranges (main..HEAD) are fine; a path segment of .. is not
      (range ? /(^|\/)\.\.(\/|$)/.test(v) : v.includes('..'))
  )
}

/**
 * The command rtk stands in for, when this `rtk ...` command only reads: `rtk git log --oneline -3` gives
 * `git log --oneline -3`. Undefined for anything else.
 */
export function readOnlyRtkCommand(command: string): string | undefined {
  if (command.length > MAX_COMMAND) return undefined
  const t = command.trim().split(/ +/)
  if (t[0] !== 'rtk' || t.length < 2) return undefined
  const rest = t.slice(1)
  if (!rest.every((a) => SAFE_TOKEN.test(a))) return undefined
  const tool = rest[0]!
  const args = rest.slice(1)
  if (tool === 'git') {
    if (!GIT_READ.has(args[0] ?? '')) return undefined
    for (const a of args.slice(1)) {
      if (escapes(a, true) || a.startsWith('-O')) return undefined
      const name = a.split('=')[0]!
      if (name.startsWith('--') && name.length >= 3 && GIT_DANGEROUS.some((d) => d.startsWith(name))) return undefined
    }
    return rest.join(' ')
  }
  if (OTHER_READ.has(tool)) {
    for (const a of args) {
      if (escapes(a, false)) return undefined
      // tree -o FILE and --output write a file; short options may be bundled (-ao)
      if (tool === 'tree' && (/^-[A-Za-z]*o/.test(a) || a.startsWith('--output'))) return undefined
    }
    return rest.join(' ')
  }
  return undefined
}

/** Does a `Bash(...)` permission rule cover this command? Errs towards "yes": a match only withholds the auto-allow. */
export function bashRuleMatches(rule: string, command: string): boolean {
  if (rule === 'Bash') return true
  const m = /^Bash\(([\s\S]*)\)$/.exec(rule)
  if (!m) return false
  const content = m[1]!
  if (content === '' || content === '*') return true
  if (content.endsWith(':*')) {
    const prefix = content.slice(0, -2)
    return command === prefix || command.startsWith(prefix + ' ')
  }
  if (content.includes('*')) {
    const re = new RegExp('^' + content.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$')
    return re.test(command)
  }
  return command === content
}

export interface RtkAllowDeps {
  /** File text, undefined when the file does not exist; throws for any other failure. */
  read?: (path: string) => string | undefined
  env?: NodeJS.ProcessEnv
  platform?: NodeJS.Platform
}

const readFile = (p: string): string | undefined => {
  try {
    return readFileSync(p, 'utf8')
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT' || (e as NodeJS.ErrnoException).code === 'ENOTDIR') return undefined
    throw e
  }
}

/** Every settings file that can carry permission rules for a session in `cwd`. */
export function settingsFiles(cwd: string, env: NodeJS.ProcessEnv, platform: NodeJS.Platform): string[] {
  const files = [join(claudeConfigDir(env), 'settings.json'), join(claudeConfigDir(env), 'settings.local.json')]
  // project and local settings: the working directory and every directory above it, to be safe
  for (let d = cwd; ; d = dirname(d)) {
    files.push(join(d, '.claude', 'settings.json'), join(d, '.claude', 'settings.local.json'))
    if (dirname(d) === d || d === parse(d).root) break
  }
  files.push(
    platform === 'win32'
      ? 'C:\\ProgramData\\ClaudeCode\\managed-settings.json'
      : platform === 'darwin'
        ? '/Library/Application Support/ClaudeCode/managed-settings.json'
        : '/etc/claude-code/managed-settings.json'
  )
  return files
}

/** The user's Bash `ask` and `deny` rules, or undefined when a settings file exists but cannot be understood. */
export function askDenyBashRules(cwd: string, deps: RtkAllowDeps = {}): string[] | undefined {
  const read = deps.read ?? readFile
  const rules: string[] = []
  try {
    for (const file of settingsFiles(cwd, deps.env ?? process.env, deps.platform ?? process.platform)) {
      const text = read(file)
      if (text === undefined) continue
      const json = JSON.parse(text) as { permissions?: { ask?: unknown; deny?: unknown } } | null
      for (const list of [json?.permissions?.ask, json?.permissions?.deny]) {
        if (!Array.isArray(list)) continue
        for (const r of list) if (typeof r === 'string' && (r === 'Bash' || r.startsWith('Bash('))) rules.push(r)
      }
    }
  } catch {
    return undefined
  }
  return rules
}

export interface RtkPermissionRequest {
  toolName: string
  toolInput: Record<string, unknown>
  cwd: string
  decisionReason?: string | undefined
  blockedPath?: string | undefined
}

/** Whether to let this permission request through without asking. */
export function shouldAutoAllowRtk(req: RtkPermissionRequest, deps: RtkAllowDeps = {}): boolean {
  if (req.toolName !== 'Bash' || req.blockedPath) return false
  // Only the plain "asks by default" case; a request that is asking for another reason stays a request.
  if (!/requires approval/i.test(req.decisionReason ?? '')) return false
  const command = req.toolInput['command']
  if (typeof command !== 'string') return false
  // No background runs, sandbox opt-outs or other extras: just a command.
  if (Object.keys(req.toolInput).some((k) => k !== 'command' && k !== 'description' && k !== 'timeout')) return false
  const original = readOnlyRtkCommand(command)
  if (!original) return false
  const rules = askDenyBashRules(req.cwd, deps)
  if (!rules) return false
  return !rules.some((r) => bashRuleMatches(r, original) || bashRuleMatches(r, command.trim()))
}

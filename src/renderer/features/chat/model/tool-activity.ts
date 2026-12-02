import type { ToolCallView } from './types'

// What a run of tool calls amounted to, in words: "Explored 4 files, 2 searches", "Edited 2 files · 3 reads, 1 command".
// The group is named by its most consequential work (editing over running over other tools over reading), the way
// OpenCode names its tool groups. Counts are of distinct files where that is what the reader cares about.

export type ActivityMode = 'edit' | 'run' | 'tool' | 'explore' | 'tasks'

export interface ActivitySummary {
  mode: ActivityMode
  /** "Explored", "Edited", "Ran", "Used", "Updated". */
  verb: string
  /** What the verb applied to: "4 files, 2 searches". */
  main: string
  /** The rest of the work, after the dot. */
  others: string[]
  text: string
  total: number
  failed: number
  /** The last call still running: the group's live step. */
  running?: ToolCallView
  /** A call waiting for the user's approval. */
  waiting?: ToolCallView
}

const EDIT = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit'])
const READ = new Set(['Read', 'NotebookRead'])
const SEARCH = new Set(['Grep', 'Glob', 'LS', 'ToolSearch'])
const TASKS = new Set(['TodoWrite', 'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet'])
/** Follow-ups to a command that are not a command of their own. */
const RUN_QUIET = new Set(['BashOutput', 'KillShell', 'KillBash'])

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})
const path = (t: ToolCallView): string | undefined => {
  const i = rec(t.input)
  const p = i['file_path'] ?? i['notebook_path']
  return typeof p === 'string' && p ? p : undefined
}

const count = (n: number, one: string, other: string): string => `${n} ${n === 1 ? one : other}`

export function summarizeActivity(calls: readonly ToolCallView[]): ActivitySummary {
  const files = new Set<string>()
  const reads = new Set<string>()
  let readsNoPath = 0
  let searches = 0
  let pages = 0
  let webSearches = 0
  let skills = 0
  let runs = 0
  let other = 0
  let tasks = 0
  let failed = 0
  let running: ToolCallView | undefined
  let waiting: ToolCallView | undefined

  for (const t of calls) {
    if (t.status === 'error') failed++
    if (t.status === 'running') running = t
    if (t.status === 'needs_approval') waiting ??= t
    const n = t.name
    if (EDIT.has(n)) files.add(path(t) ?? `#${t.toolUseId}`)
    else if (READ.has(n)) {
      const p = path(t)
      if (p) reads.add(p)
      else readsNoPath++
    } else if (SEARCH.has(n)) searches++
    else if (n === 'WebFetch') pages++
    else if (n === 'WebSearch') webSearches++
    else if (n === 'Skill') skills++
    else if (n === 'Bash') runs++
    else if (RUN_QUIET.has(n)) continue
    else if (TASKS.has(n)) tasks++
    else other++
  }
  const readCount = reads.size + readsNoPath

  const exploreParts = (readsAs: 'files' | 'reads'): string[] =>
    [
      readCount > 0 && (readsAs === 'files' ? count(readCount, 'file', 'files') : count(readCount, 'read', 'reads')),
      searches > 0 && count(searches, 'search', 'searches'),
      pages > 0 && count(pages, 'page', 'pages'),
      webSearches > 0 && count(webSearches, 'web search', 'web searches'),
      skills > 0 && count(skills, 'skill', 'skills')
    ].filter((x): x is string => typeof x === 'string')

  let mode: ActivityMode
  let verb: string
  let main: string
  let others: string[]
  if (files.size > 0) {
    mode = 'edit'
    verb = 'Edited'
    main = count(files.size, 'file', 'files')
    others = [...exploreParts('reads'), ...(runs > 0 ? [count(runs, 'command', 'commands')] : []), ...(other > 0 ? [count(other, 'tool', 'tools')] : [])]
  } else if (runs > 0) {
    mode = 'run'
    verb = 'Ran'
    main = count(runs, 'command', 'commands')
    others = [...exploreParts('reads'), ...(other > 0 ? [count(other, 'tool', 'tools')] : [])]
  } else if (other > 0) {
    mode = 'tool'
    verb = 'Used'
    main = count(other, 'tool', 'tools')
    others = exploreParts('reads')
  } else if (exploreParts('files').length > 0) {
    mode = 'explore'
    verb = 'Explored'
    main = exploreParts('files').join(', ')
    others = []
  } else if (tasks > 0) {
    mode = 'tasks'
    verb = 'Updated'
    main = 'tasks'
    others = []
  } else {
    mode = 'tool'
    verb = 'Used'
    main = count(calls.length, 'tool', 'tools')
    others = []
  }
  const text = `${verb} ${main}${others.length ? ` · ${others.join(', ')}` : ''}`
  return {
    mode,
    verb,
    main,
    others,
    text,
    total: calls.length,
    failed,
    ...(running ? { running } : {}),
    ...(waiting ? { waiting } : {})
  }
}

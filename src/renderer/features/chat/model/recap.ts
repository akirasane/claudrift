import { deriveTodos, todoProgress, type TodoItem } from './todos'
import type { ConvState } from './types'

// A local "what was going on" summary built from the conversation already on screen. It calls no model, so it costs
// no tokens (unlike Claude Code's own /recap, which is a model request and needs a warm prompt cache to be cheap).

/** Anthropic's extended prompt cache lives one hour; after that the next request rewrites the whole context. */
export const CACHE_TTL_MS = 60 * 60_000
/** Show the cache warning a little before the cache actually lapses. */
export const CACHE_WARN_MS = 55 * 60_000
/** Below this the cache note is noise: a rewrite of a small context costs next to nothing. */
export const CACHE_NOTE_MIN_TOKENS = 50_000
/** Fewer user messages than this and there is nothing worth recapping (Claude Code uses 3 too). */
export const RECAP_MIN_USER_MESSAGES = 3

const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])

export interface Recap {
  userMessages: number
  /** The first thing the user asked, when it differs from the latest. */
  started?: string
  /** The latest thing the user asked. */
  lastAsk?: string
  /** The end of the assistant's last reply. */
  lastReply?: string
  todos?: { done: number; total: number; current?: string; next?: string }
  /** File names touched by Edit / Write, most recent first. */
  files: string[]
  moreFiles: number
  /** A tool is waiting for the user's approval. */
  waitingOn?: string
}

export interface CacheNote {
  /** The prompt cache has (or is about to) run out. */
  cold: boolean
  idleMs: number
  contextTokens: number
}

const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim()

export function clip(s: string, max: number): string {
  const t = oneLine(s)
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`
}

/** Plain text of a markdown reply: fences, headings, emphasis and link syntax removed. Good enough for a glance. */
export function plainText(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/(\*\*|__|\*|_)/g, '')
}

const fileName = (p: string): string => p.replace(/\\/g, '/').split('/').filter(Boolean).pop() ?? p

function editedFile(input: unknown): string | undefined {
  if (!input || typeof input !== 'object') return undefined
  const r = input as Record<string, unknown>
  const p = r['file_path'] ?? r['notebook_path']
  return typeof p === 'string' && p ? fileName(p) : undefined
}

/** The tail of the last main-thread reply that has any text: where the assistant ended up, not how it started. */
function lastReplyText(conv: ConvState): string | undefined {
  for (let i = conv.items.length - 1; i >= 0; i--) {
    const it = conv.items[i]!
    if (it.kind === 'user') return undefined
    if (it.kind !== 'assistant' || it.parentToolUseId) continue
    const text = it.parts
      .filter((p) => p.kind === 'text')
      .map((p) => p.text)
      .join('\n')
    const plain = oneLine(plainText(text))
    if (!plain) continue
    if (plain.length <= 260) return plain
    // keep the last sentences that fit: a reply usually ends with its conclusion
    const sentences = plain.split(/(?<=[.!?])\s+/)
    let out = ''
    for (let j = sentences.length - 1; j >= 0; j--) {
      const next = out ? `${sentences[j]} ${out}` : sentences[j]!
      if (next.length > 260) break
      out = next
    }
    return out || clip(plain.slice(-260), 260)
  }
  return undefined
}

export function buildRecap(conv: ConvState, maxFiles = 4): Recap | undefined {
  const users = conv.items.filter((i): i is Extract<typeof i, { kind: 'user' }> => i.kind === 'user' && !!i.text.trim())
  if (users.length === 0) return undefined
  const first = clip(users[0]!.text, 140)
  const last = clip(users[users.length - 1]!.text, 160)

  const seen = new Set<string>()
  const files: string[] = []
  const tools = Object.values(conv.tools)
  for (let i = tools.length - 1; i >= 0; i--) {
    const t = tools[i]!
    if (t.parentToolUseId || t.status === 'error' || !EDIT_TOOLS.has(t.name)) continue
    const f = editedFile(t.input)
    if (f && !seen.has(f)) {
      seen.add(f)
      files.push(f)
    }
  }

  const list: TodoItem[] = deriveTodos(conv)
  const prog = todoProgress(list)
  const next = list.find((x) => x.status === 'pending')
  const reply = lastReplyText(conv)

  return {
    userMessages: users.length,
    ...(users.length > 1 && first !== last ? { started: first } : {}),
    lastAsk: last,
    ...(reply ? { lastReply: reply } : {}),
    ...(prog.total > 0
      ? {
          todos: {
            done: prog.done,
            total: prog.total,
            ...(prog.current ? { current: prog.current.activeForm ?? prog.current.subject } : {}),
            ...(next ? { next: next.subject } : {})
          }
        }
      : {}),
    files: files.slice(0, maxFiles),
    moreFiles: Math.max(0, files.length - maxFiles),
    ...(conv.pending[0] ? { waitingOn: conv.pending[0].toolName } : {})
  }
}

/**
 * Draft text for a fresh chat that carries on from this one. A new chat starts near 30k tokens, so when the old chat's
 * prompt cache has lapsed this is far cheaper than re-reading its whole context. It is a draft, never sent for you.
 */
export function recapPrompt(r: Recap): string {
  return `Continuing from an earlier chat in this project. Where it stood:\n${recapBullets(r)}\n\nNext: `
}

/** The recap as plain bullets, without a heading: also the fallback summary when no model call is possible. */
export function recapBullets(r: Recap): string {
  const lines: string[] = []
  if (r.started) lines.push(`- Started with: ${r.started}`)
  if (r.lastAsk) lines.push(`- Last request: ${r.lastAsk}`)
  if (r.lastReply) lines.push(`- Your last reply: ${r.lastReply}`)
  if (r.todos) {
    const t = r.todos
    const detail = t.current ? ` (now: ${t.current})` : t.next ? ` (next: ${t.next})` : ''
    lines.push(`- Tasks: ${t.done}/${t.total} done${detail}`)
  }
  if (r.files.length > 0) lines.push(`- Files edited: ${r.files.join(', ')}${r.moreFiles > 0 ? ` and ${r.moreFiles} more` : ''}`)
  return lines.join('\n')
}

/** Whether the prompt cache is gone and what re-reading the context will cost. Undefined when it does not matter. */
export function cacheNote(idleMs: number, contextTokens: number | undefined): CacheNote | undefined {
  if (!contextTokens || contextTokens < CACHE_NOTE_MIN_TOKENS) return undefined
  return { cold: idleMs >= CACHE_WARN_MS, idleMs, contextTokens }
}

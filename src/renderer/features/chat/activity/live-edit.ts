import { create } from 'zustand'

const MAX_JSON = 60_000

interface PartialInput {
  toolUseId: string
  name: string
  json: string
}

interface LiveEditState {
  byConv: Record<string, PartialInput | undefined>
  append: (convId: string, toolUseId: string, name: string, text: string) => void
  clear: (convId: string) => void
}

/** The Edit / Write input JSON streamed so far, per chat. Outside the chat store so deltas never re-render the stream. */
export const useLiveEditStore = create<LiveEditState>((set) => ({
  byConv: {},
  append: (convId, toolUseId, name, text) =>
    set((s) => {
      const cur = s.byConv[convId]
      const json = cur?.toolUseId === toolUseId ? cur.json + text : text
      // shortcut: stop growing past the cap (the panel shows only the first rows anyway); raise if files get cut off.
      return { byConv: { ...s.byConv, [convId]: { toolUseId, name, json: json.length > MAX_JSON ? json.slice(0, MAX_JSON) : json } } }
    }),
  clear: (convId) => set((s) => ({ byConv: { ...s.byConv, [convId]: undefined } }))
}))

/** Value of a (possibly unterminated) JSON string field, or undefined if the key has not started yet. */
function field(json: string, key: string, complete = false): string | undefined {
  const m = new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)(")?`).exec(json)
  if (!m || (complete && !m[2])) return undefined
  let raw = m[1]!
  // A cut-off escape ("\" or "\u12") would make JSON.parse throw.
  raw = raw.replace(/\\u[0-9a-fA-F]{0,3}$/, '').replace(/\\$/, '')
  try {
    return JSON.parse(`"${raw}"`) as string
  } catch {
    return undefined
  }
}

/** Best-effort tool input from partial JSON, shaped like the finished input so diffFromToolInput can use it. */
export function partialEditInput(name: string, json: string): Record<string, string> | undefined {
  const file_path = field(json, 'file_path', true)
  if (file_path === undefined) return undefined
  if (name === 'Write') return { file_path, content: field(json, 'content') ?? '' }
  return { file_path, old_string: field(json, 'old_string') ?? '', new_string: field(json, 'new_string') ?? '' }
}

interface PanelState {
  /** Docked column open, per chat. */
  open: Record<string, boolean>
  /** Opened by hand (or an old edit picked): stays until closed, no auto-collapse. */
  pinned: Record<string, boolean>
  /** Edit picked from the history; undefined follows the latest. */
  picked: Record<string, string | undefined>
  setOpen: (convId: string, open: boolean, pinned?: boolean) => void
  pick: (convId: string, toolUseId: string | undefined) => void
}

export const useEditPanelStore = create<PanelState>((set) => ({
  open: {},
  pinned: {},
  picked: {},
  setOpen: (convId, open, pinned = false) =>
    set((s) => ({ open: { ...s.open, [convId]: open }, pinned: { ...s.pinned, [convId]: open && pinned }, ...(open && !pinned ? { picked: { ...s.picked, [convId]: undefined } } : {}) })),
  pick: (convId, toolUseId) => set((s) => ({ picked: { ...s.picked, [convId]: toolUseId }, pinned: { ...s.pinned, [convId]: toolUseId !== undefined } }))
}))

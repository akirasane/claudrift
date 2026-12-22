/** Long pasted text travels in the prompt wrapped in <pasted_text> markers, so a resumed transcript can rebuild the cards. */
export const PASTE_MIN_CHARS = 1000
export const PASTE_MIN_LINES = 15

const OPEN = '<pasted_text>'
const CLOSE = '</pasted_text>'
// Pasted content containing a marker gets a zero-width space after "<", undone when parsing.
const ZW = '\u200b'
const escapeMarkers = (s: string): string => s.replace(/<(\/?pasted_text>)/g, `<${ZW}$1`)
const unescapeMarkers = (s: string): string => s.replace(new RegExp(`<${ZW}(/?pasted_text>)`, 'g'), '<$1')

export function isLongPaste(text: string): boolean {
  return text.length > PASTE_MIN_CHARS || text.split('\n').length > PASTE_MIN_LINES
}

/** Typed text followed by one marker block per paste. */
export function buildPrompt(text: string, pastes?: string[]): string {
  if (!pastes?.length) return text
  const blocks = pastes.map((p) => `${OPEN}\n${escapeMarkers(p)}\n${CLOSE}`)
  return [text, ...blocks].filter(Boolean).join('\n\n')
}

/** Inverse of buildPrompt. Text without markers comes back unchanged. */
export function parsePrompt(prompt: string): { text: string; pastes: string[] } {
  if (!prompt.includes(OPEN)) return { text: prompt, pastes: [] }
  const pastes: string[] = []
  const re = new RegExp(`${OPEN}\\n([\\s\\S]*?)\\n${CLOSE}`, 'g')
  const rest = prompt.replace(re, (_m, body: string) => {
    pastes.push(unescapeMarkers(body))
    return ''
  })
  return { text: rest.replace(/\n{3,}/g, '\n\n').trim(), pastes }
}

/** Prompt text for lists and titles: markers collapsed to a short label. */
export function stripPastes(prompt: string): string {
  const { text, pastes } = parsePrompt(prompt)
  if (!pastes.length) return prompt
  const label = pastes.length === 1 ? '[Pasted text]' : `[Pasted text x${pastes.length}]`
  return [text, label].filter(Boolean).join(' ')
}

const FILE_HEADER = /^\[file: ([^\]\n]+)\]\n/

/** A text file travels like a paste, with a "[file: name]" first line so Claude and the card know its name. */
export const fileToPaste = (name: string, content: string): string => `[file: ${name.replace(/[\]\n]/g, '_')}]\n${content}`

export function splitFilePaste(paste: string): { name?: string; body: string } {
  const m = FILE_HEADER.exec(paste)
  return m ? { name: m[1]!, body: paste.slice(m[0].length) } : { body: paste }
}

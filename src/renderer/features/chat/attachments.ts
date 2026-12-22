import { fileToPaste } from '@shared/pasted-text'
import { IMAGE_MEDIA_TYPES, MAX_IMAGE_BYTES, MAX_IMAGES, type ImageAttachment } from '@shared/ipc'

type MediaType = ImageAttachment['mediaType']

export interface AttachmentResult {
  accepted: ImageAttachment[]
  /** Human-readable reasons for each rejected file; surface them, never drop silently. */
  rejected: string[]
}

export const isImageType = (t: string): t is MediaType => (IMAGE_MEDIA_TYPES as readonly string[]).includes(t)

/** Pure validation on file metadata, so it can be tested without a DOM. */
export function checkFile(f: { name: string; type: string; size: number }): string | null {
  if (!isImageType(f.type)) return `${f.name || 'file'}: only PNG, JPEG, GIF and WebP images are supported`
  if (f.size === 0) return `${f.name || 'image'}: empty file`
  if (f.size > MAX_IMAGE_BYTES) return `${f.name || 'image'}: larger than ${MAX_IMAGE_BYTES / 1024 / 1024} MB`
  return null
}

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onerror = () => reject(r.error ?? new Error('read failed'))
    r.onload = () => {
      const s = String(r.result)
      resolve(s.slice(s.indexOf(',') + 1))
    }
    r.readAsDataURL(file)
  })
}

/** Validate and read files, honouring the cap on images already attached. */
export async function readImages(files: File[], existing: number): Promise<AttachmentResult> {
  const accepted: ImageAttachment[] = []
  const rejected: string[] = []
  for (const f of files) {
    const bad = checkFile(f)
    if (bad) {
      rejected.push(bad)
      continue
    }
    if (existing + accepted.length >= MAX_IMAGES) {
      rejected.push(`${f.name || 'image'}: at most ${MAX_IMAGES} images per message`)
      continue
    }
    try {
      accepted.push({ mediaType: f.type as MediaType, data: await toBase64(f) })
    } catch {
      rejected.push(`${f.name || 'image'}: could not be read`)
    }
  }
  return { accepted, rejected }
}

export const dataUrl = (i: ImageAttachment): string => `data:${i.mediaType};base64,${i.data}`

export const MAX_TEXT_BYTES = 200 * 1024
const TEXT_EXT = /\.(txt|log|csv|tsv|md|json|jsonl|xml|ya?ml|toml|ini|conf|cfg|env|sql|html?|css|[cm]?[jt]sx?|py|java|cs|go|rs|sh|ps1|bat)$/i

export const isTextFile = (f: { name: string; type: string }): boolean => f.type.startsWith('text/') || TEXT_EXT.test(f.name)

/** Binary files contain NUL bytes or decode to replacement characters. */
export const looksBinary = (s: string): boolean => s.includes('\0') || (s.match(/\uFFFD/g)?.length ?? 0) > 3

export interface TextResult {
  /** Each accepted file as a paste string (see fileToPaste). */
  accepted: string[]
  rejected: string[]
}

export async function readTextFiles(files: File[]): Promise<TextResult> {
  const accepted: string[] = []
  const rejected: string[] = []
  for (const f of files) {
    const n = f.name || 'file'
    if (!isTextFile(f)) rejected.push(`${n}: only images and text files (.txt, .log, .csv, ...) are supported`)
    else if (f.size === 0) rejected.push(`${n}: empty file`)
    else if (f.size > MAX_TEXT_BYTES) rejected.push(`${n}: larger than ${MAX_TEXT_BYTES / 1024} KB`)
    else {
      try {
        const t = await f.text()
        if (looksBinary(t)) rejected.push(`${n}: looks like a binary file, not text`)
        else accepted.push(fileToPaste(n, t))
      } catch {
        rejected.push(`${n}: could not be read`)
      }
    }
  }
  return { accepted, rejected }
}

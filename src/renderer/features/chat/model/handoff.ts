import type { SessionContextInfo } from '@shared/events'

// Resuming an old session re-reads its whole context. If the prompt cache has lapsed that is a full-price rewrite of
// everything, before the first word of the answer. Past a size, carrying on from a summary in a fresh session is far
// cheaper: it starts near 30k tokens plus a few hundred of summary.

/** Smaller old sessions are cheap enough to resume whole (a rewrite of this much costs about what a summary does). */
export const RESUME_BIG_TOKENS = 80_000
/** The extended prompt cache lives an hour; a little before that counts as lapsed. */
export const RESUME_COLD_MS = 55 * 60_000

/** Big and cold: resuming would rewrite a large context at full price. A session of unknown age counts as cold. */
export function shouldSummarizeResume(info: SessionContextInfo | undefined, now: number): boolean {
  if (!info?.tokens || info.tokens < RESUME_BIG_TOKENS) return false
  if (info.lastActivity === undefined) return true
  return now - info.lastActivity >= RESUME_COLD_MS
}

/** Rough token count of text (about 4 characters each), for showing how much smaller the summary is. */
export const estimateTokens = (s: string): number => Math.ceil(s.length / 4)

/** The first message of the fresh session: the summary as background, then what the user actually asked. */
export function handoffPrompt(summary: string, userText: string): string {
  return [
    'This chat continues an earlier session that was too large to reload, so its summary stands in for the transcript.',
    'Treat it as background. If you need a detail it does not give, ask me or look in the project.',
    '',
    '<previous-session-summary>',
    summary.trim(),
    '</previous-session-summary>',
    '',
    userText
  ].join('\n')
}

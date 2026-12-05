import { useChatStore } from '@/stores/chat-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { buildRecap, recapBullets } from './recap'

/**
 * `/compact` with instructions that keep nearly everything. The default compaction is shorter; this one trades a
 * larger summary for not losing the details a long task depends on.
 */
export const DETAILED_COMPACT =
  '/compact Keep nearly all detail. Preserve: the goal and every user instruction or preference; each decision and why; ' +
  'every file created or changed and what changed in it; exact commands, error messages and how they were fixed; ' +
  'test status; the task list with what is done, in progress and still open; and the very next step. ' +
  'Drop only repetition, chit-chat and tool output that was already acted on.'

/** First message of the fresh chat: the summary as background, then room for what to do next. */
export function freshStartPrompt(summary: string): string {
  return [
    'Continuing from an earlier chat in this project. Its summary stands in for the transcript: treat it as background,',
    'and look in the project or ask me when you need a detail it does not give.',
    '',
    '<previous-chat-summary>',
    summary.trim(),
    '</previous-chat-summary>',
    '',
    'Next: '
  ].join('\n')
}

/**
 * Summarize the chat (Goal / Done / Still open, written by the model), open a new chat in the same project with that
 * summary in its message box (not sent), and close this tab. The old chat stays in the Sessions list.
 * Falls back to a local recap when the model summary fails. Throws when there is nothing to summarize.
 */
export async function summarizeToFreshChat(convId: string): Promise<void> {
  const c = useChatStore.getState().convs[convId]
  if (!c) return
  const sessionId = c.meta.sessionId ?? c.resumeSessionId
  let summary = ''
  try {
    if (sessionId) summary = (await window.claudrift.history.summarize({ sessionId, cwd: c.cwd, kind: 'handoff' })).trim()
  } catch {
    /* local recap below */
  }
  if (!summary) {
    const recap = buildRecap(c)
    summary = recap ? recapBullets(recap) : ''
  }
  if (!summary) throw new Error('Nothing to summarize yet')

  const ws = useWorkspaceStore.getState()
  const before = ws.activeConvId
  ws.newTab(c.cwd)
  const fresh = useWorkspaceStore.getState().activeConvId
  if (!fresh || fresh === before) throw new Error('Could not open a new chat')
  useChatStore.getState().setDraft(fresh, freshStartPrompt(summary))
  if (useWorkspaceStore.getState().tabs.some((t) => t.convId === convId)) await useWorkspaceStore.getState().closeTab(convId)
}

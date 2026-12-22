import { Pencil } from 'lucide-react'
import * as React from 'react'
import { Button, toast, Tooltip } from '@/components/ui'
import { useChatStore } from '@/stores/chat-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { selectIsRunning } from './model/selectors'

/** Hover action on a user message: opens a new tab branched from just before it, with the message back in the composer. */
export function EditMessageButton({ convId, itemId }: { convId: string; itemId: string }): React.JSX.Element | null {
  const canEdit = useChatStore((s) => {
    const c = s.convs[convId]
    return !!c && !c.mirror && !!(c.meta.sessionId ?? c.resumeSessionId)
  })
  const running = useChatStore((s) => {
    const c = s.convs[convId]
    return c ? selectIsRunning(c) : false
  })
  if (!canEdit) return null
  return (
    <Tooltip content={running ? 'Wait for the current turn to finish' : 'Edit and resend in a new tab'}>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Edit message"
        disabled={running}
        onClick={() => {
          void useWorkspaceStore
            .getState()
            .editMessage(convId, itemId)
            .then((ok) => ok || toast.error('Could not edit this message'))
        }}
      >
        <Pencil size={13} />
      </Button>
    </Tooltip>
  )
}

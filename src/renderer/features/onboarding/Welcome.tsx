import { useState } from 'react'
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui'

export const WELCOME_SEEN_KEY = 'claudrift.welcome.seen'

function readSeen(): boolean {
  try {
    return window.localStorage.getItem(WELCOME_SEEN_KEY) === '1'
  } catch {
    return true // storage unavailable: it could never be remembered, so do not nag
  }
}

/** Full-screen kinetic greeting, shown once on first launch (the one-click installer has no pages of its own). */
export function Welcome(): React.JSX.Element | null {
  const [open, setOpen] = useState(() => !readSeen())
  if (!open) return null

  const close = (): void => {
    try {
      window.localStorage.setItem(WELCOME_SEEN_KEY, '1')
    } catch {
      /* closed for this run only */
    }
    setOpen(false)
  }

  return (
    <Dialog open onOpenChange={close}>
      <DialogContent
        data-testid="welcome"
        showClose={false}
        className="ccw-fade-in left-0 top-0 flex h-full w-full max-w-none translate-x-0 translate-y-0 flex-col items-start justify-center gap-8 border-0 bg-bg-0 px-[8vw]"
      >
        <DialogTitle className="ccw-hero" aria-label="Welcome to Claudrift.">
          <span aria-hidden><span>Welcome</span></span>
          <span aria-hidden><span className="ccw-outline">to</span></span>
          <span aria-hidden><span>Claudrift<b>.</b></span></span>
        </DialogTitle>
        <DialogDescription className="font-mono text-md">Claude Code, on your desktop. Installed and ready.</DialogDescription>
        <Button variant="primary" className="ccw-send h-11 px-8" onClick={close}>
          Get started
        </Button>
      </DialogContent>
    </Dialog>
  )
}

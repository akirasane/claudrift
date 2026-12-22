import { Check, Copy } from 'lucide-react'
import * as React from 'react'
import { Button } from '@/components/ui'

/** Copies a message's original Markdown text; shows a check for a moment as confirmation. */
export function CopyMessageButton({ text, disabled }: { text: string; disabled?: boolean }): React.JSX.Element {
  const [copied, setCopied] = React.useState(false)
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  React.useEffect(() => () => clearTimeout(timer.current), [])

  const copy = (): void => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 1400)
    })
  }

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={copied ? 'Copied' : 'Copy message'}
      disabled={disabled}
      onClick={copy}
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}
    </Button>
  )
}

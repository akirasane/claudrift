import { Copy, FileText, X } from 'lucide-react'
import * as React from 'react'
import { splitFilePaste } from '@shared/pasted-text'
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, toast } from '@/components/ui'

export const lineCount = (t: string): number => t.split('\n').length

/** Compact "Pasted text" card; clicking it opens the full text in a modal. */
export function PastedTextCard({ text: raw, onRemove }: { text: string; onRemove?: () => void }): React.JSX.Element {
  const [open, setOpen] = React.useState(false)
  const { name, body: text } = splitFilePaste(raw)
  const label = name ?? 'Pasted text'
  const preview = text.trim().replace(/\s+/g, ' ').slice(0, 80)
  const lines = lineCount(text)
  return (
    <>
      <div className="relative" data-testid="pasted-text-card">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`View ${label}, ${lines} lines`}
          className="flex w-[200px] flex-col gap-0.5 rounded-sm border border-border bg-bg-2 px-2 py-1.5 text-left hover:border-border-strong"
        >
          <span className="flex items-center gap-1 text-xs text-fg-2">
            <FileText size={12} aria-hidden /> <span className="truncate">{label}</span> · {lines} lines
          </span>
          <span className="line-clamp-2 break-all text-xs text-fg-3">{preview}</span>
        </button>
        {onRemove ? (
          <button
            type="button"
            aria-label={`Remove ${label}`}
            onClick={onRemove}
            className="absolute -right-1.5 -top-1.5 grid h-4 w-4 place-items-center rounded-full border border-border bg-bg-2 text-fg-2 hover:text-fg"
          >
            <X size={10} aria-hidden />
          </button>
        ) : null}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        {/* Esc closes the modal only: stop it before the global "Esc interrupts a running reply" listener. */}
        <DialogContent className="max-w-[760px]" onEscapeKeyDown={(e) => e.stopPropagation()}>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>{lines} lines</DialogDescription>
          <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-words rounded-sm border border-border bg-bg-1 p-3 font-mono text-xs text-fg-2">
            {text}
          </pre>
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void navigator.clipboard.writeText(text).then(() => toast.success('Copied'))
              }}
            >
              <Copy size={12} aria-hidden /> Copy
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

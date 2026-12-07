import { Square } from 'lucide-react'
import { Button } from '@/components/ui'
import { selectIsRunning } from '@/features/chat/model/selectors'
import { PaletteTrigger } from '@/features/palette/PaletteTrigger'
import { TabStrip } from '@/features/tabs/TabStrip'
import { useChatStore } from '@/stores/chat-store'
import { useWorkspaceStore } from '@/stores/workspace-store'

const drag = { WebkitAppRegion: 'drag' } as React.CSSProperties
const noDrag = { WebkitAppRegion: 'no-drag' } as React.CSSProperties

/**
 * 40px title bar. The native titleBarOverlay draws the window controls over the right edge, so the
 * right padding follows `env(titlebar-area-width)`. Left to right: label, tab strip (+), drag gap, palette, Interrupt.
 */
export function TitleBar(): React.JSX.Element {
  const convId = useWorkspaceStore((s) => s.activeConvId)
  const conv = useChatStore((s) => (convId ? s.convs[convId] : undefined))
  const interrupt = useChatStore((s) => s.interrupt)
  const running = conv ? selectIsRunning(conv) : false

  return (
    <header
      data-testid="title-bar"
      style={{ ...drag, paddingRight: 'calc(100vw - env(titlebar-area-width, 100vw))' }}
      className="flex h-10 shrink-0 items-center gap-3 border-b border-border bg-bg-0 pl-3"
    >
      <span className="flex shrink-0 items-center gap-2 text-sm uppercase text-fg">
        <svg aria-hidden width="20" height="20" viewBox="0 0 96 96">
          <rect width="96" height="96" className="fill-accent-from" />
          <path d="M28 18h52v18H28zM16 39h18v18H16zM22 60h52v18H22z" className="fill-bg-0" />
        </svg>
        <span>
          claudrift<span className="text-accent-from">.</span>
        </span>
      </span>
      <TabStrip />
      <div data-testid="title-drag-gap" aria-hidden className="h-full min-w-4 flex-1" style={drag} />
      <div className="flex shrink-0 items-center gap-2" style={noDrag}>
        <PaletteTrigger />
        {running && convId && (
          <Button variant="danger" size="sm" onClick={() => void interrupt(convId)} aria-label="Interrupt">
            <Square size={12} aria-hidden /> Interrupt
          </Button>
        )}
      </div>
    </header>
  )
}

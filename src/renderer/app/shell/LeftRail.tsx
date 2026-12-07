import { Blocks, Bot, CalendarClock, ChartColumn, FileText, GitBranch, LifeBuoy, MessagesSquare, Plug, Settings, SlidersHorizontal, Sparkles, Webhook } from 'lucide-react'
import { Tooltip } from '@/components/ui'
import { cn } from '@/lib/cn'
import type { AppView } from '@/stores/workspace-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { ProjectPicker } from './ProjectPicker'
import { SessionList } from './SessionList'

/** Icon-only nav button. The label stays in the DOM (sr-only) so it is the accessible name and the visible tooltip. */
function RailButton({
  view,
  label,
  icon: Icon,
  disabled
}: {
  view: AppView
  label: string
  icon: typeof Settings
  disabled?: boolean
}): React.JSX.Element {
  const active = useWorkspaceStore((s) => s.view === view)
  const setView = useWorkspaceStore((s) => s.setView)
  return (
    <Tooltip content={label} side="right">
      <button
        type="button"
        disabled={disabled}
        aria-current={active ? 'page' : undefined}
        onClick={() => setView(view)}
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-sm text-fg-3 outline-none transition-colors duration-fast hover:bg-bg-3 hover:text-fg focus-visible:ring-2 focus-visible:ring-accent-to disabled:opacity-45',
          active && 'bg-fg text-bg-0 hover:bg-fg hover:text-bg-0'
        )}
      >
        <Icon size={17} aria-hidden />
        <span className="sr-only">{label}</span>
      </button>
    </Tooltip>
  )
}

export function LeftRail({ disabled }: { disabled?: boolean }): React.JSX.Element {
  return (
    <aside data-testid="left-rail" className="flex shrink-0 border-r border-border bg-bg-1">
      <div className="flex w-[52px] shrink-0 flex-col items-center gap-1 border-r border-border py-2">
        <nav aria-label="Main" className="flex flex-col items-center gap-1">
          <RailButton view="chat" label="Sessions" icon={MessagesSquare} />
          <RailButton view="mcp" label="MCP" icon={Plug} />
          <RailButton view="plugins" label="Plugins" icon={Blocks} />
          <RailButton view="skills" label="Skills" icon={Sparkles} />
          <RailButton view="agents" label="Agents" icon={Bot} />
          <RailButton view="hooks" label="Hooks" icon={Webhook} />
          <RailButton view="memory" label="Memory" icon={FileText} />
          <RailButton view="usage" label="Usage" icon={ChartColumn} />
          <RailButton view="git" label="Git" icon={GitBranch} />
          <RailButton view="schedule" label="Schedule" icon={CalendarClock} />
        </nav>
        <div className="mt-auto flex flex-col items-center gap-1">
          <RailButton view="assistant" label="Assistant" icon={LifeBuoy} />
          <RailButton view="settings" label="Settings" icon={Settings} />
          <RailButton view="preferences" label="Preferences" icon={SlidersHorizontal} />
        </div>
      </div>
      <div className="flex w-[248px] min-w-0 flex-col">
        <ProjectPicker />
        <SessionList disabled={disabled} />
      </div>
    </aside>
  )
}

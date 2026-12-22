import * as React from 'react'
import type { ChatItem } from './model/types'
import { CopyMessageButton } from './CopyMessageButton'
import { StreamingText } from './StreamingText'
import { ThinkingBlock } from './ThinkingBlock'

type AssistantItem = Extract<ChatItem, { kind: 'assistant' }>

function AssistantMessageImpl({ item }: { item: AssistantItem }): React.JSX.Element {
  const lastIdx = item.parts.length - 1
  const copyText = item.parts
    .filter((p) => p.kind !== 'thinking')
    .map((p) => p.text)
    .join('\n\n')
  return (
    <div data-testid="assistant-message" className="group relative flex flex-col gap-2">
      <div aria-hidden className="ccw-who text-fg-3" data-who="Claude" />
      {item.parts.map((p, i) => {
        if (p.kind === 'thinking') {
          return (
            <ThinkingBlock
              key={i}
              text={p.text}
              active={item.streaming && p.endedAt === undefined}
              {...(p.startedAt !== undefined ? { startedAt: p.startedAt } : {})}
              {...(p.endedAt !== undefined ? { endedAt: p.endedAt } : {})}
            />
          )
        }
        return <StreamingText key={i} text={p.text} streaming={item.streaming && i === lastIdx} />
      })}
      {copyText && !item.streaming ? (
        <div className="absolute right-1.5 top-0 opacity-0 transition-opacity duration-fast focus-within:opacity-100 group-hover:opacity-100">
          <CopyMessageButton text={copyText} />
        </div>
      ) : null}
    </div>
  )
}

export const AssistantMessage = React.memo(AssistantMessageImpl)

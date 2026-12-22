import * as React from 'react'
import type { ImageAttachment } from '@shared/ipc'
import { dataUrl } from './attachments'
import { PastedTextCard } from './PastedTextCard'
import { CopyMessageButton } from './CopyMessageButton'

export function UserMessage({
  text,
  images,
  pastes,
  children
}: {
  text: string
  images?: ImageAttachment[]
  pastes?: string[]
  /** Hover actions, shown at the top right (e.g. rewind). */
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <div
      data-testid="user-message"
      className="group relative border-b border-border pb-4 pt-1 text-lg leading-[1.5] text-fg"
    >
      <div aria-hidden className="ccw-who mb-1.5 text-accent-text" data-who="You" />
      {images?.length ? (
        <div className="mb-2 flex flex-wrap gap-2" data-testid="user-images">
          {images.map((img, i) => (
            <img
              key={i}
              src={dataUrl(img)}
              alt={`Attached image ${i + 1}`}
              className="max-h-40 max-w-[240px] rounded-sm border border-border object-contain"
            />
          ))}
        </div>
      ) : null}
      {pastes?.length ? (
        <div className="mb-2 flex flex-wrap gap-2" data-testid="user-pastes">
          {pastes.map((p, i) => (
            <PastedTextCard key={i} text={p} />
          ))}
        </div>
      ) : null}
      {text ? <p className="m-0 whitespace-pre-wrap break-words">{text}</p> : null}
      {text || children ? (
        <div className="absolute right-1.5 top-1.5 flex items-center gap-0.5 opacity-0 transition-opacity duration-fast focus-within:opacity-100 group-hover:opacity-100">
          {text ? <CopyMessageButton text={text} /> : null}
          {children}
        </div>
      ) : null}
    </div>
  )
}

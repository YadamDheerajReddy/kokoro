// Avatar window: the sprite at the bottom of a transparent, click-through window, and the
// speech bubble above it. Main grows the window upward while a bubble is open.
import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  AvatarState,
  AvatarStatePayload,
  BubbleAction,
  BubbleShowPayload
} from '@shared/types'
import { BUBBLE_GAP, SPRITE_PX, SPRITE_SIDE_PAD } from '@shared/avatarLayout'
import { Sprite } from './Sprite'
import { Bubble } from './Bubble'
import { useAvatarPointer } from './useAvatarPointer'

const BLINK_MIN_MS = 3000
const BLINK_MAX_MS = 7000

export default function App(): React.JSX.Element | null {
  const [state, setState] = useState<AvatarStatePayload | null>(null)
  const [oneShot, setOneShot] = useState<AvatarState | null>(null)
  const [bubble, setBubble] = useState<BubbleShowPayload | null>(null)
  const pointer = useAvatarPointer()
  const bubbleHover = useRef(false)

  useEffect(() => {
    const offState = window.kokoro.on('avatar:state', setState)
    const offShow = window.kokoro.on('bubble:show', setBubble)
    const offHide = window.kokoro.on('bubble:hide', ({ id }) =>
      setBubble((b) => (b && b.id === id ? null : b))
    )
    void window.kokoro.avatar.getState().then(setState)
    return () => {
      offState()
      offShow()
      offHide()
    }
  }, [])

  // When the bubble goes away, shrink the window back and drop mouse capture if the cursor
  // was on the bubble (mouseleave never fires for a removed element).
  useEffect(() => {
    if (bubble) return
    void window.kokoro.avatar.bubbleSize(0)
    if (bubbleHover.current && !pointer.isHovering()) {
      void window.kokoro.avatar.setInteractive(false)
    }
    bubbleHover.current = false
  }, [bubble, pointer])

  // Random blink every 3–7 s, layered over the idle loop (UI/UX Brief §2.2).
  useEffect(() => {
    if (!state || state.base !== 'idle') return
    let timer: number
    const schedule = (): void => {
      timer = window.setTimeout(
        () => {
          setOneShot((cur) => cur ?? 'blink')
          schedule()
        },
        BLINK_MIN_MS + Math.random() * (BLINK_MAX_MS - BLINK_MIN_MS)
      )
    }
    schedule()
    return () => window.clearTimeout(timer)
  }, [state])

  const endOneShot = useCallback(() => setOneShot(null), [])

  const respond = useCallback(
    (id: string, action: BubbleAction, value?: string, typed?: boolean) => {
      void window.kokoro.bubble.respond({ id, action, value, typed })
    },
    []
  )

  const onBubbleHover = useCallback(
    (hovering: boolean) => {
      bubbleHover.current = hovering
      if (hovering) void window.kokoro.avatar.setInteractive(true)
      else if (!pointer.isHovering()) void window.kokoro.avatar.setInteractive(false)
    },
    [pointer]
  )

  const onBubbleSize = useCallback((h: number) => void window.kokoro.avatar.bubbleSize(h), [])

  if (!state) return null
  const size = SPRITE_PX * state.scale
  const shown = oneShot && state.base === 'idle' ? oneShot : state.base
  const sideStyle = state.side === 'right' ? { right: SPRITE_SIDE_PAD } : { left: SPRITE_SIDE_PAD }

  return (
    <>
      {bubble && (
        <div
          className="bubble-anchor"
          style={{
            bottom: size + BUBBLE_GAP,
            ...(state.side === 'right' ? { right: 4 } : { left: 4 })
          }}
        >
          <Bubble
            key={bubble.id}
            bubble={bubble}
            side={state.side}
            tailOffset={SPRITE_SIDE_PAD - 4 + size / 2}
            reducedMotion={state.reducedMotion}
            onRespond={(action, value, typed) => respond(bubble.id, action, value, typed)}
            onHover={onBubbleHover}
            onSize={onBubbleSize}
          />
        </div>
      )}
      <div
        className={`sprite-hit ${state.backoff ? 'sprite-backoff' : ''}`}
        style={{ bottom: 0, width: size, height: size, ...sideStyle }}
        {...pointer.handlers}
      >
        <Sprite
          state={shown}
          scale={state.scale}
          reducedMotion={state.reducedMotion}
          onOneShotEnd={endOneShot}
        />
      </div>
    </>
  )
}

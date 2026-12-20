// Avatar window: the sprite at the bottom-right of a transparent, click-through window.
// The speech bubble is added in Phase 2.
import { useCallback, useEffect, useState } from 'react'
import type { AvatarState, AvatarStatePayload } from '@shared/types'
import { spriteBox } from '@shared/avatarLayout'
import { Sprite } from './Sprite'
import { useAvatarPointer } from './useAvatarPointer'

const BLINK_MIN_MS = 3000
const BLINK_MAX_MS = 7000

export default function App(): React.JSX.Element | null {
  const [state, setState] = useState<AvatarStatePayload | null>(null)
  const [oneShot, setOneShot] = useState<AvatarState | null>(null)
  const pointer = useAvatarPointer()

  useEffect(() => {
    const off = window.kokoro.on('avatar:state', setState)
    void window.kokoro.avatar.getState().then(setState)
    return off
  }, [])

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

  if (!state) return null
  const box = spriteBox(state.scale)
  const shown = oneShot ?? state.oneShot ?? state.base

  return (
    <div
      className="sprite-hit"
      style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
      {...pointer}
    >
      <Sprite
        state={shown}
        scale={state.scale}
        reducedMotion={state.reducedMotion}
        onOneShotEnd={endOneShot}
      />
    </div>
  )
}

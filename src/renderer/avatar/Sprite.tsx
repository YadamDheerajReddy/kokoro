// Sprite-sheet animation with CSS steps() (UI/UX Brief §2.2). One horizontal PNG strip per state;
// one-shot states call onOneShotEnd when they finish so the caller can return to the base state.
import type { AvatarState } from '@shared/types'
import { SPRITE_PX } from '@shared/avatarLayout'
import idleUrl from '../assets/sprites/kokoro_idle.png'
import blinkUrl from '../assets/sprites/kokoro_blink.png'
import talkUrl from '../assets/sprites/kokoro_talk.png'

interface Sheet {
  src: string
  frames: number
  fps: number
  loop: boolean
}

// More states (talk, celebrate, sleeping, focus…) are added as their phases arrive.
const SHEETS: Partial<Record<AvatarState, Sheet>> = {
  idle: { src: idleUrl, frames: 4, fps: 4, loop: true },
  blink: { src: blinkUrl, frames: 3, fps: 10, loop: false },
  talk: { src: talkUrl, frames: 4, fps: 8, loop: true }
}

export const HAS_SHEET = (s: AvatarState): boolean => s in SHEETS

interface Props {
  state: AvatarState
  scale: number
  reducedMotion: boolean
  onOneShotEnd?: () => void
}

export function Sprite({ state, scale, reducedMotion, onOneShotEnd }: Props): React.JSX.Element {
  const sheet = SHEETS[state] ?? SHEETS.idle!
  const size = SPRITE_PX * scale
  const still = reducedMotion && sheet.loop // reduced motion: no idle bob

  const style = {
    width: size,
    height: size,
    backgroundImage: `url(${sheet.src})`,
    backgroundSize: `${sheet.frames * size}px ${size}px`,
    '--frames': sheet.frames,
    '--size': `${size}px`,
    animation: still
      ? 'none'
      : `kokoro-play ${sheet.frames / sheet.fps}s steps(${sheet.frames}) ${sheet.loop ? 'infinite' : '1'}`
  } as React.CSSProperties

  return (
    <div
      key={state} // restart the animation whenever the state changes
      className="sprite"
      style={style}
      role="img"
      aria-label={`Kokoro (${state})`}
      onAnimationEnd={() => !sheet.loop && onOneShotEnd?.()}
    />
  )
}

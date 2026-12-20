// Where the sprite sits inside the avatar window. Shared so main (clamping, panel anchoring)
// and the renderer (drawing) always agree.
import { AVATAR_WINDOW } from './constants'
import type { AvatarSide } from './types'

export const SPRITE_PX = 32
export const SPRITE_SIDE_PAD = 8
/** Bubble width limit (UI/UX Brief §3.1). */
export const BUBBLE_MAX_W = 240
/** Gap between the bubble's tail and the top of the sprite. */
export const BUBBLE_GAP = 6
/** Tallest the avatar window may grow to fit a bubble. */
export const AVATAR_MAX_H = 520

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface SpriteLayout {
  /** Current window height (grows while a bubble is open). */
  height?: number
  side?: AvatarSide
}

/** Sprite box relative to the avatar window's top-left. Feet touch the window's bottom edge. */
export function spriteBox(scale: number, layout: SpriteLayout = {}): Box {
  const size = SPRITE_PX * scale
  const height = layout.height ?? AVATAR_WINDOW.height
  const side = layout.side ?? 'right'
  return {
    x: side === 'right' ? AVATAR_WINDOW.width - size - SPRITE_SIDE_PAD : SPRITE_SIDE_PAD,
    y: height - size,
    width: size,
    height: size
  }
}

/** Window height needed to show a bubble of `bubbleHeight` above the sprite. */
export function windowHeightFor(scale: number, bubbleHeight: number): number {
  if (bubbleHeight <= 0) return AVATAR_WINDOW.height
  const needed = SPRITE_PX * scale + BUBBLE_GAP + Math.ceil(bubbleHeight)
  return Math.min(AVATAR_MAX_H, Math.max(AVATAR_WINDOW.height, needed))
}

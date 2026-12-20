// Where the sprite sits inside the avatar window. Shared so main (clamping, panel anchoring)
// and the renderer (drawing) always agree.
import { AVATAR_WINDOW } from './constants'

export const SPRITE_PX = 32
export const SPRITE_RIGHT_PAD = 8

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** Sprite box relative to the avatar window's top-left. Feet touch the window's bottom edge. */
export function spriteBox(scale: number): Box {
  const size = SPRITE_PX * scale
  return {
    x: AVATAR_WINDOW.width - size - SPRITE_RIGHT_PAD,
    y: AVATAR_WINDOW.height - size,
    width: size,
    height: size
  }
}

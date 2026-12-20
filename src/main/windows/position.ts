// Pure positioning maths for the avatar window (TRD §4.1, App Flow §2 edge cases).
// Only the sprite must stay on screen — the transparent rest of the window may hang off an edge.
import type { Box } from '@shared/avatarLayout'

export interface Point {
  x: number
  y: number
}

export interface WorkArea extends Box {
  id: number
}

const centerOf = (b: Box): Point => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 })

const contains = (area: Box, p: Point): boolean =>
  p.x >= area.x && p.x < area.x + area.width && p.y >= area.y && p.y < area.y + area.height

function distanceToArea(area: Box, p: Point): number {
  const dx = Math.max(area.x - p.x, 0, p.x - (area.x + area.width))
  const dy = Math.max(area.y - p.y, 0, p.y - (area.y + area.height))
  return Math.hypot(dx, dy)
}

/** Absolute sprite rectangle for a window at `win` with the sprite at `sprite` (window-relative). */
export function spriteOnScreen(win: Point, sprite: Box): Box {
  return { x: win.x + sprite.x, y: win.y + sprite.y, width: sprite.width, height: sprite.height }
}

/** The work area that holds the sprite's centre, or the nearest one if it is off every screen. */
export function areaForSprite(spriteAbs: Box, areas: WorkArea[]): WorkArea {
  if (areas.length === 0) throw new Error('No displays')
  const c = centerOf(spriteAbs)
  const holding = areas.find((a) => contains(a, c))
  if (holding) return holding
  return areas.reduce((best, a) => (distanceToArea(a, c) < distanceToArea(best, c) ? a : best))
}

/** True when the sprite's centre is on some display. */
export function isSpriteVisible(win: Point, sprite: Box, areas: WorkArea[]): boolean {
  const c = centerOf(spriteOnScreen(win, sprite))
  return areas.some((a) => contains(a, c))
}

/**
 * Window position that keeps the whole sprite inside one work area (the one holding it, or the
 * nearest). Returns integers because BrowserWindow.setPosition needs them.
 */
export function clampWindowPosition(
  win: Point,
  sprite: Box,
  areas: WorkArea[]
): Point & { displayId: number } {
  const abs = spriteOnScreen(win, sprite)
  const area = areaForSprite(abs, areas)
  const maxX = area.x + area.width - sprite.width
  const maxY = area.y + area.height - sprite.height
  const sx = Math.min(Math.max(abs.x, area.x), maxX)
  const sy = Math.min(Math.max(abs.y, area.y), maxY)
  return { x: Math.round(sx - sprite.x), y: Math.round(sy - sprite.y), displayId: area.id }
}

/** Default spot: sprite in the bottom-right corner of the work area, `margin` px in. */
export function defaultWindowPosition(area: WorkArea, sprite: Box, margin: number): Point {
  return {
    x: Math.round(area.x + area.width - margin - sprite.width - sprite.x),
    y: Math.round(area.y + area.height - margin - sprite.height - sprite.y)
  }
}

/**
 * Start-up placement (App Flow §2): restore the saved spot if its sprite is still on a screen
 * (clamped), otherwise reset to the bottom-right of the primary display.
 */
export function initialWindowPosition(
  saved: Point | null,
  sprite: Box,
  areas: WorkArea[],
  primary: WorkArea,
  margin: number
): Point {
  if (saved && isSpriteVisible(saved, sprite, areas)) {
    const { x, y } = clampWindowPosition(saved, sprite, areas)
    return { x, y }
  }
  return defaultWindowPosition(primary, sprite, margin)
}

/** Panel anchored above the sprite, right-aligned with it, kept inside the same work area. */
export function panelPosition(
  spriteAbs: Box,
  panel: { width: number; height: number },
  areas: WorkArea[],
  gap = 8
): Point {
  const area = areaForSprite(spriteAbs, areas)
  let x = spriteAbs.x + spriteAbs.width - panel.width
  let y = spriteAbs.y - panel.height - gap
  // Not enough room above (sprite near the top) → open below instead.
  if (y < area.y) y = spriteAbs.y + spriteAbs.height + gap
  x = Math.min(Math.max(x, area.x), area.x + area.width - panel.width)
  y = Math.min(Math.max(y, area.y), area.y + area.height - panel.height)
  return { x: Math.round(x), y: Math.round(y) }
}

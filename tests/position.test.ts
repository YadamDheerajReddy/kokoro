import { describe, expect, it } from 'vitest'
import {
  clampWindowPosition,
  defaultWindowPosition,
  initialWindowPosition,
  isSpriteVisible,
  panelPosition,
  spriteOnScreen,
  type WorkArea
} from '../src/main/windows/position'
import { spriteBox } from '../src/shared/avatarLayout'
import { AVATAR_WINDOW } from '../src/shared/constants'

// 1920×1080 laptop with a 48 px taskbar at the bottom, plus a 2560×1440 monitor to its right.
const laptop: WorkArea = { id: 1, x: 0, y: 0, width: 1920, height: 1032 }
const monitor: WorkArea = { id: 2, x: 1920, y: -200, width: 2560, height: 1400 }
const sprite = spriteBox(3) // 96×96 at the window's bottom-right

describe('spriteBox', () => {
  it('puts the feet on the bottom edge of the avatar window', () => {
    expect(sprite.y + sprite.height).toBe(AVATAR_WINDOW.height)
    expect(sprite.width).toBe(96)
    expect(spriteBox(4).width).toBe(128)
  })
})

describe('defaultWindowPosition', () => {
  it('places the sprite 12 px from the bottom-right of the work area (above the taskbar)', () => {
    const pos = defaultWindowPosition(laptop, sprite, 12)
    const abs = spriteOnScreen(pos, sprite)
    expect(abs.x + abs.width).toBe(1920 - 12)
    expect(abs.y + abs.height).toBe(1032 - 12)
  })

  it('respects a taskbar on the left/top via the work area origin', () => {
    const leftBar: WorkArea = { id: 3, x: 60, y: 0, width: 1860, height: 1080 }
    const abs = spriteOnScreen(defaultWindowPosition(leftBar, sprite, 12), sprite)
    expect(abs.x + abs.width).toBe(60 + 1860 - 12)
    expect(abs.y + abs.height).toBe(1080 - 12)
  })
})

describe('clampWindowPosition', () => {
  it('leaves a position that is fully on screen unchanged', () => {
    expect(clampWindowPosition({ x: 500, y: 400 }, sprite, [laptop])).toEqual({
      x: 500,
      y: 400,
      displayId: 1
    })
  })

  it('pulls a sprite dragged past the right edge back inside', () => {
    const pos = clampWindowPosition({ x: 1900, y: 400 }, sprite, [laptop])
    const abs = spriteOnScreen(pos, sprite)
    expect(abs.x + abs.width).toBe(1920)
  })

  it('pulls a sprite below the taskbar back above it', () => {
    const pos = clampWindowPosition({ x: 500, y: 1000 }, sprite, [laptop])
    expect(spriteOnScreen(pos, sprite).y + sprite.height).toBe(1032)
  })

  it('lets the transparent part of the window hang off the left edge', () => {
    const pos = clampWindowPosition({ x: -200, y: 400 }, sprite, [laptop]) // sprite at x = -44
    expect(spriteOnScreen(pos, sprite).x).toBe(0)
    expect(pos.x).toBeLessThan(0) // window itself is partly off-screen, sprite is not
  })

  it('keeps the sprite on the second monitor when it is there', () => {
    const pos = clampWindowPosition({ x: 3000, y: 500 }, sprite, [laptop, monitor])
    expect(pos).toEqual({ x: 3000, y: 500, displayId: 2 })
  })

  it('moves it onto the nearest display when its monitor is unplugged', () => {
    const pos = clampWindowPosition({ x: 3000, y: 500 }, sprite, [laptop])
    const abs = spriteOnScreen(pos, sprite)
    expect(pos.displayId).toBe(1)
    expect(abs.x + abs.width).toBe(1920)
    expect(abs.y).toBeGreaterThanOrEqual(0)
    expect(abs.y + abs.height).toBeLessThanOrEqual(1032)
  })

  it('handles a position far above every display', () => {
    const abs = spriteOnScreen(clampWindowPosition({ x: 200, y: -5000 }, sprite, [laptop]), sprite)
    expect(abs.y).toBe(0)
  })

  it('returns integers', () => {
    const pos = clampWindowPosition({ x: 10.6, y: 20.4 }, sprite, [laptop])
    expect(Number.isInteger(pos.x) && Number.isInteger(pos.y)).toBe(true)
  })
})

describe('initialWindowPosition', () => {
  it('restores a saved position that is still visible', () => {
    expect(initialWindowPosition({ x: 400, y: 300 }, sprite, [laptop], laptop, 12)).toEqual({
      x: 400,
      y: 300
    })
  })

  it('resets to bottom-right of the primary display when the saved spot is off-screen', () => {
    const saved = { x: 3000, y: 500 } // was on the monitor that is gone now
    expect(initialWindowPosition(saved, sprite, [laptop], laptop, 12)).toEqual(
      defaultWindowPosition(laptop, sprite, 12)
    )
  })

  it('uses the default when nothing is saved', () => {
    expect(initialWindowPosition(null, sprite, [laptop], laptop, 12)).toEqual(
      defaultWindowPosition(laptop, sprite, 12)
    )
  })

  it('isSpriteVisible checks the sprite centre, not the window corner', () => {
    // window corner off-screen to the left but sprite centre visible
    expect(isSpriteVisible({ x: -100, y: 300 }, sprite, [laptop])).toBe(true)
    expect(isSpriteVisible({ x: -300, y: 300 }, sprite, [laptop])).toBe(false)
  })
})

describe('panelPosition', () => {
  const panel = { width: 420, height: 620 }

  it('opens above the sprite, right-aligned with it', () => {
    const abs = spriteOnScreen(defaultWindowPosition(laptop, sprite, 12), sprite)
    const pos = panelPosition(abs, panel, [laptop])
    expect(pos.x + panel.width).toBe(abs.x + abs.width)
    expect(pos.y + panel.height).toBe(abs.y - 8)
  })

  it('opens below when the sprite is near the top of the screen', () => {
    const abs = { x: 800, y: 20, width: 96, height: 96 }
    expect(panelPosition(abs, panel, [laptop]).y).toBe(20 + 96 + 8)
  })

  it('stays inside the work area near the left edge', () => {
    const abs = { x: 10, y: 900, width: 96, height: 96 }
    expect(panelPosition(abs, panel, [laptop]).x).toBe(0)
  })
})

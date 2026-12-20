// Tray icons drawn in code (UI/UX Brief §4): lavender dot = watching, grey dot = paused.
// The headphones (focus) variant arrives with focus blocks in Phase 5.
import { encodePng } from './png'

export type TrayStatus = 'watching' | 'paused'

type RGB = [number, number, number]
const COLORS: Record<TrayStatus, { fill: RGB; ring: RGB }> = {
  watching: { fill: [0x7c, 0x5c, 0xff], ring: [0x2d, 0x21, 0x70] },
  paused: { fill: [0x9a, 0xa0, 0xb4], ring: [0x6b, 0x72, 0x85] }
}

/** PNG of a filled dot with a ring, anti-aliased by 4×4 supersampling. */
export function trayIconPng(status: TrayStatus, size = 32): Buffer {
  const { fill, ring } = COLORS[status]
  const px = new Uint8Array(size * size * 4)
  const c = size / 2
  const outer = size * 0.42
  const inner = outer - Math.max(1.5, size / 14)
  const SS = 4
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let inRing = 0
      let inFill = 0
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const d = Math.hypot(x + (sx + 0.5) / SS - c, y + (sy + 0.5) / SS - c)
          if (d <= inner) inFill++
          else if (d <= outer) inRing++
        }
      }
      const total = inRing + inFill
      if (!total) continue
      const o = (y * size + x) * 4
      for (let k = 0; k < 3; k++)
        px[o + k] = Math.round((fill[k]! * inFill + ring[k]! * inRing) / total)
      px[o + 3] = Math.round((255 * total) / (SS * SS))
    }
  }
  return encodePng(size, size, px)
}

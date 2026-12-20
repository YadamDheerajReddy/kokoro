// Generates Kokoro's placeholder pixel-art sprite sheets (32×32 per frame, horizontal strips)
// using the UI/UX Brief §2.1 palette. Original design: a round lavender blob with dot eyes,
// pink cheeks, tiny feet and a sprout on top. Re-draw them in LibreSprite/Piskel any time —
// just keep the same file names, frame counts and the feet on the bottom rows.
//
//   node scripts/gen-sprites.mjs            → src/renderer/assets/sprites/*.png
//   node scripts/gen-sprites.mjs --preview  → also writes 8× previews to ./out/sprite-preview
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(root, 'src', 'renderer', 'assets', 'sprites')
const SIZE = 32

const C = {
  outline: [0x2d, 0x21, 0x70],
  body: [0xb9, 0xa7, 0xff],
  shade: [0x7c, 0x5c, 0xff],
  cheek: [0xff, 0x9e, 0xb5],
  eye: [0x14, 0x18, 0x24],
  white: [0xff, 0xff, 0xff],
  leaf: [0x6b, 0xcb, 0x77],
  leafDark: [0x2e, 0x7d, 0x4f]
}

// ---------- tiny PNG encoder (RGBA, no dependencies) ----------
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

// ---------- drawing ----------
function newFrame() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(null))
}
function put(f, x, y, color) {
  if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) f[y][x] = color
}

/**
 * One character frame.
 * @param ry   vertical body radius (breathing: 8 squashed … 10 stretched); bottom stays fixed
 * @param rx   horizontal body radius
 * @param eyes 'open' | 'half' | 'closed'
 */
function drawKokoro({ ry, rx, eyes, mouth = 'smile' }) {
  const f = newFrame()
  const bottom = 27.5 // body bottom edge (feet below it never move)
  const cx = 16
  const cy = bottom - ry

  const inside = (x, y) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1

  // feet (fixed baseline rows 27–29)
  for (const fx of [10, 19]) {
    for (let x = fx; x < fx + 4; x++) {
      put(f, x, 27, C.shade)
      put(f, x, 28, C.shade)
      put(f, x, 29, C.outline)
    }
    put(f, fx - 1, 28, C.outline)
    put(f, fx + 4, 28, C.outline)
  }

  // body with outline and lower/right shading
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (!inside(x, y)) continue
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)
      if (edge) {
        put(f, x, y, C.outline)
        continue
      }
      const nx = (x + 0.5 - cx) / rx
      const ny = (y + 0.5 - cy) / ry
      put(f, x, y, ny > 0.62 || nx + ny * 0.6 > 0.95 ? C.shade : C.body)
    }
  }

  // highlight, top-left
  const hx = Math.round(cx - rx * 0.55)
  const hy = Math.round(cy - ry * 0.55)
  put(f, hx, hy, C.white)
  put(f, hx + 1, hy, C.white)
  put(f, hx, hy + 1, C.white)

  // sprout on top of the head
  const top = Math.round(cy - ry) // outline row at the top
  put(f, 16, top - 1, C.leafDark)
  put(f, 16, top - 2, C.leafDark)
  put(f, 14, top - 3, C.leaf)
  put(f, 15, top - 3, C.leaf)
  put(f, 13, top - 4, C.leaf)
  put(f, 14, top - 4, C.leafDark)
  put(f, 17, top - 3, C.leaf)
  put(f, 18, top - 3, C.leaf)
  put(f, 18, top - 4, C.leafDark)
  put(f, 19, top - 4, C.leaf)
  put(f, 16, top - 3, C.leafDark)

  // eyes (2 wide, 3 tall when open) with a sparkle, and cheeks
  const ey = Math.round(cy - 1)
  for (const ex of [12, 19]) {
    if (eyes === 'open') {
      for (let y = ey; y < ey + 3; y++) {
        put(f, ex, y, C.eye)
        put(f, ex + 1, y, C.eye)
      }
      put(f, ex + 1, ey, C.white)
    } else if (eyes === 'half') {
      put(f, ex, ey + 1, C.eye)
      put(f, ex + 1, ey + 1, C.eye)
      put(f, ex, ey + 2, C.eye)
      put(f, ex + 1, ey + 2, C.eye)
    } else {
      put(f, ex - 1, ey + 2, C.eye)
      put(f, ex, ey + 2, C.eye)
      put(f, ex + 1, ey + 2, C.eye)
      put(f, ex + 2, ey + 2, C.eye)
    }
  }
  put(f, 10, ey + 3, C.cheek)
  put(f, 11, ey + 3, C.cheek)
  put(f, 21, ey + 3, C.cheek)
  put(f, 22, ey + 3, C.cheek)

  // mouth: tiny smile, or open (talking)
  if (mouth === 'open') {
    put(f, 15, ey + 4, C.outline)
    put(f, 16, ey + 4, C.outline)
    put(f, 15, ey + 5, C.cheek)
    put(f, 16, ey + 5, C.cheek)
    put(f, 14, ey + 5, C.outline)
    put(f, 17, ey + 5, C.outline)
    put(f, 15, ey + 6, C.outline)
    put(f, 16, ey + 6, C.outline)
  } else if (mouth === 'small') {
    put(f, 15, ey + 4, C.outline)
    put(f, 16, ey + 4, C.outline)
    put(f, 15, ey + 5, C.outline)
    put(f, 16, ey + 5, C.outline)
  } else {
    put(f, 15, ey + 4, C.outline)
    put(f, 16, ey + 4, C.outline)
  }

  return f
}

function sheet(frames, scale = 1) {
  const w = SIZE * frames.length * scale
  const h = SIZE * scale
  const buf = Buffer.alloc(w * h * 4)
  frames.forEach((f, i) => {
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const c = f[y][x]
        if (!c) continue
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const px = (i * SIZE + x) * scale + sx
            const py = y * scale + sy
            const o = (py * w + px) * 4
            buf[o] = c[0]
            buf[o + 1] = c[1]
            buf[o + 2] = c[2]
            buf[o + 3] = 255
          }
        }
      }
    }
  })
  return encodePng(w, h, buf)
}

const sheets = {
  // idle: 4 frames, gentle breathing bob (UI/UX Brief §2.2)
  kokoro_idle: [
    drawKokoro({ ry: 9, rx: 11, eyes: 'open' }),
    drawKokoro({ ry: 8.5, rx: 11.4, eyes: 'open' }),
    drawKokoro({ ry: 9, rx: 11, eyes: 'open' }),
    drawKokoro({ ry: 9.5, rx: 10.7, eyes: 'open' })
  ],
  // blink: 3 frames, one-shot
  // talk: 4 frames, loops while a bubble is open
  kokoro_talk: [
    drawKokoro({ ry: 9, rx: 11, eyes: 'open', mouth: 'small' }),
    drawKokoro({ ry: 9.5, rx: 10.8, eyes: 'open', mouth: 'open' }),
    drawKokoro({ ry: 9, rx: 11, eyes: 'open', mouth: 'smile' }),
    drawKokoro({ ry: 9.5, rx: 10.8, eyes: 'open', mouth: 'open' })
  ],
  kokoro_blink: [
    drawKokoro({ ry: 9, rx: 11, eyes: 'half' }),
    drawKokoro({ ry: 9, rx: 11, eyes: 'closed' }),
    drawKokoro({ ry: 9, rx: 11, eyes: 'half' })
  ]
}

mkdirSync(OUT, { recursive: true })
const preview = process.argv.includes('--preview')
for (const [name, frames] of Object.entries(sheets)) {
  writeFileSync(join(OUT, `${name}.png`), sheet(frames))
  if (preview) {
    const dir = join(root, 'out', 'sprite-preview')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, `${name}@8x.png`), sheet(frames, 8))
  }
  console.log(`wrote ${name}.png (${frames.length} frames)`)
}

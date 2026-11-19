// Generates the Android launcher icons and splash screens: a teal "done ring" glyph on paper.
// Run after `npx cap add android`:  node scripts/make-android-icons.mjs
// Pure Node (no image libraries). Output is committed, so CI never needs to run this.
import { deflateSync } from 'node:zlib'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const RES = 'android/app/src/main/res'
if (!existsSync(RES)) throw new Error(`${RES} not found. Run "npx cap add android" first.`)

const PAPER = [0xfa, 0xf7, 0xf2]
const TEAL = [0x0f, 0x76, 0x6e]

function crc32(buf) {
  let crc = 0xffffffff
  for (const b of buf) {
    let c = (crc ^ b) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
function encodePng(w, h, rgba) {
  const stride = w * 4
  const raw = Buffer.alloc((stride + 1) * h)
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

// The glyph lives in a unit square (0..1), centred, inside the adaptive-icon safe zone.
const RING_OUT = 0.3
const RING_IN = 0.225
const CHECK = [
  [0.4, 0.5],
  [0.475, 0.575],
  [0.62, 0.42],
]
const CHECK_HALF = 0.025

function segDist(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax
  const dy = by - ay
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}
function inGlyph(u, v) {
  const d = Math.hypot(u - 0.5, v - 0.5)
  if (d <= RING_OUT && d >= RING_IN) return true
  return (
    segDist(u, v, CHECK[0], CHECK[1]) <= CHECK_HALF ||
    segDist(u, v, CHECK[1], CHECK[2]) <= CHECK_HALF
  )
}

/**
 * Render a w x h image. `scale` is the glyph's unit-square size in pixels (relative to min(w,h)),
 * `bg` an RGB colour or null for a transparent canvas, `shape` clips the result.
 */
function render(w, h, { scale, bg, shape = 'none' }) {
  const S = Math.min(w, h) * scale
  const out = Buffer.alloc(w * h * 4)
  const N = 4 // 4x4 supersampling for smooth edges
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let g = 0
      let m = 0
      for (let sy = 0; sy < N; sy++) {
        for (let sx = 0; sx < N; sx++) {
          const px = x + (sx + 0.5) / N
          const py = y + (sy + 0.5) / N
          if (inGlyph((px - w / 2) / S + 0.5, (py - h / 2) / S + 0.5)) g++
          const nx = px / w - 0.5
          const ny = py / h - 0.5
          if (
            shape === 'circle'
              ? Math.hypot(nx, ny) <= 0.5
              : shape === 'rounded'
                ? roundedIn(nx, ny)
                : true
          )
            m++
        }
      }
      const gc = g / (N * N)
      const mc = m / (N * N)
      // Glyph over background, then clipped by the shape.
      const bgA = bg ? 1 : 0
      const a = gc + bgA * (1 - gc)
      const i = (y * w + x) * 4
      for (let c = 0; c < 3; c++) {
        const col = a === 0 ? 0 : (TEAL[c] * gc + (bg ? bg[c] : 0) * bgA * (1 - gc)) / a
        out[i + c] = Math.round(col)
      }
      out[i + 3] = Math.round(a * mc * 255)
    }
  }
  return encodePng(w, h, out)
}
function roundedIn(nx, ny) {
  const r = 0.18
  const ax = Math.max(Math.abs(nx) - (0.5 - r), 0)
  const ay = Math.max(Math.abs(ny) - (0.5 - r), 0)
  return Math.hypot(ax, ay) <= r
}

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }
for (const [name, d] of Object.entries(DENSITIES)) {
  const dir = join(RES, `mipmap-${name}`)
  const legacy = Math.round(48 * d)
  const adaptive = Math.round(108 * d)
  writeFileSync(
    join(dir, 'ic_launcher.png'),
    render(legacy, legacy, { scale: 1.2, bg: PAPER, shape: 'rounded' }),
  )
  writeFileSync(
    join(dir, 'ic_launcher_round.png'),
    render(legacy, legacy, { scale: 1.2, bg: PAPER, shape: 'circle' }),
  )
  // Adaptive foreground: transparent, glyph inside the 66dp safe zone of the 108dp canvas.
  writeFileSync(
    join(dir, 'ic_launcher_foreground.png'),
    render(adaptive, adaptive, { scale: 1, bg: null }),
  )
}

// Splash screens: keep each file's existing dimensions, redraw as paper with a centred glyph.
for (const dir of readdirSync(RES).filter((n) => n.startsWith('drawable') && !n.endsWith('v24'))) {
  const file = join(RES, dir, 'splash.png')
  if (!existsSync(file)) continue
  const head = readFileSync(file).subarray(16, 24)
  const w = head.readUInt32BE(0)
  const h = head.readUInt32BE(4)
  writeFileSync(file, render(w, h, { scale: 0.5, bg: PAPER }))
}
console.log('Android icons and splash screens written.')

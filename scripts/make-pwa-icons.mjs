// Generates the PWA / web icons from the same glyph as the Android launcher (teal done-ring on paper).
// Run: node scripts/make-pwa-icons.mjs   (pure Node; output in public/ is committed)
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PAPER, TEAL, render } from './lib/glyph.mjs'

const OUT = 'public'
const png = (size, opts) => render(size, size, opts)

// "any": rounded paper tile, glyph at the same proportion as the Android legacy icon.
for (const size of [192, 512]) {
  writeFileSync(
    join(OUT, `icon-${size}.png`),
    png(size, { scale: 1.2, bg: PAPER, shape: 'rounded' }),
  )
  // "maskable": full-bleed paper; the ring (72% of the canvas) sits inside the 80% safe zone.
  writeFileSync(join(OUT, `icon-maskable-${size}.png`), png(size, { scale: 1.2, bg: PAPER }))
}
// iOS rounds the corners itself and wants an opaque, full-bleed square.
writeFileSync(join(OUT, 'apple-touch-icon.png'), png(180, { scale: 1.2, bg: PAPER }))

// favicon.ico: PNG-compressed frames at 16/32/48.
const frames = [16, 32, 48].map((s) => ({
  s,
  data: png(s, { scale: 1.2, bg: PAPER, shape: 'rounded' }),
}))
const head = Buffer.alloc(6)
head.writeUInt16LE(1, 2) // type: icon
head.writeUInt16LE(frames.length, 4)
let offset = 6 + 16 * frames.length
const dir = frames.map(({ s, data }) => {
  const e = Buffer.alloc(16)
  e[0] = s
  e[1] = s
  e.writeUInt16LE(1, 4) // planes
  e.writeUInt16LE(32, 6) // bit depth
  e.writeUInt32LE(data.length, 8)
  e.writeUInt32LE(offset, 12)
  offset += data.length
  return e
})
writeFileSync(join(OUT, 'favicon.ico'), Buffer.concat([head, ...dir, ...frames.map((f) => f.data)]))

// favicon.svg: same geometry on a 0..1 unit square scaled to 64 (ring r=.2625 w=.075, check w=.05).
const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`
const k = 64 * 1.2
const o = 32 - k / 2
const p = (u, v) => `${(o + u * k).toFixed(2)} ${(o + v * k).toFixed(2)}`
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="11.5" fill="${hex(PAPER)}"/>
  <g fill="none" stroke="${hex(TEAL)}" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="32" cy="32" r="${(0.2625 * k).toFixed(2)}" stroke-width="${(0.075 * k).toFixed(2)}"/>
    <path d="M${p(0.4, 0.5)} L${p(0.475, 0.575)} L${p(0.62, 0.42)}" stroke-width="${(0.05 * k).toFixed(2)}"/>
  </g>
</svg>
`
writeFileSync(join(OUT, 'favicon.svg'), svg)
console.log('PWA icons written to public/.')

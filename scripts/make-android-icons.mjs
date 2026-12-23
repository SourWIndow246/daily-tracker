// Generates the Android launcher icons: a teal "done ring" glyph on paper.
// Run from the repo root:  node scripts/make-android-icons.mjs
// Pure Node (no image libraries). Output is committed, so CI never needs to run this.
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PAPER, render } from './lib/glyph.mjs'

const RES = 'android/app/src/main/res'
if (!existsSync(RES)) throw new Error(`${RES} not found. Run this from the repo root.`)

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

console.log('Android icons written.')

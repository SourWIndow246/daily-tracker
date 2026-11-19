// Generates the Android launcher icons and splash screens: a teal "done ring" glyph on paper.
// Run after `npx cap add android`:  node scripts/make-android-icons.mjs
// Pure Node (no image libraries). Output is committed, so CI never needs to run this.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PAPER, render } from './lib/glyph.mjs'

const RES = 'android/app/src/main/res'
if (!existsSync(RES)) throw new Error(`${RES} not found. Run "npx cap add android" first.`)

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

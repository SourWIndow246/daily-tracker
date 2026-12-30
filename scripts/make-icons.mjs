// Makes every app icon, for the web and the phone, from the logo in lib/logo.mjs.
// Run from the repo root: node scripts/make-icons.mjs   (the output is committed)
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { DOT, INK, PAPER, SMALL, WORD } from './lib/logo.mjs'

const scaled = ({ paths, dot: [x, y, r] }, scale) =>
  `<g transform="translate(128 128) scale(${scale}) translate(-128 -128)">` +
  paths.map((d) => `<path fill="${INK}" d="${d}"/>`).join('') +
  `<circle fill="${DOT}" cx="${x}" cy="${y}" r="${r}"/></g>`
const tile = (logo, { scale = 1, round = 0 } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><title>Daily</title>` +
  `<rect width="256" height="256" rx="${round}" fill="${PAPER}"/>${scaled(logo, scale)}</svg>\n`

const browser = await chromium.launch()
const page = await browser.newPage()
async function png(svg, size) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(
    `<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
  )
  return page.screenshot({ omitBackground: true })
}

for (const size of [192, 512]) {
  writeFileSync(`public/icon-${size}.png`, await png(tile(WORD, { round: 48 }), size))
  // Phones may cut these to a circle 80% as wide.
  writeFileSync(`public/icon-maskable-${size}.png`, await png(tile(WORD, { scale: 0.82 }), size))
}
// iOS rounds the corners itself.
writeFileSync('public/apple-touch-icon.png', await png(tile(WORD, { scale: 0.94 }), 180))
const tab = tile(SMALL, { scale: 1.3, round: 48 })
writeFileSync('public/favicon.svg', tab)

const frames = []
for (const size of [16, 32, 48]) frames.push({ size, data: await png(tab, size) })
await browser.close()
const head = Buffer.alloc(6)
head.writeUInt16LE(1, 2)
head.writeUInt16LE(frames.length, 4)
let offset = 6 + 16 * frames.length
const entries = frames.map(({ size, data }) => {
  const e = Buffer.alloc(16)
  e[0] = size
  e[1] = size
  e.writeUInt16LE(1, 4)
  e.writeUInt16LE(32, 6)
  e.writeUInt32LE(data.length, 8)
  e.writeUInt32LE(offset, 12)
  offset += data.length
  return e
})
writeFileSync('public/favicon.ico', Buffer.concat([head, ...entries, ...frames.map((f) => f.data)]))

// Android: vectors. The launcher shows the middle 72 of 108, cut to any shape up to a circle.
const RES = 'android/app/src/main/res'
const circle = ([x, y, r]) =>
  `M${(x - r).toFixed(2)},${y}a${r},${r} 0,1 0,${2 * r} 0a${r},${r} 0,1 0,${-2 * r} 0z`
const vector = (size, view, scale, logo, ink, dot) => `<?xml version="1.0" encoding="utf-8"?>
<!-- Made by scripts/make-icons.mjs. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="${size}dp" android:height="${size}dp" android:viewportWidth="${view}" android:viewportHeight="${view}">
    <group android:pivotX="128" android:pivotY="128" android:scaleX="${scale}" android:scaleY="${scale}" android:translateX="${view / 2 - 128}" android:translateY="${view / 2 - 128}">
${logo.paths.map((d) => `        <path android:fillColor="${ink}" android:pathData="${d}" />`).join('\n')}
        <path android:fillColor="${dot}" android:pathData="${circle(logo.dot)}" />
    </group>
</vector>
`
mkdirSync(`${RES}/drawable`, { recursive: true })
const write = (name, xml) => writeFileSync(`${RES}/drawable/${name}.xml`, xml)
write('ic_launcher_foreground', vector(108, 384, 0.92, WORD, INK, DOT))
write('ic_notice', vector(24, 256, 1.45, SMALL, '#FFFFFFFF', '#FFFFFFFF'))
for (const name of ['ic_launcher', 'ic_launcher_round'])
  writeFileSync(
    `${RES}/mipmap-anydpi-v26/${name}.xml`,
    `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@drawable/ic_launcher_foreground"/>
    <monochrome android:drawable="@drawable/ic_launcher_foreground"/>
</adaptive-icon>
`,
  )
writeFileSync(
  `${RES}/values/ic_launcher_background.xml`,
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">${PAPER.toUpperCase()}</color>
</resources>
`,
)
console.log('Icons written.')

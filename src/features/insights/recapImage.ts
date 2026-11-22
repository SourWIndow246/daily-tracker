import { isNative } from '@/core/platform'
import { formatMoney } from '@/core/settings'
import { formatHours } from './recap.slides'
import type { Recap } from './recap.logic'

export const IMAGE_W = 1080
export const IMAGE_H = 1920
export const TAGLINE = 'Your day, in your pocket.'

export interface Tile {
  label: string
  value: string
}

/**
 * The totals that go on the share image, most important first. Numbers only: no habit names,
 * no journal text, no cycle data, nothing the person typed.
 */
export function recapTiles(r: Recap): Tile[] {
  const t: Tile[] = []
  if (r.habits) t.push({ label: 'Best habit streak', value: `${r.habits.bestStreak.days} days` })
  if (r.mood) t.push({ label: 'Average mood', value: `${r.mood.average.toFixed(1)} / 5` })
  if (r.sleep) t.push({ label: 'Average sleep', value: formatHours(r.sleep.averageHours) })
  if (r.water) t.push({ label: 'Water goal met', value: `${r.water.goalDays} days` })
  if (r.workouts) t.push({ label: 'Workouts', value: `${r.workouts.minutes} min` })
  if (r.money) t.push({ label: 'Spent', value: formatMoney(Math.round(r.money.total / 100) * 100) })
  if (r.journal) t.push({ label: 'Journal entries', value: String(r.journal.entries) })
  if (r.clean) t.push({ label: 'Clean days', value: String(r.clean.days) })
  return t.slice(0, 8)
}

export const titleFor = (r: Recap, name: string): string => {
  const n = name.trim()
  return n ? `${n}’s ${r.name}` : `Your ${r.name}`
}

// The paper palette, fixed so a shared image looks the same whatever theme the app is in.
const PAPER = {
  bg: '#faf7f2',
  surface: '#ffffff',
  ink: '#1f2321',
  muted: '#5a605b',
  line: '#e3dcd0',
  accent: '#0f766e',
}
const DISPLAY = '"Fraunces Variable", "Fraunces Fallback", Georgia, serif'
const UI = '"Inter Tight Variable", "Inter Tight Fallback", system-ui, sans-serif'

function roundRect(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  c.beginPath()
  c.moveTo(x + r, y)
  c.arcTo(x + w, y, x + w, y + h, r)
  c.arcTo(x + w, y + h, x, y + h, r)
  c.arcTo(x, y + h, x, y, r)
  c.arcTo(x, y, x + w, y, r)
  c.closePath()
}

/** Shrinks the font until `text` fits `max` px wide. */
function fit(
  c: CanvasRenderingContext2D,
  text: string,
  font: (px: number) => string,
  px: number,
  max: number,
) {
  let size = px
  c.font = font(size)
  while (c.measureText(text).width > max && size > 20) {
    size -= 2
    c.font = font(size)
  }
}

async function loadFonts(): Promise<void> {
  try {
    await Promise.all([
      document.fonts.load(`600 80px ${DISPLAY}`),
      document.fonts.load(`500 40px ${UI}`),
    ])
  } catch {
    // Fall back to the system fonts the stacks already name.
  }
}

/** Draws the 1080x1920 summary card and returns it as a PNG. */
export async function renderRecapPng(r: Recap, name: string): Promise<Blob> {
  await loadFonts()
  const canvas = document.createElement('canvas')
  canvas.width = IMAGE_W
  canvas.height = IMAGE_H
  const c = canvas.getContext('2d')
  if (!c) throw new Error('Canvas is not available')
  const pad = 88
  const inner = IMAGE_W - pad * 2

  c.fillStyle = PAPER.bg
  c.fillRect(0, 0, IMAGE_W, IMAGE_H)
  // A soft teal wash at the top, like the app's header.
  const wash = c.createLinearGradient(0, 0, 0, 700)
  wash.addColorStop(0, 'rgba(15,118,110,0.16)')
  wash.addColorStop(1, 'rgba(15,118,110,0)')
  c.fillStyle = wash
  c.fillRect(0, 0, IMAGE_W, 700)

  c.textBaseline = 'alphabetic'
  c.textAlign = 'left'
  c.fillStyle = PAPER.accent
  c.font = `600 40px ${UI}`
  c.fillText('DAILY', pad, 150)
  c.fillStyle = PAPER.muted
  c.font = `500 40px ${UI}`
  c.textAlign = 'right'
  c.fillText(r.month.slice(0, 4), IMAGE_W - pad, 150)
  c.textAlign = 'left'

  c.fillStyle = PAPER.ink
  fit(c, titleFor(r, name), (px) => `600 ${px}px ${DISPLAY}`, 112, inner)
  c.fillText(titleFor(r, name), pad, 330)

  // Hero number.
  c.fillStyle = PAPER.accent
  c.font = `600 300px ${DISPLAY}`
  c.fillText(String(r.daysLogged), pad - 8, 650)
  const w = c.measureText(String(r.daysLogged)).width
  c.fillStyle = PAPER.ink
  c.font = `500 52px ${UI}`
  c.fillText(r.daysLogged === 1 ? 'day logged' : 'days logged', pad + w + 24, 560)
  c.fillStyle = PAPER.muted
  c.font = `500 40px ${UI}`
  c.fillText(`out of ${r.daysInMonth}`, pad + w + 24, 616)

  // Tiles, two columns.
  const tiles = recapTiles(r)
  const gap = 32
  const tw = (inner - gap) / 2
  const th = 232
  const top = 760
  tiles.forEach((t, i) => {
    const x = pad + (i % 2) * (tw + gap)
    const y = top + Math.floor(i / 2) * (th + gap)
    roundRect(c, x, y, tw, th, 32)
    c.fillStyle = PAPER.surface
    c.fill()
    c.strokeStyle = PAPER.line
    c.lineWidth = 3
    c.stroke()
    c.fillStyle = PAPER.muted
    c.font = `500 34px ${UI}`
    c.fillText(t.label, x + 36, y + 76)
    c.fillStyle = PAPER.ink
    fit(c, t.value, (px) => `600 ${px}px ${DISPLAY}`, 84, tw - 72)
    c.fillText(t.value, x + 36, y + 176)
  })

  c.fillStyle = PAPER.accent
  c.fillRect(pad, IMAGE_H - 210, 72, 6)
  c.fillStyle = PAPER.ink
  c.font = `600 52px ${DISPLAY}`
  c.fillText(TAGLINE, pad, IMAGE_H - 130)

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not make the image'))),
      'image/png',
    )
  })
}

export type ShareOutcome = 'shared' | 'saved' | 'cancelled'

function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.readAsDataURL(blob)
  })
}

/**
 * Hands the image to the phone's share sheet. In the Android app the WebView has no Web Share
 * API for files, so it goes through the Capacitor Share and Filesystem plugins (loaded only
 * then). In a browser it uses the Web Share API when it can send files, and downloads otherwise.
 * `saveOnly` skips sharing and downloads.
 */
export async function shareRecap(
  blob: Blob,
  filename: string,
  title: string,
  saveOnly = false,
): Promise<ShareOutcome> {
  if (saveOnly) {
    download(blob, filename)
    return 'saved'
  }
  try {
    if (isNative()) {
      const [{ Filesystem, Directory }, { Share }] = await Promise.all([
        import('@capacitor/filesystem'),
        import('@capacitor/share'),
      ])
      const written = await Filesystem.writeFile({
        path: filename,
        data: await toBase64(blob),
        directory: Directory.Cache,
      })
      await Share.share({ title, files: [written.uri], dialogTitle: title })
      return 'shared'
    }
    const file = new File([blob], filename, { type: 'image/png' })
    if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title })
      return 'shared'
    }
  } catch (e) {
    // Closing the share sheet is not an error.
    if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
    if (e instanceof Error && /cancel/i.test(e.message)) return 'cancelled'
  }
  download(blob, filename)
  return 'saved'
}

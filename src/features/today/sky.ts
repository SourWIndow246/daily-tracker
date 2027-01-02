/**
 * Time-of-day model for the Today date island. Pure and deterministic: everything is derived from a
 * Date's local hours and minutes, so it is easy to test and costs nothing at render time.
 */

export type SkyPhase = 'dawn' | 'day' | 'dusk' | 'night'

export interface SkyColors {
  skyTop: string
  skyBottom: string
  /** Sun or moon disc. */
  body: string
  halo: string
  /** Four ridge layers, far to near. */
  ridge1: string
  ridge2: string
  ridge3: string
  ridge4: string
  tree: string
  cloud: string
  /** Left-hand scrim the date text sits on. Always dark enough for light text. */
  scrim: string
  text: string
  textMuted: string
}

export interface SkyNumbers {
  cloudOpacity: number
  starOpacity: number
}

export interface SkyPalette extends SkyColors, SkyNumbers {
  /** The phase that dominates right now (the nearer palette while blending). */
  phase: SkyPhase
  /** The two palettes being blended and how far towards `to` (0 = pure `from`). */
  from: SkyPhase
  to: SkyPhase
  mix: number
}

const BASE: Record<SkyPhase, SkyColors & SkyNumbers> = {
  dawn: {
    skyTop: '#e8a3b5',
    skyBottom: '#fcdcb8',
    body: '#fff3d9',
    halo: '#ffd2a8',
    ridge1: '#dba2ae',
    ridge2: '#bb7d93',
    ridge3: '#8f5a7c',
    ridge4: '#5f4068',
    tree: '#3b2850',
    cloud: '#ffeadf',
    cloudOpacity: 0.85,
    starOpacity: 0,
    scrim: '#4a2a45',
    text: '#fff7ef',
    textMuted: '#fff7ef',
  },
  day: {
    skyTop: '#6fbde6',
    skyBottom: '#d9f0f3',
    body: '#fffbe0',
    halo: '#fff2a8',
    ridge1: '#a8d7d0',
    ridge2: '#6db4a8',
    ridge3: '#2f8f86',
    ridge4: '#0f6a63',
    tree: '#0a4742',
    cloud: '#ffffff',
    cloudOpacity: 0.95,
    starOpacity: 0,
    scrim: '#0e5a54',
    text: '#ffffff',
    textMuted: '#ffffff',
  },
  dusk: {
    skyTop: '#5a4a92',
    skyBottom: '#f5b06a',
    body: '#ffe2ae',
    halo: '#ffbf7a',
    ridge1: '#bb7189',
    ridge2: '#8c5783',
    ridge3: '#5c4275',
    ridge4: '#3a2f5d',
    tree: '#231b42',
    cloud: '#f4b8a2',
    cloudOpacity: 0.8,
    starOpacity: 0.15,
    scrim: '#3a2a5a',
    text: '#fff4e8',
    textMuted: '#fff4e8',
  },
  night: {
    skyTop: '#091030',
    skyBottom: '#1f3766',
    body: '#f5f2df',
    halo: '#9fb3e8',
    ridge1: '#26406f',
    ridge2: '#1b2f5a',
    ridge3: '#12223f',
    ridge4: '#0a1429',
    tree: '#050b1c',
    cloud: '#3c5288',
    cloudOpacity: 0.35,
    starOpacity: 1,
    scrim: '#0b1530',
    text: '#f4f7ff',
    textMuted: '#f4f7ff',
  },
}

/** Where one phase hands over to the next, in minutes after local midnight. */
const BOUNDARIES: { at: number; from: SkyPhase; to: SkyPhase }[] = [
  { at: 5 * 60, from: 'night', to: 'dawn' },
  { at: 8 * 60, from: 'dawn', to: 'day' },
  { at: 17 * 60, from: 'day', to: 'dusk' },
  { at: 20 * 60, from: 'dusk', to: 'night' },
]

/** Colours blend over this many minutes, centred on each boundary. */
export const BLEND_MINUTES = 45

const DAY_MIN = 24 * 60
/** The sun is up from these minutes; the moon covers the rest. */
export const SUNRISE = 5 * 60 + 30
export const SUNSET = 19 * 60 + 30

export function minutesOf(d: Date): number {
  return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function rgbToHex(rgb: [number, number, number]): string {
  return `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`
}

/** Linear blend in sRGB, which is plenty for sky tones and keeps the maths obvious. */
export function mixHex(a: string, b: string, t: number): string {
  const x = hexToRgb(a)
  const y = hexToRgb(b)
  return rgbToHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t])
}

/** WCAG relative luminance. */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio between two opaque colours. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/** The thinnest the wash behind the words gets (see .sky-wash). */
export const WASH_MIN = 0.62

/** Dark words on a bright sky and white ones on a deep sky, each over a wash of the opposite. */
export function wordsOn(p: SkyColors, dark: boolean): { words: string; wash: string } {
  const bright = !dark && luminance(p.skyTop) > 0.24
  return bright
    ? { words: '#0f1c2b', wash: mixHex(p.skyTop, '#ffffff', 0.5) }
    : { words: '#ffffff', wash: mixHex(p.skyTop, '#0a1020', 0.68) }
}

const COLOR_KEYS: (keyof SkyColors)[] = [
  'skyTop',
  'skyBottom',
  'body',
  'halo',
  'ridge1',
  'ridge2',
  'ridge3',
  'ridge4',
  'tree',
  'cloud',
  'scrim',
  'text',
]

function phaseAt(minutes: number): SkyPhase {
  let phase: SkyPhase = 'night'
  for (const b of BOUNDARIES) if (minutes >= b.at) phase = b.to
  return phase
}

/** The palette for a moment: a pure phase, or a blend of two around a boundary. */
export function paletteAt(date: Date): SkyPalette {
  const m = minutesOf(date)
  const half = BLEND_MINUTES / 2
  for (const b of BOUNDARIES) {
    if (m >= b.at - half && m < b.at + half) {
      return blend(b.from, b.to, clamp01((m - (b.at - half)) / BLEND_MINUTES))
    }
  }
  const phase = phaseAt(m)
  return blend(phase, phase, 0)
}

function blend(from: SkyPhase, to: SkyPhase, mix: number): SkyPalette {
  const a = BASE[from]
  const b = BASE[to]
  const out = {} as SkyColors
  for (const k of COLOR_KEYS) out[k] = mixHex(a[k], b[k], mix)
  return {
    ...out,
    textMuted: mixHex(out.text, out.scrim, 0.14),
    cloudOpacity: a.cloudOpacity + (b.cloudOpacity - a.cloudOpacity) * mix,
    starOpacity: a.starOpacity + (b.starOpacity - a.starOpacity) * mix,
    phase: mix < 0.5 ? from : to,
    from,
    to,
    mix,
  }
}

export interface Celestial {
  body: 'sun' | 'moon'
  /** 0 at rising, 1 at setting. */
  progress: number
  /** Position in the artwork box, 0..1 from the left / top. */
  x: number
  y: number
}

/** Horizontal span the body travels over the artwork, and the heights of its arc. */
const ARC_X0 = 0.52
const ARC_X1 = 0.93
/** Below the far ridge, so a rising or setting body is hidden behind the hills. */
const HORIZON_Y = 0.6
const PEAK_Y = 0.2

/** Sun by day, moon by night, each travelling left to right along a shallow arc. */
export function celestialPosition(date: Date): Celestial {
  const m = minutesOf(date)
  const sunUp = m >= SUNRISE && m < SUNSET
  let progress: number
  if (sunUp) progress = (m - SUNRISE) / (SUNSET - SUNRISE)
  else {
    const since = m >= SUNSET ? m - SUNSET : m + DAY_MIN - SUNSET
    progress = since / (DAY_MIN - (SUNSET - SUNRISE))
  }
  const x = ARC_X0 + (ARC_X1 - ARC_X0) * progress
  const y = HORIZON_Y - (HORIZON_Y - PEAK_Y) * Math.sin(Math.PI * progress)
  return { body: sunUp ? 'sun' : 'moon', progress, x, y }
}

export const PHASE_LABEL: Record<SkyPhase, string> = {
  dawn: 'Dawn',
  day: 'Daytime',
  dusk: 'Dusk',
  night: 'Night',
}

/**
 * Which palette boundary a minute sits after, 0..3 (wraps so 20:00 and midnight agree). Scrubbing
 * ticks a haptic whenever this changes.
 */
export function boundaryIndex(minute: number): number {
  let n = 0
  for (const b of BOUNDARIES) if (minute >= b.at) n++
  return n % BOUNDARIES.length
}

/** A Date whose local clock reads the given minute of the day, for previewing the sky at any time. */
export function dateAtMinute(minute: number): Date {
  const m = ((Math.floor(minute) % DAY_MIN) + DAY_MIN) % DAY_MIN
  return new Date(2000, 0, 1, Math.floor(m / 60), m % 60, 0)
}

/** 0..1 strength of the dusk fireflies: fade in from 17:45, full 18:15 to 19:45, gone by 20:30. */
export function fireflyOpacity(minute: number): number {
  const ramp = (a: number, b: number, t: number) => clamp01((t - a) / (b - a))
  const m = ((minute % DAY_MIN) + DAY_MIN) % DAY_MIN
  return (
    0.85 * Math.min(ramp(17 * 60 + 45, 18 * 60 + 15, m), 1 - ramp(19 * 60 + 45, 20 * 60 + 30, m))
  )
}

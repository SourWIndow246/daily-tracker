import { describe, expect, it } from 'vitest'
import {
  BLEND_MINUTES,
  celestialPosition,
  contrastRatio,
  luminance,
  mixHex,
  paletteAt,
  WASH_MIN,
  wordsOn,
} from './sky'

const at = (h: number, m = 0) => new Date(2026, 10, 20, h, m, 0)

describe('paletteAt', () => {
  it.each([
    [6, 0, 'dawn'],
    [12, 0, 'day'],
    [18, 30, 'dusk'],
    [23, 0, 'night'],
    [2, 0, 'night'],
  ] as const)('is %i:%i %s', (h, m, phase) => {
    const p = paletteAt(at(h, m))
    expect(p.phase).toBe(phase)
    expect(p.mix).toBe(0)
  })

  it('blends between adjacent palettes around a boundary', () => {
    const mid = paletteAt(at(8, 0))
    const after = paletteAt(at(8, 30))
    expect(mid.from).toBe('dawn')
    expect(mid.to).toBe('day')
    expect(mid.mix).toBeCloseTo(0.5, 1)
    const dawn = paletteAt(at(6, 0)).skyTop
    const day = paletteAt(at(12, 0)).skyTop
    for (const ch of [1, 3, 5]) {
      const v = (hex: string) => parseInt(hex.slice(ch, ch + 2), 16)
      const lo = Math.min(v(dawn), v(day))
      const hi = Math.max(v(dawn), v(day))
      expect(v(mid.skyTop)).toBeGreaterThanOrEqual(lo)
      expect(v(mid.skyTop)).toBeLessThanOrEqual(hi)
    }
    expect(mid.skyTop).not.toBe(dawn)
    expect(mid.skyTop).not.toBe(day)
    expect(after.phase).toBe('day')
    expect(after.mix).toBe(0)
  })

  it('fades stars in across dusk to night', () => {
    expect(paletteAt(at(12)).starOpacity).toBe(0)
    const mid = paletteAt(at(20, 0)).starOpacity
    expect(mid).toBeGreaterThan(0.15)
    expect(mid).toBeLessThan(1)
    expect(paletteAt(at(23)).starOpacity).toBe(1)
  })

  it('transitions over about 45 minutes', () => {
    expect(BLEND_MINUTES).toBe(45)
    expect(paletteAt(at(16, 37)).mix).toBe(0)
    expect(paletteAt(at(16, 38)).mix).toBeGreaterThan(0)
    expect(paletteAt(at(17, 22)).mix).toBeGreaterThan(0.9)
    expect(paletteAt(at(17, 23)).mix).toBe(0)
  })

  it('keeps text AA-readable on the scrim at every minute of the day', () => {
    for (let m = 0; m < 24 * 60; m++) {
      const p = paletteAt(at(Math.floor(m / 60), m % 60))
      expect(contrastRatio(p.text, p.scrim)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(p.textMuted, p.scrim)).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('celestialPosition', () => {
  it('is the sun by day and the moon by night', () => {
    expect(celestialPosition(at(12)).body).toBe('sun')
    expect(celestialPosition(at(6)).body).toBe('sun')
    expect(celestialPosition(at(21)).body).toBe('moon')
    expect(celestialPosition(at(3)).body).toBe('moon')
  })

  it('moves monotonically left to right within a period, peaking at midday', () => {
    let lastX = -1
    let lastY = 2
    for (let m = 5 * 60 + 30; m < 12 * 60 + 30; m += 15) {
      const c = celestialPosition(at(Math.floor(m / 60), m % 60))
      expect(c.x).toBeGreaterThan(lastX)
      expect(c.y).toBeLessThanOrEqual(lastY)
      lastX = c.x
      lastY = c.y
    }
    let rx = -1
    for (let m = 12 * 60 + 30; m < 19 * 60 + 30; m += 15) {
      const c = celestialPosition(at(Math.floor(m / 60), m % 60))
      expect(c.x).toBeGreaterThan(rx)
      rx = c.x
    }
    expect(celestialPosition(at(12, 30)).y).toBeLessThan(celestialPosition(at(7)).y)
  })

  it('moon rises in the evening and travels across the night, wrapping midnight', () => {
    const xs = [20, 22, 23.99, 1, 3, 5].map((h) => celestialPosition(at(Math.floor(h), 0)).x)
    for (let i = 1; i < xs.length; i++) expect(xs[i] ?? 0).toBeGreaterThan(xs[i - 1] ?? 0)
  })

  it('stays inside the artwork', () => {
    for (let m = 0; m < 24 * 60; m += 10) {
      const c = celestialPosition(at(Math.floor(m / 60), m % 60))
      expect(c.x).toBeGreaterThanOrEqual(0.5)
      expect(c.x).toBeLessThanOrEqual(0.95)
      expect(c.y).toBeGreaterThan(0.1)
      expect(c.y).toBeLessThanOrEqual(0.85)
    }
  })
})

describe('colour helpers', () => {
  it('mixes and measures', () => {
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080')
    expect(luminance('#ffffff')).toBeCloseTo(1, 5)
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 3)
  })
})

describe('wordsOn', () => {
  it('reads over every part of the sky, at every quarter of an hour, in both themes', () => {
    for (let m = 0; m < 24 * 60; m += 15) {
      const p = paletteAt(at(0, m))
      for (const dark of [false, true]) {
        const w = wordsOn(p, dark)
        // The scene is in evening light in the dark theme (see .date-island-dim).
        for (const part of [p.skyTop, p.skyBottom, p.ridge1, p.ridge2]) {
          const under = dark ? mixHex(part, '#000000', p.starOpacity > 0.9 ? 0 : 0.4) : part
          expect(
            contrastRatio(w.words, mixHex(under, w.wash, WASH_MIN)),
            `${m / 60}h ${dark ? 'dark' : 'light'} over ${part}`,
          ).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })
})

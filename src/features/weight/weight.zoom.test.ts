import { describe, expect, it } from 'vitest'
import {
  clampDomain,
  dayTicks,
  isZoomed,
  normalizeBounds,
  panDomain,
  plotFraction,
  rangeDomain,
  zoomAround,
} from './weight.zoom'

const B = [100, 500] as const

describe('clampDomain', () => {
  it('keeps a valid window as is', () => {
    expect(clampDomain([200, 300], B)).toEqual([200, 300])
  })
  it('slides a window that overshoots back inside, keeping its width', () => {
    expect(clampDomain([450, 550], B)).toEqual([400, 500])
    expect(clampDomain([50, 150], B)).toEqual([100, 200])
  })
  it('limits the width to the data and to at least 7 days', () => {
    expect(clampDomain([0, 1000], B)).toEqual([100, 500])
    expect(clampDomain([200, 202], B)).toEqual([200, 207])
  })
  it('pads tiny bounds to a week', () => {
    expect(normalizeBounds([10, 10])).toEqual([10, 17])
    expect(clampDomain([0, 3], [10, 10])).toEqual([10, 17])
  })
})

describe('zoomAround', () => {
  it('keeps the anchor day at the same screen position', () => {
    const d = zoomAround([100, 500], 200, 2, B)
    expect(d[1] - d[0]).toBe(200)
    expect((200 - d[0]) / (d[1] - d[0])).toBeCloseTo(0.25)
  })
  it('zooms out and is clamped at the full data', () => {
    expect(zoomAround([200, 300], 250, 0.1, B)).toEqual([100, 500])
  })
  it('never goes tighter than 7 days', () => {
    const d = zoomAround([200, 210], 205, 100, B)
    expect(d[1] - d[0]).toBe(7)
  })
  it('stays inside the bounds when zooming out at an edge', () => {
    expect(zoomAround([100, 200], 100, 0.5, B)).toEqual([100, 300])
    expect(zoomAround([400, 500], 500, 0.5, B)).toEqual([300, 500])
  })
  it('ignores a nonsense factor', () => {
    expect(zoomAround([200, 300], 250, 0, B)).toEqual([200, 300])
    expect(zoomAround([200, 300], 250, NaN, B)).toEqual([200, 300])
  })
})

describe('panDomain', () => {
  it('moves by days', () => {
    expect(panDomain([200, 300], 10, B)).toEqual([210, 310])
    expect(panDomain([200, 300], -10, B)).toEqual([190, 290])
  })
  it('clamps to the data range', () => {
    expect(panDomain([200, 300], 1000, B)).toEqual([400, 500])
    expect(panDomain([200, 300], -1000, B)).toEqual([100, 200])
  })
})

describe('rangeDomain', () => {
  it('ends at today and spans the chip', () => {
    expect(rangeDomain('30d', 480, B)).toEqual([451, 480])
  })
  it('clamps to the data and covers everything for All', () => {
    expect(rangeDomain('1y', 500, B)).toEqual([136, 500])
    expect(rangeDomain('all', 500, B)).toEqual([100, 500])
    expect(rangeDomain('30d', 9999, B)).toEqual([471, 500])
  })
})

describe('isZoomed and plotFraction', () => {
  it('detects a narrowed window', () => {
    expect(isZoomed([100, 500], B)).toBe(false)
    expect(isZoomed([100, 300], B)).toBe(true)
  })
  it('maps pointers into the plot area and clamps', () => {
    expect(plotFraction(36, 0, 344, 36, 8)).toBe(0)
    expect(plotFraction(186, 0, 344, 36, 8)).toBe(0.5)
    expect(plotFraction(9999, 0, 344, 36, 8)).toBe(1)
    expect(plotFraction(10, 0, 20, 36, 8)).toBe(0.5)
  })
})

describe('dayTicks', () => {
  it('returns whole days within the domain, about five of them', () => {
    const t = dayTicks([100.4, 190.2])
    expect(t.every((n) => Number.isInteger(n) && n >= 100.4 && n <= 190.2)).toBe(true)
    expect(t.length).toBeGreaterThanOrEqual(2)
    expect(t.length).toBeLessThanOrEqual(6)
  })
})

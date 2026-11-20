import { describe, expect, it } from 'vitest'
import {
  boundaryIndex,
  contrastRatio,
  dateAtMinute,
  fireflyOpacity,
  minutesOf,
  paletteAt,
} from './sky'
import {
  formatMinute,
  KEY_STEP_MINUTES,
  minuteFromDrag,
  MINUTES_PER_ISLAND,
  parallaxFromOffset,
  shortestDelta,
  stepMinute,
  wrapMinute,
} from './skyScrub'

describe('minuteFromDrag', () => {
  it('maps a full island width to half a day, forwards when dragging right', () => {
    expect(minuteFromDrag(600, 360, 360)).toBe(wrapMinute(600 + MINUTES_PER_ISLAND))
    expect(minuteFromDrag(600, 180, 360)).toBe(960)
  })
  it('moves nothing without a drag and survives a zero width', () => {
    expect(minuteFromDrag(600, 0, 360)).toBe(600)
    expect(minuteFromDrag(600, 50, 0)).toBe(600)
  })
  it('goes backwards when dragging left and wraps past midnight', () => {
    expect(minuteFromDrag(60, -90, 360)).toBe(wrapMinute(60 - 180))
    expect(minuteFromDrag(1430, 18, 360)).toBe(wrapMinute(1430 + 36))
  })
})

describe('stepMinute', () => {
  it('steps 30 minutes either way, wrapping the clock', () => {
    expect(KEY_STEP_MINUTES).toBe(30)
    expect(stepMinute(12 * 60, 1)).toBe(12 * 60 + 30)
    expect(stepMinute(12 * 60, -1)).toBe(11 * 60 + 30)
    expect(stepMinute(0, -1)).toBe(23 * 60 + 30)
    expect(stepMinute(23 * 60 + 45, 1)).toBe(15)
  })
})

describe('shortestDelta', () => {
  it('takes the short way round the clock', () => {
    expect(shortestDelta(600, 700)).toBe(100)
    expect(shortestDelta(1400, 20)).toBe(60)
    expect(shortestDelta(20, 1400)).toBe(-60)
    expect(shortestDelta(0, 720)).toBe(720)
  })
})

describe('formatMinute', () => {
  it('formats a 12-hour label', () => {
    expect(formatMinute(18 * 60 + 40)).toBe('6:40 pm')
    expect(formatMinute(0)).toBe('12:00 am')
    expect(formatMinute(12 * 60 + 5)).toBe('12:05 pm')
    expect(formatMinute(1440 + 65)).toBe('1:05 am')
  })
})

describe('parallaxFromOffset', () => {
  it('is -1..1 across the box', () => {
    expect(parallaxFromOffset(0, 300)).toBe(0)
    expect(parallaxFromOffset(75, 300)).toBe(0.5)
    expect(parallaxFromOffset(900, 300)).toBe(1)
    expect(parallaxFromOffset(-900, 300)).toBe(-1)
    expect(parallaxFromOffset(10, 0)).toBe(0)
  })
})

describe('previewing any minute', () => {
  it('round-trips minutes through dateAtMinute', () => {
    for (const m of [0, 59, 60, 725, 1439]) expect(minutesOf(dateAtMinute(m))).toBe(m)
    expect(minutesOf(dateAtMinute(-30))).toBe(1410)
  })

  it('keeps text AA-readable on the scrim at every previewable minute', () => {
    for (let m = 0; m < 24 * 60; m++) {
      const p = paletteAt(dateAtMinute(m))
      expect(contrastRatio(p.text, p.scrim)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(p.textMuted, p.scrim)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('has a haptic boundary at each palette hand-over and none at midnight', () => {
    expect(boundaryIndex(4 * 60 + 59)).toBe(0)
    expect(boundaryIndex(5 * 60)).toBe(1)
    expect(boundaryIndex(8 * 60)).toBe(2)
    expect(boundaryIndex(17 * 60)).toBe(3)
    expect(boundaryIndex(20 * 60)).toBe(boundaryIndex(0))
    expect(boundaryIndex(23 * 60 + 59)).toBe(boundaryIndex(0))
  })

  it('shows fireflies only around dusk', () => {
    expect(fireflyOpacity(12 * 60)).toBe(0)
    expect(fireflyOpacity(18 * 60 + 30)).toBeGreaterThan(0.8)
    expect(fireflyOpacity(2 * 60)).toBe(0)
  })
})

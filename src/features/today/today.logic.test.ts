import { describe, expect, it } from 'vitest'
import { dayProgress, greetingFor, swipeDirection } from './today.logic'

describe('greetingFor', () => {
  it.each([
    [0, 'Good morning'],
    [11, 'Good morning'],
    [12, 'Good afternoon'],
    [17, 'Good afternoon'],
    [18, 'Good evening'],
    [23, 'Good evening'],
  ])('hour %i -> %s', (h, text) => {
    expect(greetingFor(h, '')).toBe(text)
  })
  it('appends the trimmed name', () => {
    expect(greetingFor(9, '  Sam ')).toBe('Good morning, Sam')
  })
})

describe('dayProgress', () => {
  const none = { habitsDue: 0, habitsDone: 0, mood: false, sleep: false, water: false }
  it('is 0 of 3 when nothing is logged and no habits are due', () => {
    expect(dayProgress(none)).toEqual({ done: 0, total: 3, ratio: 0 })
  })
  it('counts mood, sleep and water as one part each', () => {
    expect(dayProgress({ ...none, mood: true, water: true })).toEqual({
      done: 2,
      total: 3,
      ratio: 2 / 3,
    })
  })
  it('adds habits as a fractional fourth part when some are due', () => {
    const p = dayProgress({ ...none, habitsDue: 4, habitsDone: 1, mood: true })
    expect(p.total).toBe(4)
    expect(p.done).toBeCloseTo(1.25)
    expect(p.ratio).toBeCloseTo(1.25 / 4)
  })
  it('is 1 when everything is done', () => {
    expect(
      dayProgress({ habitsDue: 2, habitsDone: 2, mood: true, sleep: true, water: true }).ratio,
    ).toBe(1)
  })
})

describe('swipeDirection', () => {
  it('detects a clear horizontal swipe', () => {
    expect(swipeDirection(-90, 10)).toBe('left')
    expect(swipeDirection(90, -10)).toBe('right')
  })
  it('ignores short or mostly vertical movement', () => {
    expect(swipeDirection(30, 0)).toBeNull()
    expect(swipeDirection(80, 80)).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import {
  bandOf,
  checkinSummary,
  dayProgress,
  greetingFor,
  progressLine,
  swipeDirection,
} from './today.logic'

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
  const none = {
    habitsDue: 0,
    habitsDone: 0,
    mood: false,
    sleep: false,
    water: false,
    journal: false,
  }
  it('is 0 of 4 when nothing is logged and no habits are due', () => {
    const p = dayProgress(none)
    expect([p.done, p.total, p.ratio]).toEqual([0, 4, 0])
    expect(p.next?.id).toBe('mood')
  })
  it('counts mood, sleep, water and journal as one part each', () => {
    const p = dayProgress({ ...none, mood: true, water: true })
    expect([p.done, p.total, p.ratio]).toEqual([2, 4, 0.5])
    expect(p.next?.id).toBe('sleep')
  })
  it('adds habits as a fractional part when some are due', () => {
    const p = dayProgress({ ...none, habitsDue: 4, habitsDone: 1, mood: true })
    expect(p.total).toBe(5)
    expect(p.done).toBe(1)
    expect(p.ratio).toBeCloseTo(1.25 / 5)
    expect(p.parts[0]).toMatchObject({ id: 'habits', done: 0.25, complete: false })
    expect(p.next?.id).toBe('habits')
  })
  it('is 1 with no next part when everything is done', () => {
    const p = dayProgress({
      habitsDue: 2,
      habitsDone: 2,
      mood: true,
      sleep: true,
      water: true,
      journal: true,
    })
    expect(p.ratio).toBe(1)
    expect(p.next).toBeNull()
    expect(progressLine(p)).toBe('All 5 areas done')
  })
})

describe('progressLine', () => {
  it('names what is left', () => {
    const p = dayProgress({
      habitsDue: 0,
      habitsDone: 0,
      mood: true,
      sleep: true,
      water: false,
      journal: false,
    })
    expect(progressLine(p)).toBe('2 of 4 areas done. Next: Water')
  })
})

describe('checkinSummary', () => {
  it('joins what was logged', () => {
    expect(checkinSummary({ mood: 4, sleepHours: 7.7, glasses: 8, waterGoal: 8 })).toBe(
      'Mood Good, Slept 7.7 h, Water 8/8',
    )
  })
  it('skips missing parts', () => {
    expect(checkinSummary({ mood: null, sleepHours: null, glasses: 3, waterGoal: 8 })).toBe(
      'Water 3/8',
    )
  })
})

describe('bandOf', () => {
  it('groups known widgets and defaults the rest to capture', () => {
    expect(bandOf('health-water')).toBe('checkin')
    expect(bandOf('tasks-today')).toBe('do')
    expect(bandOf('journal-today')).toBe('capture')
    expect(bandOf('something-new')).toBe('capture')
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

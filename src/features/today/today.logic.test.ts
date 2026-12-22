import { describe, expect, it } from 'vitest'
import {
  dayProgress,
  followSwipe,
  greetingFor,
  moveCard,
  orderCards,
  progressLine,
  swipeDirection,
  visibleCards,
  widgetLabel,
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

describe('hidden cards', () => {
  const base = {
    habitsDue: 2,
    habitsDone: 1,
    mood: true,
    sleep: false,
    water: false,
    journal: false,
  }
  it('leave the day when their card is hidden', () => {
    const p = dayProgress({ ...base, skip: ['sleep', 'journal'] })
    expect(p.parts.map((x) => x.id)).toEqual(['habits', 'mood', 'water'])
    expect(p.total).toBe(3)
    expect(progressLine(p)).toBe('1 of 3 areas done. Next: Habits (1 of 2)')
  })
  it('has a calm line and a zero ring when nothing is left to count', () => {
    const p = dayProgress({
      ...base,
      habitsDue: 0,
      skip: ['habits', 'mood', 'sleep', 'water', 'journal'],
    })
    expect(p.ratio).toBe(0)
    expect(progressLine(p)).toBe('Nothing on your list today')
  })
})

describe('orderCards', () => {
  const items = ['a', 'b', 'c', 'd'].map((id) => ({ id }))
  const ids = (xs: { id: string }[]) => xs.map((x) => x.id)
  it('keeps registry order with no saved order', () => {
    expect(ids(orderCards(items, []))).toEqual(['a', 'b', 'c', 'd'])
  })
  it('follows the saved order', () => {
    expect(ids(orderCards(items, ['d', 'c', 'b', 'a']))).toEqual(['d', 'c', 'b', 'a'])
  })
  it('keeps ids it has never seen at their registry position and ignores stale ids', () => {
    expect(ids(orderCards(items, ['d', 'gone', 'a']))).toEqual(['d', 'b', 'c', 'a'])
  })
})

describe('visibleCards and moveCard', () => {
  const items = ['a', 'b', 'c'].map((id) => ({ id }))
  it('drops hidden cards after ordering', () => {
    const shown = visibleCards(items, { order: ['c', 'a', 'b'], hidden: ['a'] })
    expect(shown.map((x) => x.id)).toEqual(['c', 'b'])
  })
  it('moves a card by one and stops at the ends', () => {
    expect(moveCard(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c'])
    expect(moveCard(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c'])
    expect(moveCard(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c'])
  })
})

describe('widgetLabel', () => {
  it('names known cards and tidies unknown ids', () => {
    expect(widgetLabel('health-mood')).toBe('Mood and energy')
    expect(widgetLabel('fancy-new-today')).toBe('Fancy new')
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

describe('followSwipe', () => {
  it('waits for a clearly sideways drag, then follows without a jump', () => {
    expect(followSwipe(6, 0, true)).toBeNull()
    expect(followSwipe(40, 60, true)).toBeNull()
    expect(followSwipe(10, 0, true)).toBe(0)
    expect(followSwipe(110, 5, true)).toBeCloseTo(70)
  })
  it('barely gives toward tomorrow when today is showing', () => {
    expect(followSwipe(-110, 0, false)).toBeCloseTo(-15)
    expect(followSwipe(-110, 0, true)).toBeCloseTo(-70)
  })
})

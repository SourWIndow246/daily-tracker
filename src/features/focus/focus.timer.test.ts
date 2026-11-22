import { describe, expect, it } from 'vitest'
import {
  MIN_MS,
  addTime,
  clock,
  elapsedMs,
  endAt,
  finish,
  isFinished,
  isRunning,
  loggableMinutes,
  milestone,
  parse,
  pause,
  remainingMs,
  resume,
  serialize,
  start,
  startBreak,
  stop,
} from './focus.timer'

const T0 = 1_700_000_000_000
const min = (n: number): number => n * MIN_MS

describe('timer from timestamps', () => {
  it('counts down from the wall clock, however long the app was backgrounded', () => {
    const t = start({ minutes: 25, taskId: 't1', title: 'Write report' }, T0)
    expect(remainingMs(t, T0)).toBe(min(25))
    // No ticks at all for 10 minutes (screen locked), then one read.
    expect(remainingMs(t, T0 + min(10))).toBe(min(15))
    expect(endAt(t)).toBe(T0 + min(25))
    expect(isFinished(t, T0 + min(25) - 1)).toBe(false)
    expect(isFinished(t, T0 + min(25))).toBe(true)
    expect(remainingMs(t, T0 + min(90))).toBe(0)
  })

  it('pauses without losing time and resumes from the same remainder', () => {
    let t = start({ minutes: 25 }, T0)
    t = pause(t, T0 + min(5))
    expect(isRunning(t)).toBe(false)
    expect(endAt(t)).toBeNull()
    // An hour passes while paused: nothing changes.
    expect(remainingMs(t, T0 + min(65))).toBe(min(20))
    t = resume(t, T0 + min(65))
    expect(remainingMs(t, T0 + min(65))).toBe(min(20))
    expect(endAt(t)).toBe(T0 + min(85))
    expect(remainingMs(t, T0 + min(75))).toBe(min(10))
  })

  it('pause and resume are idempotent', () => {
    const t = start({ minutes: 10 }, T0)
    expect(pause(pause(t, T0 + 1000), T0 + 5000)).toEqual(pause(t, T0 + 1000))
    expect(resume(t, T0 + 1000)).toBe(t)
  })

  it('adds five minutes while running or paused', () => {
    let t = start({ minutes: 25 }, T0)
    t = addTime(t)
    expect(remainingMs(t, T0)).toBe(min(30))
    expect(endAt(t)).toBe(T0 + min(30))
    t = pause(t, T0 + min(1))
    t = addTime(t)
    expect(remainingMs(t, T0 + min(1))).toBe(min(34))
  })

  it('cannot resume a timer that has already ended', () => {
    const t = start({ minutes: 1 }, T0)
    const ended = pause(t, T0 + min(2))
    expect(resume(ended, T0 + min(3))).toBe(ended)
  })

  it('ignores a clock that goes backwards', () => {
    const t = start({ minutes: 5 }, T0)
    expect(elapsedMs(t, T0 - 5000)).toBe(0)
  })

  it('clamps planned minutes to 1..600', () => {
    expect(start({ minutes: 0 }, T0).durationMs).toBe(min(1))
    expect(start({ minutes: 9999 }, T0).durationMs).toBe(min(600))
    let t = start({ minutes: 598 }, T0)
    t = addTime(t)
    expect(t.durationMs).toBe(min(600))
  })
})

describe('what gets logged', () => {
  it('stop logs whole minutes focused, and nothing under a minute', () => {
    const t = start({ minutes: 25, taskId: 't1', title: 'Write report' }, T0)
    expect(stop(t, T0 + 59_000)).toBeNull()
    expect(stop(t, T0 + min(7) + 59_000)).toEqual({ startedAt: T0, minutes: 7, taskId: 't1' })
    const p = pause(t, T0 + min(3))
    expect(loggableMinutes(p, T0 + min(99))).toBe(3)
  })

  it('stop after the end logs the planned length, no more', () => {
    const t = start({ minutes: 25 }, T0)
    expect(stop(t, T0 + min(500))?.minutes).toBe(25)
  })

  it('finish logs the planned length including +5 min', () => {
    const t = addTime(start({ minutes: 25, taskId: 't1' }, T0))
    expect(finish(t)).toEqual({ startedAt: T0, minutes: 30, taskId: 't1' })
  })

  it('a free session carries its title as the label, capped at 80', () => {
    const t = start({ minutes: 10, title: 'x'.repeat(120) }, T0)
    expect(finish(t)?.label).toHaveLength(80)
    expect(finish(start({ minutes: 10 }, T0))).not.toHaveProperty('label')
  })

  it('breaks never log', () => {
    const b = startBreak(start({ minutes: 25, taskId: 't1', title: 'A' }, T0), 5, T0 + min(25))
    expect(b.phase).toBe('break')
    expect(b.taskId).toBe('t1')
    expect(finish(b)).toBeNull()
    expect(stop(b, T0 + min(40))).toBeNull()
  })
})

describe('display', () => {
  it('formats the clock, rounding up', () => {
    expect(clock(min(25))).toBe('25:00')
    expect(clock(1)).toBe('00:01')
    expect(clock(0)).toBe('00:00')
    expect(clock(min(90))).toBe('1:30:00')
  })

  it('announces milestones, not every second', () => {
    const seen = new Set<string>()
    for (let s = 25 * 60; s >= 0; s--) seen.add(milestone(s * 1000))
    expect([...seen]).toEqual([
      'About 25 minutes left',
      'About 20 minutes left',
      'About 15 minutes left',
      'About 10 minutes left',
      'About 5 minutes left',
      'Less than a minute left',
      'Time is up',
    ])
  })
})

describe('persistence shape', () => {
  it('round-trips a running and a paused timer', () => {
    const running = start({ minutes: 25, taskId: 't1', title: 'Write report' }, T0)
    const paused = pause(running, T0 + min(4))
    expect(parse(serialize(running))).toEqual(running)
    expect(parse(serialize(paused))).toEqual(paused)
  })

  it('rejects missing, corrupt and out-of-range data', () => {
    expect(parse(null)).toBeNull()
    expect(parse('')).toBeNull()
    expect(parse('{nope')).toBeNull()
    expect(parse(JSON.stringify({ phase: 'focus' }))).toBeNull()
    const t = start({ minutes: 5 }, T0)
    expect(parse(JSON.stringify({ ...t, durationMs: min(5000) }))).toBeNull()
    expect(parse(JSON.stringify({ ...t, phase: 'nap' }))).toBeNull()
  })

  it('a timer restored after the app was killed continues from the clock', () => {
    const t = start({ minutes: 25 }, T0)
    const restored = parse(serialize(t))
    expect(restored).not.toBeNull()
    if (restored) {
      expect(remainingMs(restored, T0 + min(12))).toBe(min(13))
      expect(isFinished(restored, T0 + min(30))).toBe(true)
    }
  })
})

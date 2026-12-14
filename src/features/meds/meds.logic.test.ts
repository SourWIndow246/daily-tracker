import { describe, expect, it } from 'vitest'
import {
  adherenceLine,
  adherenceStrip,
  adherenceTotals,
  allTaken,
  dosesFor,
  formatTime,
  nextDose,
  nextTimeIdea,
  normalizeTimes,
  progressLine,
  takenSlots,
  toMinutes,
  type MedLike,
  type MedLogLike,
} from './meds.logic'

const TODAY = '2026-03-10'
const med = (over: Partial<MedLike> = {}): MedLike => ({
  id: 'a',
  name: 'Vitamin D',
  dose: '1000 IU',
  times: ['09:00', '21:00'],
  archived: false,
  order: 0,
  ...over,
})
const log = (slot: number, date = TODAY, medicationId = 'a', taken = true): MedLogLike => ({
  medicationId,
  date,
  slot,
  taken,
})

describe('time helpers', () => {
  it('formats and parses', () => {
    expect(formatTime('09:00')).toBe('9:00')
    expect(formatTime('21:30')).toBe('21:30')
    expect(toMinutes('09:30')).toBe(570)
    expect(toMinutes('nope')).toBeNaN()
  })
  it('normalizes: drops invalid, dedupes, sorts, caps at 6', () => {
    expect(normalizeTimes(['21:00', '09:00', '09:00', '25:00', 'x'])).toEqual(['09:00', '21:00'])
    expect(
      normalizeTimes(['01:00', '02:00', '03:00', '04:00', '05:00', '06:00', '07:00']),
    ).toHaveLength(6)
  })
  it('suggests an unused time', () => {
    expect(nextTimeIdea(['09:00'])).toBe('13:00')
    expect(nextTimeIdea([])).toBe('09:00')
  })
})

describe('dosesFor', () => {
  it('lists one dose per time, earliest first, skipping archived', () => {
    const doses = dosesFor(
      [
        med(),
        med({ id: 'b', name: 'Iron', times: ['13:00'], order: 1 }),
        med({ id: 'c', archived: true }),
      ],
      [],
      TODAY,
      TODAY,
      0,
    )
    expect(doses.map((d) => `${d.med.id}${d.slot}`)).toEqual(['a0', 'b0', 'a1'])
  })
  it('marks only untaken doses whose time has passed as overdue (today)', () => {
    const doses = dosesFor([med()], [log(1)], TODAY, TODAY, 10 * 60)
    expect(doses.map((d) => [d.taken, d.overdue])).toEqual([
      [false, true],
      [true, false],
    ])
    expect(dosesFor([med()], [], TODAY, TODAY, 21 * 60)[1]?.overdue).toBe(false)
  })
  it('treats untaken doses on past days as overdue and future days as not', () => {
    expect(dosesFor([med()], [], '2026-03-09', TODAY, 0).every((d) => d.overdue)).toBe(true)
    expect(dosesFor([med()], [], '2026-03-11', TODAY, 23 * 60).some((d) => d.overdue)).toBe(false)
  })
  it('ignores untaken logs and other days', () => {
    expect(takenSlots([log(0, TODAY, 'a', false), log(1, '2026-03-09')], 'a', TODAY).size).toBe(0)
  })
  it('ignores logs for slots that no longer exist', () => {
    const doses = dosesFor([med({ times: ['09:00'] })], [log(1)], TODAY, TODAY, 0)
    expect(doses).toHaveLength(1)
    expect(allTaken(doses)).toBe(false)
  })
})

describe('dosesFor before the medicine existed', () => {
  const created = new Date(2026, 2, 10, 15, 0).getTime()
  it('has no doses on days before the creation date, and has them from that day', () => {
    const m = med({ createdAt: created })
    expect(dosesFor([m], [], '2026-03-09', TODAY, 0)).toEqual([])
    expect(dosesFor([m], [], '2026-03-10', TODAY, 0)).toHaveLength(2)
  })
})

describe('allTaken / nextDose / progressLine', () => {
  it('is false for no doses, true when all taken', () => {
    expect(allTaken([])).toBe(false)
    const doses = dosesFor([med()], [log(0), log(1)], TODAY, TODAY, 0)
    expect(allTaken(doses)).toBe(true)
    expect(nextDose(doses)).toBeUndefined()
  })
  it('finds the earliest untaken dose', () => {
    const doses = dosesFor([med()], [log(0)], TODAY, TODAY, 0)
    expect(nextDose(doses)?.slot).toBe(1)
    expect(progressLine(doses, TODAY, TODAY)).toBe('1 of 2 taken today')
    expect(progressLine(doses, '2026-03-09', TODAY)).toBe('1 of 2 taken that day')
  })
})

describe('adherenceStrip', () => {
  it('has 30 days ending today', () => {
    const s = adherenceStrip(med(), [], TODAY, 0)
    expect(s).toHaveLength(30)
    expect(s.at(-1)?.date).toBe(TODAY)
    expect(s[0]?.date).toBe('2026-02-09')
  })
  it('classifies full, partial, missed and counts today only once due or taken', () => {
    const logs = [log(0, '2026-03-09'), log(1, '2026-03-09'), log(0, '2026-03-08'), log(0)]
    const s = adherenceStrip(med(), logs, TODAY, 10 * 60, '2026-03-08')
    const by = Object.fromEntries(s.map((d) => [d.date, d]))
    expect(by['2026-03-09']?.state).toBe('full')
    expect(by['2026-03-08']?.state).toBe('partial')
    expect(by['2026-03-07']?.state).toBe('none') // before the medicine existed
    // today: 09:00 taken (due), 21:00 not yet due
    expect(by[TODAY]).toMatchObject({ taken: 1, due: 1, state: 'full' })
  })
  it('counts a missed day and a dose taken early', () => {
    const s = adherenceStrip(med(), [log(1)], TODAY, 8 * 60, '2026-03-09')
    expect(s.find((d) => d.date === '2026-03-09')?.state).toBe('missed')
    expect(s.at(-1)).toMatchObject({ taken: 1, due: 1 })
  })
  it('totals and describes', () => {
    const s = adherenceStrip(med(), [log(0, '2026-03-09')], TODAY, 0, '2026-03-09')
    expect(adherenceTotals(s)).toEqual({ taken: 1, due: 2 })
    expect(adherenceLine(s)).toBe('Taken 1 of 2 doses in the last 30 days')
    expect(adherenceLine(adherenceStrip(med(), [], TODAY, 0, TODAY))).toBe('No doses due yet')
  })
})

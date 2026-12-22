import { describe, expect, it } from 'vitest'
import { newRowSchemas, rowSchemas } from './schema'
import { fromWire, toWire } from './sync/wire'
import type { RowOf, TableName } from './types'

const D = '2026-03-04'
const UUID = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b'
const ok = (schema: { safeParse: (v: unknown) => { success: boolean } }, v: unknown) =>
  schema.safeParse(v).success

const habitBase = {
  name: 'Read',
  icon: 'Book',
  color: 'teal',
  schedule: { kind: 'daily' },
  archived: false,
  order: 0,
}

describe('habit additions', () => {
  const s = newRowSchemas.habits
  it('accepts old rows without the new fields', () => {
    expect(ok(s, habitBase)).toBe(true)
  })
  it('target is an int 2..100000', () => {
    for (const target of [2, 20, 100_000]) expect(ok(s, { ...habitBase, target })).toBe(true)
    for (const target of [1, 0, -3, 2.5, 100_001]) {
      expect(ok(s, { ...habitBase, target })).toBe(false)
    }
  })
  it('unit is 1..24 chars', () => {
    expect(ok(s, { ...habitBase, unit: 'pages' })).toBe(true)
    expect(ok(s, { ...habitBase, unit: 'x'.repeat(24) })).toBe(true)
    expect(ok(s, { ...habitBase, unit: 'x'.repeat(25) })).toBe(false)
    expect(ok(s, { ...habitBase, unit: '' })).toBe(false)
    expect(ok(s, { ...habitBase, unit: '   ' })).toBe(false)
  })
  it('restDays are unique weekdays 0..6', () => {
    expect(ok(s, { ...habitBase, restDays: [] })).toBe(true)
    expect(ok(s, { ...habitBase, restDays: [0, 6] })).toBe(true)
    expect(ok(s, { ...habitBase, restDays: [0, 1, 2, 3, 4, 5, 6] })).toBe(true)
    expect(ok(s, { ...habitBase, restDays: [1, 1] })).toBe(false)
    expect(ok(s, { ...habitBase, restDays: [7] })).toBe(false)
    expect(ok(s, { ...habitBase, restDays: [-1] })).toBe(false)
    expect(ok(s, { ...habitBase, restDays: [1.5] })).toBe(false)
  })
  it('reminderTime is HH:mm', () => {
    expect(ok(s, { ...habitBase, reminderTime: '07:30' })).toBe(true)
    expect(ok(s, { ...habitBase, reminderTime: '24:00' })).toBe(false)
    expect(ok(s, { ...habitBase, reminderTime: '7:30' })).toBe(false)
  })
})

describe('habit log, sleep, weight, expense additions', () => {
  it('habit log count and skipped', () => {
    const s = newRowSchemas.habitLogs
    const base = { habitId: UUID, date: D, done: false }
    expect(ok(s, base)).toBe(true)
    expect(ok(s, { ...base, count: 0, skipped: true })).toBe(true)
    expect(ok(s, { ...base, count: 1_000_000 })).toBe(true)
    expect(ok(s, { ...base, count: 1_000_001 })).toBe(false)
    expect(ok(s, { ...base, count: -1 })).toBe(false)
    expect(ok(s, { ...base, count: 1.5 })).toBe(false)
    expect(ok(s, { ...base, skipped: 'yes' })).toBe(false)
  })
  it('sleep source', () => {
    const s = newRowSchemas.sleepLogs
    const base = { date: D, bedTime: '23:00', wakeTime: '07:00', hours: 8, quality: 4 }
    expect(ok(s, base)).toBe(true)
    expect(ok(s, { ...base, source: 'health-connect' })).toBe(true)
    expect(ok(s, { ...base, source: 'manual' })).toBe(true)
    expect(ok(s, { ...base, source: 'import' })).toBe(false)
  })
  it('weight source accepts health-connect', () => {
    const base = { date: D, weightKg: 70 }
    for (const source of ['manual', 'import', 'health-connect']) {
      expect(ok(newRowSchemas.weightLogs, { ...base, source })).toBe(true)
    }
    expect(ok(newRowSchemas.weightLogs, { ...base, source: 'scraped' })).toBe(false)
  })
  it('expense recurringId is a uuid', () => {
    const base = { date: D, amount: 100, category: 'Rent' }
    expect(ok(newRowSchemas.expenses, { ...base, recurringId: UUID })).toBe(true)
    expect(ok(newRowSchemas.expenses, { ...base, recurringId: 'nope' })).toBe(false)
  })
})

describe('pauses', () => {
  const s = newRowSchemas.pauses
  it('until may be null (still paused) or a date', () => {
    expect(ok(s, { from: D, until: null })).toBe(true)
    expect(ok(s, { from: D, until: '2026-03-10', note: 'trip' })).toBe(true)
    expect(ok(s, { from: D })).toBe(false)
    expect(ok(s, { from: D, until: '2026-02-30' })).toBe(false)
    expect(ok(s, { from: 'x', until: null })).toBe(false)
    expect(ok(s, { from: D, until: null, note: 'n'.repeat(5001) })).toBe(false)
  })
})

describe('stepLogs', () => {
  const s = newRowSchemas.stepLogs
  it('steps int 0..200000, known source', () => {
    for (const steps of [0, 8000, 200_000]) {
      expect(ok(s, { date: D, steps, source: 'manual' })).toBe(true)
    }
    for (const steps of [-1, 200_001, 1.5]) {
      expect(ok(s, { date: D, steps, source: 'manual' })).toBe(false)
    }
    expect(ok(s, { date: D, steps: 1, source: 'health-connect' })).toBe(true)
    expect(ok(s, { date: D, steps: 1, source: 'fitbit' })).toBe(false)
    expect(ok(s, { date: D, steps: 1 })).toBe(false)
  })
})

describe('medications', () => {
  const s = newRowSchemas.medications
  const base = { name: 'Vitamin D', times: ['08:00'], archived: false, order: 0 }
  it('validates name, dose, note', () => {
    expect(ok(s, base)).toBe(true)
    expect(ok(s, { ...base, dose: '500 mg', note: 'with food' })).toBe(true)
    expect(ok(s, { ...base, name: '' })).toBe(false)
    expect(ok(s, { ...base, name: 'x'.repeat(81) })).toBe(false)
    expect(ok(s, { ...base, dose: 'x'.repeat(40) })).toBe(true)
    expect(ok(s, { ...base, dose: 'x'.repeat(41) })).toBe(false)
    expect(ok(s, { ...base, note: 'x'.repeat(5001) })).toBe(false)
  })
  it('times: 1..6 valid HH:mm, strictly ascending', () => {
    const six = ['06:00', '08:00', '10:00', '12:00', '14:00', '16:00']
    expect(ok(s, { ...base, times: [] })).toBe(false)
    expect(ok(s, { ...base, times: six })).toBe(true)
    expect(ok(s, { ...base, times: [...six, '18:00'] })).toBe(false)
    expect(ok(s, { ...base, times: ['09:00', '08:00'] })).toBe(false)
    expect(ok(s, { ...base, times: ['08:00', '08:00'] })).toBe(false)
    expect(ok(s, { ...base, times: ['25:00'] })).toBe(false)
  })
})

describe('medLogs', () => {
  const s = newRowSchemas.medLogs
  const base = { medicationId: UUID, date: D, slot: 0, taken: true }
  it('slot int 0..5, medicationId uuid', () => {
    expect(ok(s, base)).toBe(true)
    expect(ok(s, { ...base, slot: 5 })).toBe(true)
    expect(ok(s, { ...base, slot: 6 })).toBe(false)
    expect(ok(s, { ...base, slot: -1 })).toBe(false)
    expect(ok(s, { ...base, slot: 0.5 })).toBe(false)
    expect(ok(s, { ...base, medicationId: 'm1' })).toBe(false)
  })
})

describe('focusSessions', () => {
  const s = newRowSchemas.focusSessions
  const base = { date: D, startedAt: 1_700_000_000_000, minutes: 25, taskId: null }
  it('minutes 1..600, taskId uuid or null, label <= 80', () => {
    expect(ok(s, base)).toBe(true)
    expect(ok(s, { ...base, taskId: UUID, label: 'x'.repeat(80) })).toBe(true)
    expect(ok(s, { ...base, minutes: 0 })).toBe(false)
    expect(ok(s, { ...base, minutes: 601 })).toBe(false)
    expect(ok(s, { ...base, minutes: 600 })).toBe(true)
    expect(ok(s, { ...base, taskId: 't1' })).toBe(false)
    expect(ok(s, { ...base, label: 'x'.repeat(81) })).toBe(false)
    expect(ok(s, { ...base, startedAt: 1.5 })).toBe(false)
    expect(ok(s, { date: D, startedAt: 1, minutes: 25 })).toBe(false) // taskId must be present (null)
  })
})

describe('incomes', () => {
  const s = newRowSchemas.incomes
  const base = { date: '2026-03-05', amount: 5000000, source: 'Salary' }
  it('validates date, amount and source like the SQL checks', () => {
    expect(ok(s, base)).toBe(true)
    expect(ok(s, { ...base, note: 'March' })).toBe(true)
    expect(ok(s, { ...base, amount: 0 })).toBe(false)
    expect(ok(s, { ...base, amount: -5 })).toBe(false)
    expect(ok(s, { ...base, amount: 1.5 })).toBe(false)
    expect(ok(s, { ...base, source: '' })).toBe(false)
    expect(ok(s, { ...base, source: 'x'.repeat(81) })).toBe(false)
    expect(ok(s, { ...base, note: 'x'.repeat(5001) })).toBe(false)
    expect(ok(s, { ...base, date: '2026-3-5' })).toBe(false)
  })
})

describe('naps', () => {
  it('validates date and minutes like the SQL checks', () => {
    const s = newRowSchemas.naps
    expect(ok(s, { date: D, minutes: 1 })).toBe(true)
    expect(ok(s, { date: D, minutes: 720 })).toBe(true)
    expect(ok(s, { date: D, minutes: 0 })).toBe(false)
    expect(ok(s, { date: D, minutes: 721 })).toBe(false)
    expect(ok(s, { date: D, minutes: 20.5 })).toBe(false)
  })
})

describe('recurringExpenses', () => {
  const s = newRowSchemas.recurringExpenses
  const base = {
    amount: 1500000,
    category: 'Rent',
    dayOfMonth: 1,
    startMonth: '2026-03',
    active: true,
  }
  it('validates amount, day, month', () => {
    expect(ok(s, base)).toBe(true)
    expect(ok(s, { ...base, amount: 0 })).toBe(false)
    expect(ok(s, { ...base, amount: 1.5 })).toBe(false)
    expect(ok(s, { ...base, category: '' })).toBe(false)
    expect(ok(s, { ...base, category: 'x'.repeat(81) })).toBe(false)
    expect(ok(s, { ...base, note: 'x'.repeat(5001) })).toBe(false)
    for (const dayOfMonth of [1, 31]) expect(ok(s, { ...base, dayOfMonth })).toBe(true)
    for (const dayOfMonth of [0, 32, 1.5]) expect(ok(s, { ...base, dayOfMonth })).toBe(false)
    for (const startMonth of ['2026-13', '2026-00', '2026-3', '2026-03-01', 'March']) {
      expect(ok(s, { ...base, startMonth })).toBe(false)
    }
  })
})

describe('wire round-trips for the new tables and columns', () => {
  const b = {
    id: UUID,
    userId: 'u',
    createdAt: 1,
    updatedAt: 2,
    deletedAt: null,
    dirty: 1 as const,
  }
  function roundTrip<T extends TableName>(table: T, row: RowOf<T>) {
    const wire = { ...toWire(table, row), synced_at: 7 }
    const back = fromWire(wire)
    const parsed = rowSchemas[table].safeParse({ ...back, dirty: 1 })
    expect(parsed.success).toBe(true)
    return { wire, parsed: parsed.data as unknown as Record<string, unknown> }
  }
  const habit = {
    ...b,
    ...habitBase,
    color: 'teal' as const,
    schedule: { kind: 'daily' as const },
  }

  it('habit: new columns go out as NULL when unset, and come back absent', () => {
    const { wire, parsed } = roundTrip('habits', habit)
    expect(wire).toMatchObject({ target: null, unit: null, rest_days: null, reminder_time: null })
    for (const k of ['target', 'unit', 'restDays', 'reminderTime']) {
      expect(parsed).not.toHaveProperty(k)
    }
  })
  it('habit: set values keep their shape (rest_days is an array)', () => {
    const { wire, parsed } = roundTrip('habits', {
      ...habit,
      target: 20,
      unit: 'pages',
      restDays: [0, 6],
      reminderTime: '07:30',
    })
    expect(wire).toMatchObject({
      target: 20,
      unit: 'pages',
      rest_days: [0, 6],
      reminder_time: '07:30',
    })
    expect(parsed).toMatchObject({
      target: 20,
      unit: 'pages',
      restDays: [0, 6],
      reminderTime: '07:30',
    })
  })
  it('habit log: count and skipped are NULL when unset; 0 and false survive', () => {
    const log = { ...b, habitId: UUID, date: D, done: false }
    const plain = roundTrip('habitLogs', log)
    expect(plain.wire).toMatchObject({ count: null, skipped: null })
    expect(plain.parsed).not.toHaveProperty('count')
    expect(plain.parsed).not.toHaveProperty('skipped')
    const zero = roundTrip('habitLogs', { ...log, count: 0, skipped: false })
    expect(zero.wire).toMatchObject({ count: 0, skipped: false })
    expect(zero.parsed).toMatchObject({ count: 0, skipped: false })
  })
  it('sleep source and weight health-connect', () => {
    const sleep = {
      ...b,
      date: D,
      bedTime: '23:00',
      wakeTime: '07:00',
      hours: 8,
      quality: 4 as const,
    }
    expect(toWire('sleepLogs', sleep)).toHaveProperty('source', null)
    expect(roundTrip('sleepLogs', sleep).parsed).not.toHaveProperty('source')
    expect(roundTrip('sleepLogs', { ...sleep, source: 'health-connect' }).parsed).toHaveProperty(
      'source',
      'health-connect',
    )
    const weight = { ...b, date: D, weightKg: 70, source: 'health-connect' as const }
    expect(roundTrip('weightLogs', weight).parsed).toHaveProperty('source', 'health-connect')
  })
  it('expense recurringId', () => {
    const e = { ...b, date: D, amount: 100, category: 'Rent' }
    expect(toWire('expenses', e)).toHaveProperty('recurring_id', null)
    expect(roundTrip('expenses', e).parsed).not.toHaveProperty('recurringId')
    const withId = roundTrip('expenses', { ...e, recurringId: UUID })
    expect(withId.wire).toHaveProperty('recurring_id', UUID)
    expect(withId.parsed).toHaveProperty('recurringId', UUID)
  })
  it('pauses: until null stays null, note null becomes absent', () => {
    const open = roundTrip('pauses', { ...b, from: D, until: null })
    expect(open.wire).toMatchObject({ from_date: D, until: null, note: null })
    expect(open.parsed.until).toBeNull()
    expect(open.parsed).not.toHaveProperty('note')
    const closed = roundTrip('pauses', { ...b, from: D, until: '2026-03-09', note: 'trip' })
    expect(closed.parsed).toMatchObject({ until: '2026-03-09', note: 'trip' })
  })
  it('stepLogs', () => {
    const r = roundTrip('stepLogs', { ...b, date: D, steps: 8421, source: 'health-connect' })
    expect(r.wire).toMatchObject({ date: D, steps: 8421, source: 'health-connect' })
    expect(r.parsed).toMatchObject({ steps: 8421, source: 'health-connect' })
  })
  it('medications: sort_order, times array, dose and note NULL -> absent', () => {
    const m = { ...b, name: 'Vit D', times: ['08:00', '20:00'], archived: false, order: 2 }
    const r = roundTrip('medications', m)
    expect(r.wire).toMatchObject({
      sort_order: 2,
      times: ['08:00', '20:00'],
      dose: null,
      note: null,
    })
    expect(r.parsed).not.toHaveProperty('dose')
    expect(r.parsed).not.toHaveProperty('note')
    expect(roundTrip('medications', { ...m, dose: '500 mg' }).parsed).toHaveProperty(
      'dose',
      '500 mg',
    )
  })
  it('medLogs', () => {
    const r = roundTrip('medLogs', { ...b, medicationId: UUID, date: D, slot: 1, taken: true })
    expect(r.wire).toMatchObject({ medication_id: UUID, slot: 1, taken: true })
  })
  it('focusSessions: taskId null stays null, label NULL -> absent', () => {
    const f = { ...b, date: D, startedAt: 1_700_000_000_000, minutes: 25, taskId: null }
    const r = roundTrip('focusSessions', f)
    expect(r.wire).toMatchObject({ started_at: 1_700_000_000_000, task_id: null, label: null })
    expect(r.parsed.taskId).toBeNull()
    expect(r.parsed).not.toHaveProperty('label')
    expect(roundTrip('focusSessions', { ...f, taskId: UUID, label: 'Essay' }).parsed).toMatchObject(
      { taskId: UUID, label: 'Essay' },
    )
  })
  it('incomes: note NULL -> absent, source and amount survive', () => {
    const r = roundTrip('incomes', { ...b, date: D, amount: 4250050, source: 'Freelance' })
    expect(r.wire).toMatchObject({ date: D, amount: 4250050, source: 'Freelance', note: null })
    expect(r.parsed).not.toHaveProperty('note')
    expect(r.parsed).toMatchObject({ amount: 4250050, source: 'Freelance' })
    expect(
      roundTrip('incomes', { ...b, date: D, amount: 1, source: 'Gift', note: 'Diwali' }).parsed,
    ).toHaveProperty('note', 'Diwali')
  })
  it('naps', () => {
    const r = roundTrip('naps', { ...b, date: D, minutes: 25 })
    expect(r.wire).toMatchObject({ date: D, minutes: 25 })
    expect(r.parsed).toMatchObject({ date: D, minutes: 25 })
  })
  it('recurringExpenses', () => {
    const r = roundTrip('recurringExpenses', {
      ...b,
      amount: 1500000,
      category: 'Rent',
      dayOfMonth: 31,
      startMonth: '2026-03',
      active: true,
    })
    expect(r.wire).toMatchObject({ day_of_month: 31, start_month: '2026-03', note: null })
    expect(r.parsed).not.toHaveProperty('note')
  })
})

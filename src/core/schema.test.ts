import { z } from 'zod'
import { describe, expect, it } from 'vitest'
import { categoryColorSchema, newRowSchemas, rowSchemas } from './schema'

// These limits mirror the CHECK constraints in supabase/migrations/0001_init.sql. A row that zod
// accepts but Postgres refuses would fail every push and block sync, so the two must agree.
const D = '2026-03-04'
const UUID = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b'
const s = (n: number) => 'x'.repeat(n)

describe('schema matches the database constraints', () => {
  const cases: [
    string,
    { safeParse: (v: unknown) => { success: boolean } },
    object,
    string,
    number,
  ][] = [
    [
      'habit icon',
      newRowSchemas.habits,
      { name: 'a', color: 'teal', schedule: { kind: 'daily' }, archived: false, order: 0 },
      'icon',
      64,
    ],
    ['workout type', newRowSchemas.workouts, { date: D, minutes: 5, intensity: 1 }, 'type', 80],
    ['expense category', newRowSchemas.expenses, { date: D, amount: 1 }, 'category', 80],
    ['budget category', newRowSchemas.budgets, { monthlyLimit: 1 }, 'category', 80],
    ['mood note', newRowSchemas.moodLogs, { date: D, mood: 3, energy: 3, tags: [] }, 'note', 5000],
    [
      'workout note',
      newRowSchemas.workouts,
      { date: D, type: 'a', minutes: 5, intensity: 1 },
      'note',
      5000,
    ],
    ['expense note', newRowSchemas.expenses, { date: D, amount: 1, category: 'a' }, 'note', 5000],
    ['journal body', newRowSchemas.journal, { date: D }, 'body', 200000],
    ['journal prompt', newRowSchemas.journal, { date: D, body: '' }, 'prompt', 1000],
  ]
  it.each(cases)('%s has the same max length', (_n, schema, base, key, max) => {
    expect(schema.safeParse({ ...base, [key]: s(max) }).success).toBe(true)
    expect(schema.safeParse({ ...base, [key]: s(max + 1) }).success).toBe(false)
  })

  it('habitId must be a uuid', () => {
    expect(newRowSchemas.habitLogs.safeParse({ habitId: 'h1', date: D, done: true }).success).toBe(
      false,
    )
    expect(newRowSchemas.habitLogs.safeParse({ habitId: UUID, date: D, done: true }).success).toBe(
      true,
    )
  })

  it('integer columns are bounded like Postgres integer', () => {
    const base = { date: D }
    expect(newRowSchemas.waterLogs.safeParse({ ...base, glasses: 1_000_000 }).success).toBe(true)
    expect(newRowSchemas.waterLogs.safeParse({ ...base, glasses: 1_000_001 }).success).toBe(false)
    const w = { ...base, type: 'a', intensity: 1 }
    expect(newRowSchemas.workouts.safeParse({ ...w, minutes: 1_000_000 }).success).toBe(true)
    expect(newRowSchemas.workouts.safeParse({ ...w, minutes: 1_000_001 }).success).toBe(false)
  })

  it('weight logs: kg bounds, optional time, source and note', () => {
    const ok = { date: D, weightKg: 72.4 }
    expect(newRowSchemas.weightLogs.safeParse(ok).success).toBe(true)
    expect(
      newRowSchemas.weightLogs.safeParse({ ...ok, time: '07:30', note: 'x', source: 'import' })
        .success,
    ).toBe(true)
    for (const bad of [0, 0.99, 1000.1, -5, Number.NaN]) {
      expect(newRowSchemas.weightLogs.safeParse({ ...ok, weightKg: bad }).success).toBe(false)
    }
    expect(newRowSchemas.weightLogs.safeParse({ ...ok, time: '25:00' }).success).toBe(false)
    expect(newRowSchemas.weightLogs.safeParse({ ...ok, source: 'scraped' }).success).toBe(false)
    expect(newRowSchemas.weightLogs.safeParse({ ...ok, note: 'n'.repeat(5001) }).success).toBe(
      false,
    )
  })

  it('period logs: fixed flow and symptom lists, optional note up to 5000', () => {
    const ok = { date: D, flow: 'medium', symptoms: ['cramps', 'tired'] }
    expect(newRowSchemas.periodLogs.safeParse(ok).success).toBe(true)
    expect(newRowSchemas.periodLogs.safeParse({ ...ok, symptoms: [] }).success).toBe(true)
    expect(newRowSchemas.periodLogs.safeParse({ ...ok, note: 'n'.repeat(5000) }).success).toBe(true)
    for (const flow of ['spotting', 'light', 'medium', 'heavy']) {
      expect(newRowSchemas.periodLogs.safeParse({ ...ok, flow }).success).toBe(true)
    }
    expect(newRowSchemas.periodLogs.safeParse({ ...ok, flow: 'torrential' }).success).toBe(false)
    expect(newRowSchemas.periodLogs.safeParse({ ...ok, flow: undefined }).success).toBe(false)
    expect(newRowSchemas.periodLogs.safeParse({ ...ok, symptoms: ['hiccups'] }).success).toBe(false)
    expect(newRowSchemas.periodLogs.safeParse({ ...ok, symptoms: 'cramps' }).success).toBe(false)
    expect(newRowSchemas.periodLogs.safeParse({ ...ok, note: 'n'.repeat(5001) }).success).toBe(
      false,
    )
    expect(newRowSchemas.periodLogs.safeParse({ ...ok, date: '2026-02-30' }).success).toBe(false)
  })

  it('timestamps and doneAt must be integers', () => {
    const base = { id: UUID, userId: null, dirty: 0, createdAt: 1, updatedAt: 1, deletedAt: null }
    const row = { ...base, date: D, glasses: 1 }
    expect(rowSchemas.waterLogs.safeParse(row).success).toBe(true)
    for (const k of ['createdAt', 'updatedAt', 'deletedAt'] as const) {
      expect(rowSchemas.waterLogs.safeParse({ ...row, [k]: 1.5 }).success).toBe(false)
    }
    const task = { ...base, title: 't', dueDate: null, priority: 1, doneAt: 2 }
    expect(rowSchemas.tasks.safeParse(task).success).toBe(true)
    expect(rowSchemas.tasks.safeParse({ ...task, doneAt: 2.5 }).success).toBe(false)
  })

  it('row ids must be uuids (the id column is uuid)', () => {
    const row = {
      id: 'abc',
      userId: null,
      dirty: 0,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
      date: D,
      glasses: 1,
    }
    expect(rowSchemas.waterLogs.safeParse(row).success).toBe(false)
  })

  it('mood tags are strings', () => {
    expect(
      newRowSchemas.moodLogs.safeParse({ date: D, mood: 3, energy: 3, tags: [1] }).success,
    ).toBe(false)
  })
})

describe('zod under a strict CSP', () => {
  it('turns off zod JIT so it never probes eval (blocked by script-src without unsafe-eval)', () => {
    expect(z.config().jitless).toBe(true)
  })
})

describe('habit colours', () => {
  it('accepts original and new colours, rejects unknown ones', () => {
    for (const c of [
      'teal',
      'orange',
      'emerald',
      'cyan',
      'indigo',
      'fuchsia',
      'pink',
      'red',
      'yellow',
      'stone',
    ]) {
      expect(categoryColorSchema.safeParse(c).success).toBe(true)
    }
    expect(categoryColorSchema.safeParse('magenta').success).toBe(false)
  })
})

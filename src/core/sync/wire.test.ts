import { describe, expect, it } from 'vitest'
import { PG_TABLE, fromWire, toWire } from './wire'

const habit = {
  id: '0190a1a0-0000-7000-8000-000000000001',
  userId: 'u1',
  createdAt: 1,
  updatedAt: 2,
  deletedAt: null,
  dirty: 1 as const,
  name: 'Read',
  icon: 'BookOpen',
  color: 'teal' as const,
  schedule: { kind: 'daily' as const },
  archived: false,
  order: 3,
}

describe('wire mapping', () => {
  it('maps camelCase to snake_case columns, renames order, and drops dirty', () => {
    expect(toWire('habits', habit)).toEqual({
      id: habit.id,
      user_id: 'u1',
      created_at: 1,
      updated_at: 2,
      deleted_at: null,
      name: 'Read',
      icon: 'BookOpen',
      color: 'teal',
      schedule: { kind: 'daily' },
      archived: false,
      sort_order: 3,
      target: null,
      unit: null,
      rest_days: null,
      reminder_time: null,
    })
  })

  it('round-trips through fromWire and ignores the server-only synced_at', () => {
    const wire = { ...toWire('habits', habit), synced_at: 99 }
    const expected = { ...habit, dirty: undefined }
    expect(fromWire(wire)).toEqual(expected)
  })

  it('turns null optional columns back into absent keys but keeps nullable fields', () => {
    const back = fromWire({
      id: 'x',
      user_id: 'u',
      created_at: 1,
      updated_at: 1,
      deleted_at: null,
      due_date: null,
      done_at: null,
      note: null,
    })
    expect(back).toEqual({
      id: 'x',
      userId: 'u',
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
      dueDate: null,
      doneAt: null,
    })
  })

  it('returns null for non-object input', () => {
    expect(fromWire('nope')).toBeNull()
    expect(fromWire(null)).toBeNull()
  })

  it('names every table', () => {
    expect(PG_TABLE.habitLogs).toBe('habit_logs')
    expect(PG_TABLE.weightLogs).toBe('weight_logs')
    expect(PG_TABLE.periodLogs).toBe('period_logs')
    expect(PG_TABLE.badHabits).toBe('bad_habits')
    expect(PG_TABLE.badHabitLogs).toBe('bad_habit_logs')
    expect(Object.keys(PG_TABLE)).toHaveLength(21)
  })

  it('sends explicit null for a cleared optional column so the server forgets the old text', () => {
    const base = {
      id: 'x',
      userId: 'u',
      createdAt: 1,
      updatedAt: 2,
      deletedAt: null,
      dirty: 1 as const,
    }
    const mood = { ...base, date: '2026-01-01', mood: 3 as const, energy: 3 as const, tags: [] }
    expect(toWire('moodLogs', mood)).toHaveProperty('note', null)
    expect(toWire('moodLogs', { ...mood, note: 'hi' })).toHaveProperty('note', 'hi')
    const workout = { ...base, date: '2026-01-01', type: 'Run', minutes: 5, intensity: 1 as const }
    expect(toWire('workouts', workout)).toHaveProperty('note', null)
    const expense = { ...base, date: '2026-01-01', amount: 1, category: 'Food' }
    expect(toWire('expenses', expense)).toHaveProperty('note', null)
    const journal = { ...base, date: '2026-01-01', body: '' }
    expect(toWire('journal', journal)).toHaveProperty('prompt', null)
    const weight = { ...base, date: '2026-01-01', weightKg: 72.4 }
    expect(toWire('weightLogs', weight)).toMatchObject({
      weight_kg: 72.4,
      time: null,
      note: null,
      source: null,
    })
    expect(
      toWire('weightLogs', { ...weight, time: '07:30', source: 'import' as const }),
    ).toMatchObject({
      time: '07:30',
      source: 'import',
    })
    const period = {
      ...base,
      date: '2026-01-01',
      flow: 'light' as const,
      symptoms: ['cramps' as const],
    }
    expect(toWire('periodLogs', period)).toMatchObject({
      flow: 'light',
      symptoms: ['cramps'],
      note: null,
    })
    expect(toWire('periodLogs', { ...period, note: 'hi' })).toHaveProperty('note', 'hi')
    const bad = { ...base, name: 'Doomscrolling', archived: false, order: 1 }
    expect(toWire('badHabits', bad)).toMatchObject({
      name: 'Doomscrolling',
      sort_order: 1,
      note: null,
    })
    expect(toWire('badHabits', { ...bad, note: 'why' })).toHaveProperty('note', 'why')
    const badLog = { ...base, badHabitId: 'h1', date: '2026-01-01', clean: true }
    expect(toWire('badHabitLogs', badLog)).toMatchObject({ bad_habit_id: 'h1', clean: true })
    // A cleared note comes back from the server as null and is absent locally.
    const back = fromWire({ ...toWire('periodLogs', period), synced_at: 5 })
    expect(back).toMatchObject({ flow: 'light', symptoms: ['cramps'] })
    expect(back).not.toHaveProperty('note')
    // Tables without optional columns gain nothing.
    expect(toWire('habits', habit)).not.toHaveProperty('note')
  })

  it('maps a null optional column back to an absent key (both directions agree)', () => {
    const wire = toWire('journal', {
      id: 'x',
      userId: 'u',
      createdAt: 1,
      updatedAt: 2,
      deletedAt: null,
      dirty: 1,
      date: '2026-01-01',
      body: 'b',
    })
    const back = fromWire(wire)
    expect(back).not.toBeNull()
    expect('prompt' in (back ?? {})).toBe(false)
  })
})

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
    expect(Object.keys(PG_TABLE)).toHaveLength(10)
  })
})

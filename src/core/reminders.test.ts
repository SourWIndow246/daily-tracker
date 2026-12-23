import { describe, expect, it } from 'vitest'
import { DEFAULT_REMINDERS, migrateReminders } from './reminders'
import type { Reminder } from './types'
import { reminderSchema, settingsSchema } from './schema'

describe('DEFAULT_REMINDERS', () => {
  it('ships three prefilled reminders, all off, with ids 1 to 3', () => {
    expect(DEFAULT_REMINDERS.map((r) => r.id)).toEqual([1, 2, 3])
    expect(DEFAULT_REMINDERS.map((r) => r.time)).toEqual(['09:00', '21:00', '09:00'])
    expect(DEFAULT_REMINDERS.map((r) => r.label)).toEqual([
      'Morning check-in',
      'Evening log',
      'Water',
    ])
    expect(DEFAULT_REMINDERS.every((r) => !r.enabled)).toBe(true)
    for (const r of DEFAULT_REMINDERS) expect(reminderSchema.safeParse(r).success).toBe(true)
  })
})

const water = (patch = {}) => ({
  ...(DEFAULT_REMINDERS.find((r) => r.id === 3) as Reminder),
  enabled: true,
  ...patch,
})

describe('migrateReminders', () => {
  const old = [
    { id: 1, label: 'Morning check-in', body: 'b', time: '09:00', enabled: true },
    { id: 3, label: 'My water', body: 'w', time: '15:00', enabled: true },
  ] as const
  it('gives an old water reminder the default window and keeps its flag and label', () => {
    const [a, w] = migrateReminders(old as never)
    expect(a).toEqual(old[0])
    expect(w).toMatchObject({
      label: 'My water',
      enabled: true,
      time: '09:00',
      until: '21:00',
      everyMinutes: 90,
    })
  })
  it('leaves an already migrated reminder alone', () => {
    const custom = water({ time: '08:00', until: '18:00', everyMinutes: 120 })
    expect(migrateReminders([custom])).toEqual([custom])
  })
})

describe('settings schema and reminders', () => {
  it('parses old stored settings that have no reminders', () => {
    const parsed = settingsSchema.safeParse({ name: 'Asha', waterGoal: 8 })
    expect(parsed.success).toBe(true)
    expect(parsed.success && parsed.data.reminders).toBeUndefined()
  })
  it('accepts a valid reminders array and rejects a bad time', () => {
    expect(settingsSchema.safeParse({ reminders: DEFAULT_REMINDERS }).success).toBe(true)
    const oldWater = [{ id: 3, label: 'Water', body: 'x', time: '15:00', enabled: true }]
    expect(settingsSchema.safeParse({ reminders: oldWater }).success).toBe(true)
    const newWater = [{ ...oldWater[0], everyMinutes: 90, until: '21:00' }]
    expect(settingsSchema.safeParse({ reminders: newWater }).success).toBe(true)
    expect(
      settingsSchema.safeParse({ reminders: [{ ...newWater[0], everyMinutes: 5 }] }).success,
    ).toBe(false)
    expect(
      settingsSchema.safeParse({ reminders: [{ ...newWater[0], until: '25:00' }] }).success,
    ).toBe(false)
    const bad = [{ ...DEFAULT_REMINDERS[0], time: '25:00' }]
    expect(settingsSchema.safeParse({ reminders: bad }).success).toBe(false)
  })
})

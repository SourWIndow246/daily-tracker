import { describe, expect, it } from 'vitest'
import { DEFAULT_REMINDERS, parseTime, reminderSchema, toSchedule } from './reminders'
import { settingsSchema } from './schema'

describe('DEFAULT_REMINDERS', () => {
  it('ships three prefilled reminders, all off, with ids 1 to 3', () => {
    expect(DEFAULT_REMINDERS.map((r) => r.id)).toEqual([1, 2, 3])
    expect(DEFAULT_REMINDERS.map((r) => r.time)).toEqual(['09:00', '21:00', '15:00'])
    expect(DEFAULT_REMINDERS.map((r) => r.label)).toEqual([
      'Morning check-in',
      'Evening log',
      'Water',
    ])
    expect(DEFAULT_REMINDERS.every((r) => !r.enabled)).toBe(true)
    for (const r of DEFAULT_REMINDERS) expect(reminderSchema.safeParse(r).success).toBe(true)
  })
})

describe('parseTime', () => {
  it('splits HH:mm into numbers', () => {
    expect(parseTime('09:05')).toEqual({ hour: 9, minute: 5 })
    expect(parseTime('23:59')).toEqual({ hour: 23, minute: 59 })
    expect(parseTime('00:00')).toEqual({ hour: 0, minute: 0 })
  })
  it('rejects anything that is not a valid 24h time', () => {
    expect(parseTime('24:00')).toBeNull()
    expect(parseTime('9:00')).toBeNull()
    expect(parseTime('12:60')).toBeNull()
    expect(parseTime('')).toBeNull()
  })
})

describe('toSchedule', () => {
  it('returns nothing when every reminder is off', () => {
    expect(toSchedule(DEFAULT_REMINDERS)).toEqual([])
  })

  it('builds a daily, idle-safe payload with a stable id for each enabled reminder', () => {
    const reminders = DEFAULT_REMINDERS.map((r) => (r.id === 2 ? { ...r, enabled: true } : r))
    expect(toSchedule(reminders)).toEqual([
      {
        id: 2,
        title: 'Evening log',
        body: 'Log your mood and habits',
        channelId: 'reminders',
        smallIcon: 'ic_stat_reminder',
        schedule: { on: { hour: 21, minute: 0 }, allowWhileIdle: true },
        extra: { route: '/' },
      },
    ])
  })

  it('keeps ids stable when others are toggled, and skips malformed times', () => {
    const reminders = DEFAULT_REMINDERS.map((r) => ({
      ...r,
      enabled: true,
      time: r.id === 2 ? 'nope' : r.time,
    }))
    expect(toSchedule(reminders).map((n) => n.id)).toEqual([1, 3])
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
    const bad = [{ ...DEFAULT_REMINDERS[0], time: '25:00' }]
    expect(settingsSchema.safeParse({ reminders: bad }).success).toBe(false)
  })
})

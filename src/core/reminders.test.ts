import { describe, expect, it } from 'vitest'
import {
  DEFAULT_REMINDERS,
  MAX_WATER_SLOTS,
  REMINDER_IDS,
  formatClock,
  intervalLabel,
  migrateReminders,
  nextWaterTimes,
  parseTime,
  reminderSchema,
  toSchedule,
  waterSlots,
  waterWindowValid,
} from './reminders'
import type { Reminder } from './types'
import { settingsSchema } from './schema'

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
    const ids = toSchedule(reminders).map((n) => n.id)
    expect(ids.slice(0, 1)).toEqual([1])
    expect(ids.slice(1)).toEqual([300, 301, 302, 303, 304, 305, 306, 307, 308])
  })
})

const water = (patch = {}) => ({
  ...(DEFAULT_REMINDERS.find((r) => r.id === 3) as Reminder),
  enabled: true,
  ...patch,
})

describe('water slots', () => {
  it('expands 9:00 to 21:00 every 90 minutes into 9 slots, end inclusive', () => {
    const slots = waterSlots(water())
    expect(slots).toHaveLength(9)
    expect(slots[0]).toEqual({ hour: 9, minute: 0 })
    expect(slots[1]).toEqual({ hour: 10, minute: 30 })
    expect(slots[2]).toEqual({ hour: 12, minute: 0 })
    expect(slots[8]).toEqual({ hour: 21, minute: 0 })
  })
  it('schedules one daily notification per slot with stable ids from 300', () => {
    const out = toSchedule([water()])
    expect(out.map((n) => n.id)).toEqual([300, 301, 302, 303, 304, 305, 306, 307, 308])
    expect(out[1]).toMatchObject({
      title: 'Water',
      schedule: { on: { hour: 10, minute: 30 }, allowWhileIdle: true },
    })
    expect(toSchedule([water()]).map((n) => n.id)).toEqual(out.map((n) => n.id))
  })
  it('follows the interval and window; an end off the step is not reached', () => {
    expect(waterSlots(water({ everyMinutes: 60 }))).toHaveLength(13)
    expect(waterSlots(water({ everyMinutes: 120 }))).toHaveLength(7)
    expect(waterSlots(water({ until: '20:00' })).at(-1)).toEqual({ hour: 19, minute: 30 })
  })
  it('caps the slots a day', () => {
    const many = waterSlots(water({ time: '00:00', until: '23:59', everyMinutes: 30 }))
    expect(many).toHaveLength(MAX_WATER_SLOTS)
    expect(REMINDER_IDS).toContain(300 + MAX_WATER_SLOTS - 1)
  })
  it('does not cross midnight: an end before the start leaves the start time only', () => {
    expect(waterWindowValid({ time: '21:00', until: '02:00' })).toBe(false)
    expect(waterSlots(water({ time: '21:00', until: '02:00' }))).toEqual([{ hour: 21, minute: 0 }])
  })
  it('schedules nothing when off', () => {
    expect(toSchedule([water({ enabled: false })])).toEqual([])
  })
  it('lists the next times, rolling into tomorrow', () => {
    const at = (h: number, m: number) => new Date(2026, 0, 1, h, m)
    expect(nextWaterTimes(water(), at(9, 30))).toEqual(['10:30', '12:00', '13:30'])
    expect(nextWaterTimes(water(), at(20, 0))).toEqual(['21:00', '09:00', '10:30'])
    expect(nextWaterTimes(water(), at(22, 0))).toEqual(['09:00', '10:30', '12:00'])
  })
})

describe('cancel list', () => {
  it('covers ids 1 to 3 and the whole water range 300 to 339', () => {
    expect(REMINDER_IDS).toHaveLength(43)
    expect(REMINDER_IDS.slice(0, 3)).toEqual([1, 2, 3])
    expect(REMINDER_IDS[3]).toBe(300)
    expect(REMINDER_IDS.at(-1)).toBe(339)
  })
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

describe('labels', () => {
  it('formats clock times and intervals', () => {
    expect(formatClock('00:05')).toBe('12:05 AM')
    expect(formatClock('13:30')).toBe('1:30 PM')
    expect(formatClock('12:00')).toBe('12:00 PM')
    expect(intervalLabel(60)).toBe('hour')
    expect(intervalLabel(90)).toBe('1½ hours')
    expect(intervalLabel(120)).toBe('2 hours')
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

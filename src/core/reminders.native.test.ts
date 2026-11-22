import { beforeEach, describe, expect, it, vi } from 'vitest'

const plugin = vi.hoisted(() => ({
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
  createChannel: vi.fn(() => Promise.resolve()),
  cancel: vi.fn(() => Promise.resolve()),
  schedule: vi.fn(() => Promise.resolve({ notifications: [] })),
  getPending: vi.fn(),
  checkExactNotificationSetting: vi.fn(),
  changeExactNotificationSetting: vi.fn(),
}))
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: plugin }))

const loaded = vi.hoisted(() => ({ inputs: undefined as unknown }))
vi.mock('./reminders.load', () => ({ loadPlanInputs: () => Promise.resolve(loaded.inputs) }))

import { DEFAULT_REMINDERS } from './reminders'
import type { PlanInputs } from './reminders.inputs'
import {
  allowExactAlarms,
  exactAlarmsAllowed,
  requestReminderPermission,
  syncReminders,
} from './reminders.native'

// 08:00 on a Friday; Morning (9:00) and Evening (21:00) on, plus water when asked.
const NOW = new Date(2026, 10, 20, 8, 0)
const inputs = (over: Partial<PlanInputs> = {}, ...on: number[]): PlanInputs => ({
  now: NOW,
  reminders: DEFAULT_REMINDERS.map((r) => ({ ...r, enabled: on.includes(r.id) })),
  medicineReminders: true,
  skipIfLogged: true,
  waterGoal: 8,
  weekStartsOn: 1,
  habits: [],
  habitLogs: [],
  medications: [],
  medLogs: [],
  pauses: [],
  moodDates: [],
  sleepDates: [],
  waterGlasses: {},
  ...over,
})
const use = (over: Partial<PlanInputs> = {}, ...on: number[]) => {
  loaded.inputs = inputs(over, ...on)
}
type Ids = { notifications: { id: number }[] }
const cancelledIds = () =>
  (plugin.cancel.mock.calls[0] as unknown as [Ids])[0].notifications.map((n) => n.id)
const scheduledIds = () =>
  (plugin.schedule.mock.calls[0] as unknown as [Ids])[0].notifications.map((n) => n.id)

beforeEach(() => {
  vi.clearAllMocks()
  plugin.checkPermissions.mockResolvedValue({ display: 'granted' })
  plugin.requestPermissions.mockResolvedValue({ display: 'granted' })
  plugin.checkExactNotificationSetting.mockResolvedValue({ exact_alarm: 'denied' })
  plugin.getPending.mockResolvedValue({ notifications: [] })
  plugin.cancel.mockResolvedValue(undefined)
  plugin.schedule.mockResolvedValue({ notifications: [] })
})

describe('requestReminderPermission', () => {
  it('does not prompt when already granted', async () => {
    expect(await requestReminderPermission()).toBe(true)
    expect(plugin.requestPermissions).not.toHaveBeenCalled()
  })
  it('prompts when undecided and reports the answer', async () => {
    plugin.checkPermissions.mockResolvedValue({ display: 'prompt' })
    plugin.requestPermissions.mockResolvedValue({ display: 'denied' })
    expect(await requestReminderPermission()).toBe(false)
    expect(plugin.requestPermissions).toHaveBeenCalledTimes(1)
  })
})

describe('syncReminders', () => {
  it('creates the channel, cancels what it owns, then schedules the plan as one-shot times', async () => {
    use({}, 1, 2)
    await syncReminders()
    expect(plugin.createChannel).toHaveBeenCalledWith(expect.objectContaining({ id: 'reminders' }))
    // Three days of the two check-ins.
    expect(scheduledIds()).toEqual([100, 101, 110, 111, 120, 121])
    const first = (
      plugin.schedule.mock.calls[0] as unknown as [
        { notifications: { schedule: { at: Date; on?: unknown } }[] },
      ]
    )[0].notifications[0]
    expect(first?.schedule.at).toEqual(new Date(2026, 10, 20, 9, 0))
    expect(first?.schedule.on).toBeUndefined()
  })
  it('cancels the old repeating ids and any pending id in the planned ranges, nothing else', async () => {
    plugin.getPending.mockResolvedValue({
      notifications: [{ id: 3 }, { id: 305 }, { id: 1003 }, { id: 2001 }, { id: 5555 }, { id: 99 }],
    })
    use({}, 1)
    await syncReminders()
    const ids = cancelledIds()
    expect(ids).toEqual(expect.arrayContaining([1, 2, 3, 300, 339, 1003, 2001]))
    expect(ids).not.toContain(5555)
    expect(ids).not.toContain(99)
  })
  it('falls back to cancelling every planned id when pending ones cannot be listed', async () => {
    plugin.getPending.mockRejectedValue(new Error('nope'))
    use({}, 1)
    await syncReminders()
    expect(cancelledIds()).toEqual(expect.arrayContaining([1, 100, 543, 1499, 2499]))
  })
  it('turning water off still cancels its pending slots and schedules none of them', async () => {
    plugin.getPending.mockResolvedValue({ notifications: [{ id: 400 }, { id: 401 }] })
    use({}, 2)
    await syncReminders()
    expect(cancelledIds()).toEqual(expect.arrayContaining([400, 401]))
    expect(scheduledIds().every((id) => id >= 100 && id < 150)).toBe(true)
  })
  it('only cancels when nothing is planned', async () => {
    use({})
    await syncReminders()
    expect(plugin.cancel).toHaveBeenCalled()
    expect(plugin.schedule).not.toHaveBeenCalled()
  })
  it('does not schedule without permission', async () => {
    plugin.checkPermissions.mockResolvedValue({ display: 'denied' })
    use({}, 1)
    await syncReminders()
    expect(plugin.schedule).not.toHaveBeenCalled()
  })
  it('runs syncs one after another', async () => {
    use({}, 1)
    const order: string[] = []
    plugin.cancel.mockImplementation(async () => {
      order.push('cancel')
      await new Promise((r) => setTimeout(r, 5))
    })
    plugin.schedule.mockImplementation(async () => {
      order.push('schedule')
      return { notifications: [] }
    })
    await Promise.all([syncReminders(), syncReminders()])
    expect(order).toEqual(['cancel', 'schedule', 'cancel', 'schedule'])
  })
})

describe('exact alarms', () => {
  const scheduled = () =>
    (
      plugin.schedule.mock.calls.at(-1) as unknown as [
        { notifications: { isExactNotification: boolean }[] },
      ]
    )[0].notifications

  it('schedules inexact (never opening settings) until exact alarms are allowed', async () => {
    use({}, 1)
    await syncReminders()
    expect(scheduled().every((n) => n.isExactNotification === false)).toBe(true)
    expect(plugin.changeExactNotificationSetting).not.toHaveBeenCalled()
  })
  it('schedules on the exact minute once allowed', async () => {
    plugin.checkExactNotificationSetting.mockResolvedValue({ exact_alarm: 'granted' })
    use({}, 1, 2)
    await syncReminders()
    expect(scheduled().every((n) => n.isExactNotification === true)).toBe(true)
  })
  it('reports the setting, treating a plugin error as not allowed', async () => {
    plugin.checkExactNotificationSetting.mockResolvedValue({ exact_alarm: 'granted' })
    expect(await exactAlarmsAllowed()).toBe(true)
    plugin.checkExactNotificationSetting.mockRejectedValue(new Error('not android'))
    expect(await exactAlarmsAllowed()).toBe(false)
  })
  it('opens the system screen and returns the outcome', async () => {
    plugin.changeExactNotificationSetting.mockResolvedValue({ exact_alarm: 'granted' })
    expect(await allowExactAlarms()).toBe(true)
    expect(plugin.changeExactNotificationSetting).toHaveBeenCalledTimes(1)
  })
})

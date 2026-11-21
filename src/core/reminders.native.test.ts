import { beforeEach, describe, expect, it, vi } from 'vitest'

const plugin = vi.hoisted(() => ({
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
  createChannel: vi.fn(() => Promise.resolve()),
  cancel: vi.fn(() => Promise.resolve()),
  schedule: vi.fn(() => Promise.resolve({ notifications: [] })),
  checkExactNotificationSetting: vi.fn(),
  changeExactNotificationSetting: vi.fn(),
}))
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: plugin }))

import { DEFAULT_REMINDERS } from './reminders'
import {
  allowExactAlarms,
  exactAlarmsAllowed,
  requestReminderPermission,
  syncReminders,
} from './reminders.native'

const on = (...ids: number[]) =>
  DEFAULT_REMINDERS.map((r) => ({ ...r, enabled: ids.includes(r.id) }))

beforeEach(() => {
  vi.clearAllMocks()
  plugin.checkPermissions.mockResolvedValue({ display: 'granted' })
  plugin.requestPermissions.mockResolvedValue({ display: 'granted' })
  plugin.checkExactNotificationSetting.mockResolvedValue({ exact_alarm: 'denied' })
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
  it('creates the channel, cancels every reminder id, then schedules the enabled ones', async () => {
    await syncReminders(on(1, 3))
    expect(plugin.createChannel).toHaveBeenCalledWith(expect.objectContaining({ id: 'reminders' }))
    const cancelled = (
      plugin.cancel.mock.calls[0] as unknown as [{ notifications: { id: number }[] }]
    )[0].notifications.map((n) => n.id)
    expect(cancelled).toEqual(expect.arrayContaining([1, 2, 3, 300, 320, 339]))
    const call = plugin.schedule.mock.calls[0] as unknown as [{ notifications: { id: number }[] }]
    expect(call[0].notifications.map((n) => n.id)).toEqual([
      1, 300, 301, 302, 303, 304, 305, 306, 307, 308,
    ])
  })
  it('turning water off still cancels its slots and schedules none of them', async () => {
    await syncReminders(on(2))
    const cancelled = (
      plugin.cancel.mock.calls[0] as unknown as [{ notifications: { id: number }[] }]
    )[0].notifications.map((n) => n.id)
    expect(cancelled).toContain(308)
    const call = plugin.schedule.mock.calls[0] as unknown as [{ notifications: { id: number }[] }]
    expect(call[0].notifications.map((n) => n.id)).toEqual([2])
  })
  it('only cancels when everything is off', async () => {
    await syncReminders(on())
    expect(plugin.cancel).toHaveBeenCalled()
    expect(plugin.schedule).not.toHaveBeenCalled()
  })
  it('does not schedule without permission', async () => {
    plugin.checkPermissions.mockResolvedValue({ display: 'denied' })
    await syncReminders(on(1))
    expect(plugin.schedule).not.toHaveBeenCalled()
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
    await syncReminders(on(1))
    expect(scheduled().every((n) => n.isExactNotification === false)).toBe(true)
    expect(plugin.changeExactNotificationSetting).not.toHaveBeenCalled()
  })
  it('schedules on the exact minute once allowed', async () => {
    plugin.checkExactNotificationSetting.mockResolvedValue({ exact_alarm: 'granted' })
    await syncReminders(on(1, 2))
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

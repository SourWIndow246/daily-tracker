import { beforeEach, describe, expect, it, vi } from 'vitest'

const plugin = vi.hoisted(() => ({
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
  createChannel: vi.fn(() => Promise.resolve()),
  cancel: vi.fn(() => Promise.resolve()),
  schedule: vi.fn(() => Promise.resolve({ notifications: [] })),
}))
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: plugin }))

import { DEFAULT_REMINDERS } from './reminders'
import { requestReminderPermission, syncReminders } from './reminders.native'

const on = (...ids: number[]) =>
  DEFAULT_REMINDERS.map((r) => ({ ...r, enabled: ids.includes(r.id) }))

beforeEach(() => {
  vi.clearAllMocks()
  plugin.checkPermissions.mockResolvedValue({ display: 'granted' })
  plugin.requestPermissions.mockResolvedValue({ display: 'granted' })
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
  it('creates the channel, cancels ids 1 to 3, then schedules the enabled ones', async () => {
    await syncReminders(on(1, 3))
    expect(plugin.createChannel).toHaveBeenCalledWith(expect.objectContaining({ id: 'reminders' }))
    expect(plugin.cancel).toHaveBeenCalledWith({
      notifications: [{ id: 1 }, { id: 2 }, { id: 3 }],
    })
    const call = plugin.schedule.mock.calls[0] as unknown as [{ notifications: { id: number }[] }]
    expect(call[0].notifications.map((n) => n.id)).toEqual([1, 3])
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

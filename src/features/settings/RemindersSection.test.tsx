import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/core/db'
import { getSettings } from '@/core/settings'
import { ToastProvider } from '@/ui/Toast'

const mocks = vi.hoisted(() => ({
  native: true,
  requestReminderPermission: vi.fn(() => Promise.resolve(true)),
  syncReminders: vi.fn(() => Promise.resolve()),
  exactAlarmsAllowed: vi.fn(() => Promise.resolve(true)),
  allowExactAlarms: vi.fn(() => Promise.resolve(true)),
}))
vi.mock('@/core/platform', () => ({ isNative: () => mocks.native }))
vi.mock('@/core/reminders.native', () => ({
  requestReminderPermission: mocks.requestReminderPermission,
  syncReminders: mocks.syncReminders,
  exactAlarmsAllowed: mocks.exactAlarmsAllowed,
  allowExactAlarms: mocks.allowExactAlarms,
}))

import { RemindersSection } from './RemindersSection'

function renderSection() {
  return render(
    <ToastProvider>
      <RemindersSection />
    </ToastProvider>,
  )
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  vi.clearAllMocks()
  mocks.native = true
  mocks.requestReminderPermission.mockResolvedValue(true)
  mocks.exactAlarmsAllowed.mockResolvedValue(true)
})

describe('RemindersSection on the web', () => {
  it('says reminders live in the Android app and shows no controls', () => {
    mocks.native = false
    renderSection()
    expect(screen.getByText(/available in the Android app/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /on|off/i })).not.toBeInTheDocument()
  })
})

describe('RemindersSection in the app', () => {
  it('lists the three prefilled reminders, all off', () => {
    renderSection()
    for (const label of ['Morning check-in', 'Evening log', 'Water']) {
      expect(screen.getByDisplayValue(label)).toBeInTheDocument()
    }
    expect(screen.getByLabelText('Morning check-in time')).toHaveValue('09:00')
    expect(screen.getAllByRole('button', { pressed: false })).toHaveLength(3)
  })

  it('asks for permission, saves and schedules when a reminder is turned on', async () => {
    const user = userEvent.setup()
    renderSection()
    await user.click(within(screen.getByRole('group', { name: 'Evening log' })).getByRole('button'))
    await waitFor(async () => {
      const stored = (await getSettings()).reminders
      expect(stored.find((r) => r.id === 2)?.enabled).toBe(true)
    })
    expect(mocks.requestReminderPermission).toHaveBeenCalledTimes(1)
    expect(mocks.syncReminders).toHaveBeenCalled()
  })

  it('keeps the toggle off and explains when permission is refused', async () => {
    mocks.requestReminderPermission.mockResolvedValue(false)
    const user = userEvent.setup()
    renderSection()
    await user.click(within(screen.getByRole('group', { name: 'Water' })).getByRole('button'))
    expect(await screen.findByRole('alert')).toHaveTextContent(/notifications are off/i)
    expect((await getSettings()).reminders.every((r) => !r.enabled)).toBe(true)
    expect(mocks.syncReminders).not.toHaveBeenCalled()
  })

  it('saves a new time', async () => {
    renderSection()
    fireEvent.change(screen.getByLabelText('Water time'), { target: { value: '16:30' } })
    await waitFor(async () => {
      expect((await getSettings()).reminders.find((r) => r.id === 3)?.time).toBe('16:30')
    })
    expect(within(document.body).queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('RemindersSection exact timing', () => {
  const turnOnWater = async () => {
    const user = userEvent.setup()
    renderSection()
    await user.click(within(screen.getByRole('group', { name: 'Water' })).getByRole('button'))
    return user
  }

  it('offers exact timing when a reminder is on but exact alarms are not allowed', async () => {
    mocks.exactAlarmsAllowed.mockResolvedValue(false)
    const user = await turnOnWater()
    const btn = await screen.findByRole('button', { name: /exact minute/i })
    mocks.syncReminders.mockClear()
    await user.click(btn)
    expect(mocks.allowExactAlarms).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(mocks.syncReminders).toHaveBeenCalled())
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /exact minute/i })).not.toBeInTheDocument(),
    )
  })

  it('shows nothing extra when exact alarms are already allowed', async () => {
    await turnOnWater()
    await waitFor(() => expect(mocks.exactAlarmsAllowed).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: /exact minute/i })).not.toBeInTheDocument()
  })
})

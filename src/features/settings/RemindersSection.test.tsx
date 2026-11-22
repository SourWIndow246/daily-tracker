import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/core/db'
import { getSettings } from '@/core/settings'
import { MemoryRouter } from 'react-router'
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
    <MemoryRouter>
      <ToastProvider>
        <RemindersSection />
      </ToastProvider>
    </MemoryRouter>,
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
    expect(screen.queryByRole('switch', { name: /on|off/i })).not.toBeInTheDocument()
  })
})

describe('RemindersSection in the app', () => {
  it('lists the three prefilled reminders, all off', () => {
    renderSection()
    for (const label of ['Morning check-in', 'Evening log', 'Water']) {
      expect(screen.getByDisplayValue(label)).toBeInTheDocument()
    }
    expect(screen.getByLabelText('Morning check-in time')).toHaveValue('09:00')
    expect(screen.getAllByRole('switch', { checked: false })).toHaveLength(3)
  })

  it('asks for permission, saves and schedules when a reminder is turned on', async () => {
    const user = userEvent.setup()
    renderSection()
    await user.click(within(screen.getByRole('group', { name: 'Evening log' })).getByRole('switch'))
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
    await user.click(within(screen.getByRole('group', { name: 'Water' })).getByRole('switch'))
    expect(await screen.findByRole('alert')).toHaveTextContent(/notifications are off/i)
    expect((await getSettings()).reminders.every((r) => !r.enabled)).toBe(true)
    expect(mocks.syncReminders).not.toHaveBeenCalled()
  })

  it('saves a new time', async () => {
    renderSection()
    fireEvent.change(screen.getByLabelText('Evening log time'), { target: { value: '20:30' } })
    await waitFor(async () => {
      expect((await getSettings()).reminders.find((r) => r.id === 2)?.time).toBe('20:30')
    })
    expect(within(document.body).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows the water window and saves From, To and the interval', async () => {
    const user = userEvent.setup()
    renderSection()
    expect(screen.getByText('Every 1½ hours, 9:00 AM – 9:00 PM')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Water from'), { target: { value: '08:00' } })
    await waitFor(async () => {
      expect((await getSettings()).reminders.find((r) => r.id === 3)?.time).toBe('08:00')
    })
    fireEvent.change(screen.getByLabelText('Water until'), { target: { value: '20:00' } })
    const every = screen.getByRole('radiogroup', { name: 'Water interval' })
    await user.click(within(every).getByRole('radio', { name: '2 h' }))
    await waitFor(async () => {
      const w = (await getSettings()).reminders.find((r) => r.id === 3)
      expect(w).toMatchObject({ time: '08:00', until: '20:00', everyMinutes: 120 })
    })
    expect(await screen.findByText('Every 2 hours, 8:00 AM – 8:00 PM')).toBeInTheDocument()
  })

  it('refuses an end time before the start and says why', async () => {
    renderSection()
    fireEvent.change(screen.getByLabelText('Water until'), { target: { value: '08:00' } })
    expect(await screen.findByRole('alert')).toHaveTextContent(/after the start/i)
    expect((await getSettings()).reminders.find((r) => r.id === 3)?.until).toBe('21:00')
  })

  it('hints at the next water times once it is on', async () => {
    const user = userEvent.setup()
    renderSection()
    expect(screen.queryByText(/^Next:/)).not.toBeInTheDocument()
    await user.click(within(screen.getByRole('group', { name: 'Water' })).getByRole('switch'))
    expect(await screen.findByText(/^Next: \d+:\d\d (AM|PM), /)).toBeInTheDocument()
  })
})

async function addHabit(name: string, reminderTime?: string) {
  const now = Date.now()
  await db.table('habits').add({
    id: `h-${name}`,
    userId: null,
    createdAt: now - 10 * 86_400_000,
    updatedAt: now,
    deletedAt: null,
    dirty: 0,
    name,
    icon: 'Target',
    color: 'teal',
    schedule: { kind: 'daily' },
    archived: false,
    order: 0,
    ...(reminderTime ? { reminderTime } : {}),
  })
}

describe('RemindersSection smarter reminders', () => {
  it('saves the medicine and skip switches and re-plans', async () => {
    const user = userEvent.setup()
    renderSection()
    const med = screen.getByRole('switch', { name: /Medicine reminders/ })
    const skip = screen.getByRole('switch', { name: /Skip reminders for things I've logged/ })
    expect(med).toHaveAttribute('aria-checked', 'true')
    expect(skip).toHaveAttribute('aria-checked', 'true')
    await user.click(skip)
    await waitFor(async () => expect((await getSettings()).skipIfLogged).toBe(false))
    await user.click(med)
    await waitFor(async () => expect((await getSettings()).medicineReminders).toBe(false))
    expect(mocks.syncReminders).toHaveBeenCalledTimes(2)
  })

  it('asks for permission when medicine reminders are turned back on, and stays off if refused', async () => {
    const { setSettings } = await import('@/core/settings')
    await setSettings({ medicineReminders: false })
    mocks.requestReminderPermission.mockResolvedValue(false)
    const user = userEvent.setup()
    renderSection()
    await user.click(await screen.findByRole('switch', { name: /Medicine reminders/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/notifications are off/i)
    expect((await getSettings()).medicineReminders).toBe(false)
  })

  it('lists habits that have a reminder time, with whole names, linking to the habit', async () => {
    const long = 'Practise the guitar scales and a new song every single evening'
    await addHabit(long, '18:30')
    await addHabit('No reminder')
    renderSection()
    const link = await screen.findByRole('link', { name: new RegExp(long) })
    expect(link).toHaveAttribute('href', `/habits/h-${long}`)
    expect(link).toHaveTextContent('6:30 PM')
    expect(screen.queryByRole('link', { name: /No reminder/ })).not.toBeInTheDocument()
  })

  it('says so when no habit has a reminder', async () => {
    renderSection()
    expect(await screen.findByText(/No habit has a reminder yet/)).toBeInTheDocument()
  })

  it('shows what is coming up today', async () => {
    await addHabit('Stretch', '23:59')
    renderSection()
    const list = await screen.findByRole('list', { name: 'Upcoming reminders today' })
    expect(within(list).getByText('Time for Stretch')).toBeInTheDocument()
    expect(within(list).getByText('Habit')).toBeInTheDocument()
    expect(within(list).getByText('11:59 PM')).toBeInTheDocument()
  })

  it('says nothing more is coming when nothing is scheduled', async () => {
    renderSection()
    expect(await screen.findByText('Nothing more today.')).toBeInTheDocument()
    expect(screen.queryByText(/Open Daily once a day/)).not.toBeInTheDocument()
  })
})

describe('RemindersSection exact timing', () => {
  const turnOnWater = async () => {
    const user = userEvent.setup()
    renderSection()
    await user.click(within(screen.getByRole('group', { name: 'Water' })).getByRole('switch'))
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

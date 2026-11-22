import { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  native: false,
  requestReminderPermission: vi.fn(() => Promise.resolve(true)),
}))
vi.mock('@/core/platform', () => ({ isNative: () => mocks.native }))
vi.mock('@/core/reminders.native', () => ({
  requestReminderPermission: mocks.requestReminderPermission,
}))

import { HabitReminderField } from './HabitReminderField'

function Harness({ initial }: { initial?: string }) {
  const [value, setValue] = useState<string | undefined>(initial)
  return (
    <>
      <HabitReminderField value={value} onChange={setValue} />
      <output data-testid="value">{value ?? 'none'}</output>
    </>
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.native = false
  mocks.requestReminderPermission.mockResolvedValue(true)
})

describe('HabitReminderField', () => {
  it('starts off with no time field', () => {
    render(<Harness />)
    expect(screen.getByRole('switch', { name: 'Remind me' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
    expect(screen.queryByLabelText('Reminder time')).not.toBeInTheDocument()
    expect(screen.getByTestId('value')).toHaveTextContent('none')
  })

  it('turning on sets a default time and shows the field; changing it reports the new time', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('switch', { name: 'Remind me' }))
    const time = await screen.findByLabelText('Reminder time')
    expect(time).toHaveValue('09:00')
    fireEvent.change(time, { target: { value: '07:15' } })
    expect(screen.getByTestId('value')).toHaveTextContent('07:15')
  })

  it('shows an existing time, and turning off clears it', async () => {
    const user = userEvent.setup()
    render(<Harness initial="18:30" />)
    expect(screen.getByLabelText('Reminder time')).toHaveValue('18:30')
    await user.click(screen.getByRole('switch', { name: 'Remind me' }))
    expect(screen.getByTestId('value')).toHaveTextContent('none')
    await waitFor(() => expect(screen.queryByLabelText('Reminder time')).not.toBeInTheDocument())
  })

  it('keeps the old time when the browser reports an empty one', async () => {
    render(<Harness initial="18:30" />)
    fireEvent.change(screen.getByLabelText('Reminder time'), { target: { value: '' } })
    expect(screen.getByTestId('value')).toHaveTextContent('18:30')
  })

  it('in the app, asks for notification permission and explains a refusal', async () => {
    mocks.native = true
    mocks.requestReminderPermission.mockResolvedValue(false)
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('switch', { name: 'Remind me' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/notifications are off/i)
    expect(mocks.requestReminderPermission).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('value')).toHaveTextContent('09:00')
  })

  it('on the web, never asks for permission', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('switch', { name: 'Remind me' }))
    expect(mocks.requestReminderPermission).not.toHaveBeenCalled()
  })
})

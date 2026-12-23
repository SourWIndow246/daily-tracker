import { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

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
})

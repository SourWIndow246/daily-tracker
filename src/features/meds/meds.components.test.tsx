import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { MedCard } from './MedCard'
import { MedForm } from './MedForm'
import { MedsTodayCard } from './MedsTodayCard'
import { adherenceStrip, dosesFor, type MedLike } from './meds.logic'

const TODAY = '2026-03-10'
const vitD: MedLike = {
  id: 'a',
  name: 'Vitamin D',
  dose: '1000 IU',
  times: ['09:00', '21:00'],
  archived: false,
  order: 0,
}
const longName: MedLike = {
  ...vitD,
  id: 'b',
  name: 'A very long supplement name indeed',
  dose: undefined,
}

function card(slots: number[] = [], now = 10 * 60) {
  const onToggle = vi.fn()
  const doses = dosesFor(
    [vitD],
    slots.map((slot) => ({ medicationId: 'a', date: TODAY, slot, taken: true })),
    TODAY,
    TODAY,
    now,
  )
  render(
    <MemoryRouter>
      <MedsTodayCard doses={doses} date={TODAY} today={TODAY} onToggle={onToggle} />
    </MemoryRouter>,
  )
  return onToggle
}

describe('MedsTodayCard', () => {
  it('shows each dose with its time, an overdue marker and progress', () => {
    card()
    expect(
      screen.getByRole('button', { name: 'Taken: Vitamin D · 1000 IU at 9:00' }),
    ).toHaveAttribute('aria-pressed', 'false')
    // 09:00 has passed at 10:00; 21:00 is not due yet.
    expect(screen.getAllByText('Overdue')).toHaveLength(1)
    expect(screen.getByText('0 of 2 taken today')).toBeInTheDocument()
  })

  it('toggles a dose', async () => {
    const onToggle = card()
    await userEvent.click(screen.getByRole('button', { name: /at 21:00/ }))
    expect(onToggle).toHaveBeenCalledWith(expect.objectContaining({ slot: 1 }))
  })

  it('says all taken when every dose is done', () => {
    card([0, 1])
    expect(screen.getByText('All taken today')).toBeInTheDocument()
    expect(screen.queryByText('Overdue')).not.toBeInTheDocument()
  })
})

describe('MedCard', () => {
  it('shows the times, the summary line and a labelled strip', () => {
    const strip = adherenceStrip(
      vitD,
      [{ medicationId: 'a', date: '2026-03-09', slot: 0, taken: true }],
      TODAY,
      0,
      '2026-03-09',
    )
    render(<MedCard med={vitD} strip={strip} onEdit={() => {}} />)
    expect(screen.getByText('9:00')).toBeInTheDocument()
    expect(screen.getByText('Taken 1 of 2 doses in the last 30 days')).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: '1 of 2 doses taken in the last 30 days' }),
    ).toBeInTheDocument()
  })

  it('shows long names in full', () => {
    render(<MedCard med={longName} strip={[]} onEdit={() => {}} />)
    expect(screen.getByRole('heading', { name: longName.name })).toBeInTheDocument()
  })
})

describe('MedForm', () => {
  it('needs a name', async () => {
    const onSubmit = vi.fn()
    render(<MedForm submitLabel="Add" onSubmit={onSubmit} />)
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByText('Give it a name.')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('submits name, dose and sorted times; fills from a suggestion', async () => {
    const onSubmit = vi.fn()
    render(<MedForm submitLabel="Add" suggestions onSubmit={onSubmit} />)
    await userEvent.click(screen.getByRole('button', { name: 'Iron' }))
    await userEvent.type(screen.getByLabelText('Dose (optional)'), '500 mg')
    await userEvent.click(screen.getByRole('button', { name: 'Add a time' }))
    expect(screen.getByLabelText('Dose 2 time')).toHaveValue('13:00')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Iron',
      dose: '500 mg',
      times: ['09:00', '13:00'],
      note: '',
    })
  })

  it('removes a time but keeps at least one', async () => {
    render(
      <MedForm
        submitLabel="Add"
        initial={{ name: 'X', dose: '', note: '', times: ['08:00', '20:00'] }}
        onSubmit={() => {}}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Remove dose 1' }))
    expect(screen.getAllByLabelText(/Dose \d time/)).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /Remove dose/ })).not.toBeInTheDocument()
  })

  it('stops offering new times at six', () => {
    render(
      <MedForm
        submitLabel="Add"
        initial={{
          name: 'X',
          dose: '',
          note: '',
          times: ['01:00', '02:00', '03:00', '04:00', '05:00', '06:00'],
        }}
        onSubmit={() => {}}
      />,
    )
    expect(screen.queryByRole('button', { name: 'Add a time' })).not.toBeInTheDocument()
  })
})

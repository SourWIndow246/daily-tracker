import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { todayKey } from '@/core/dates'
import { db } from '@/core/db'
import { create } from '@/core/repo'
import { ToastProvider } from '@/ui/Toast'
import { MedsPage } from './MedsPage'
import { MedsWidget } from './MedsWidget'

const TODAY = todayKey()

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

const wrap = (ui: React.ReactNode) =>
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/meds']}>
        <Routes>
          <Route path="/meds" element={ui} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  )

const med = (name: string, order = 0, times = ['00:00', '23:59']) =>
  create('medications', { name, times, archived: false, order })
const logs = () => db.medLogs.filter((l) => l.deletedAt === null).toArray()

describe('Medicines page', () => {
  it('invites a first medicine; an idea fills the name; adding shows a card', async () => {
    const user = userEvent.setup()
    wrap(<MedsPage />)
    expect(await screen.findByText('Keep track of your doses')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Omega-3' }))
    expect(screen.getByLabelText('Medicine or supplement')).toHaveValue('Omega-3')
    await user.click(screen.getByRole('button', { name: 'Add medicine' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Omega-3' })).toBeInTheDocument()
    expect(await db.medications.count()).toBe(1)
  })

  it('edits, archives and restores', async () => {
    await med('Iron')
    const user = userEvent.setup()
    wrap(<MedsPage />)
    await user.click(await screen.findByRole('button', { name: 'Edit Iron' }))
    const name = await screen.findByLabelText('Medicine or supplement')
    await user.clear(name)
    await user.type(name, 'Iron plus')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('heading', { name: 'Iron plus' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Edit Iron plus' }))
    await user.click(await screen.findByRole('button', { name: 'Archive' }))
    await waitFor(() => expect(screen.getByText('Archived (1)')).toBeInTheDocument())
    await user.click(screen.getByText('Archived (1)'))
    await user.click(screen.getByRole('button', { name: 'Restore Iron plus' }))
    expect(await screen.findByRole('heading', { name: 'Iron plus' })).toBeInTheDocument()
  })

  it('deletes with an Undo that brings it back', async () => {
    await med('Iron')
    const user = userEvent.setup()
    wrap(<MedsPage />)
    await user.click(await screen.findByRole('button', { name: 'Edit Iron' }))
    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Iron' })).toBeNull())
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(await screen.findByRole('heading', { name: 'Iron' })).toBeInTheDocument()
  })

  it('hides Edit order with a single medicine', async () => {
    await med('Iron', 0)
    wrap(<MedsPage />)
    await screen.findByRole('heading', { name: 'Iron' })
    expect(screen.queryByRole('button', { name: 'Edit order' })).toBeNull()
  })

  it('reorders two medicines', async () => {
    await med('Iron', 0)
    await med('Zinc', 1)
    const user = userEvent.setup()
    wrap(<MedsPage />)
    await user.click(await screen.findByRole('button', { name: 'Edit order' }))
    await user.click(screen.getByRole('button', { name: 'Move Zinc up' }))
    await waitFor(async () => {
      const rows = await db.medications.toArray()
      expect(rows.find((r) => r.name === 'Zinc')?.order).toBe(0)
    })
  })
})

describe('Medicines Today card', () => {
  it('renders nothing without medicines', async () => {
    wrap(<MedsWidget date={TODAY} />)
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByRole('heading', { name: 'Medicines' })).toBeNull()
  })

  it('ticks a dose, keeps one row, and shows All taken today', async () => {
    const m = await med('Vitamin D', 0, ['00:00', '23:59'])
    const user = userEvent.setup()
    wrap(<MedsWidget date={TODAY} />)
    const first = await screen.findByRole('button', { name: 'Taken: Vitamin D at 0:00' })
    await user.click(first)
    await waitFor(() => expect(first).toHaveAttribute('aria-pressed', 'true'))
    await user.click(screen.getByRole('button', { name: 'Taken: Vitamin D at 23:59' }))
    expect(await screen.findByText('All taken today')).toBeInTheDocument()
    expect(await logs()).toHaveLength(2)
    await user.click(first)
    await waitFor(() => expect(first).toHaveAttribute('aria-pressed', 'false'))
    expect(await logs()).toHaveLength(2)
    expect((await logs()).every((l) => l.medicationId === m.id)).toBe(true)
  })

  it('hides archived medicines', async () => {
    await create('medications', { name: 'Old', times: ['09:00'], archived: true, order: 0 })
    wrap(<MedsWidget date={TODAY} />)
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByRole('heading', { name: 'Medicines' })).toBeNull()
  })
})

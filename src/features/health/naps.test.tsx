import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router'
import { addDays, todayKey } from '@/core/dates'
import { db } from '@/core/db'
import { create } from '@/core/repo'
import type { Nap, SleepLog } from '@/core/types'
import { ToastProvider } from '@/ui/Toast'
import { NapQuickAdd } from './NapQuickAdd'
import { fmtMinutes, napMinutesByDate, withNaps } from './naps.logic'
import { dayLabel } from './range'
import { SleepTab } from './SleepTab'
import { SleepWidget } from './SleepWidget'

const DATE = '2026-03-04'
const wrap = (ui: React.ReactNode) => render(<ToastProvider>{ui}</ToastProvider>)
const night = (date: string, hours: number) => ({ date, hours }) as SleepLog
const nap = (date: string, minutes: number) => ({ date, minutes }) as Nap
const logNight = () =>
  create('sleepLogs', {
    date: DATE,
    bedTime: '23:00',
    wakeTime: '06:00',
    hours: 7,
    quality: 4,
  })

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('nap totals', () => {
  it('sums several naps on one day', () => {
    const totals = napMinutesByDate([nap(DATE, 20), nap(DATE, 45), nap('2026-03-05', 30)])
    expect(totals.get(DATE)).toBe(65)
    expect(totals.get('2026-03-05')).toBe(30)
  })

  it('adds naps to the night of the same day and leaves other nights and the input alone', () => {
    const nights = [night(DATE, 7), night('2026-03-05', 8)]
    expect(withNaps(nights, [nap(DATE, 30)]).map((r) => r.hours)).toEqual([7.5, 8])
    expect(nights[0]?.hours).toBe(7)
  })

  it('does not turn a nap-only day into a very short night', () => {
    expect(withNaps([], [nap(DATE, 30)])).toEqual([])
  })

  it('never goes past 24 hours', () => {
    expect(withNaps([night(DATE, 20)], [nap(DATE, 360)])[0]?.hours).toBe(24)
  })

  it('writes durations in hours and minutes', () => {
    expect([20, 60, 95].map(fmtMinutes)).toEqual(['20 m', '1 h', '1 h 35 m'])
  })
})

describe('naps on the Sleep card', () => {
  it('adds a nap from the sheet and counts it in the total', async () => {
    const user = userEvent.setup()
    await logNight()
    wrap(<SleepWidget date={DATE} />)
    expect(await screen.findByText('7 h · Good')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Edit sleep' }))
    await user.click(await screen.findByRole('button', { name: '45 m' }))
    await user.click(screen.getByRole('button', { name: 'Add nap' }))
    await waitFor(async () =>
      expect(await db.naps.toArray()).toMatchObject([{ date: DATE, minutes: 45 }]),
    )
    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(await screen.findByText('7 h 45 m · Good')).toBeInTheDocument()
    expect(screen.getByText('7 h at night + 45 m nap')).toBeInTheDocument()
    // The night itself is untouched.
    expect((await db.sleepLogs.toArray())[0]?.hours).toBe(7)
  })

  it('removes a nap', async () => {
    const user = userEvent.setup()
    await logNight()
    await create('naps', { date: DATE, minutes: 30 })
    wrap(<SleepWidget date={DATE} />)
    expect(await screen.findByText('7 h 30 m · Good')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Edit sleep' }))
    await user.click(await screen.findByRole('button', { name: 'Delete 30 m nap' }))
    await waitFor(async () => expect((await db.naps.toArray())[0]?.deletedAt).not.toBeNull())
    expect(await screen.findByText('7 h · Good')).toBeInTheDocument()
  })

  it('shows a nap even when the night is not logged', async () => {
    await create('naps', { date: DATE, minutes: 20 })
    wrap(<SleepWidget date={DATE} />)
    expect(await screen.findByText('Night not logged yet')).toBeInTheDocument()
    expect(screen.getByText('20 m nap')).toBeInTheDocument()
  })
})

describe('naps in the sleep history', () => {
  const tab = () =>
    wrap(
      <MemoryRouter>
        <SleepTab days={7} />
      </MemoryRouter>,
    )

  it('lists a day with only a nap, and lets it be deleted there', async () => {
    const user = userEvent.setup()
    const date = todayKey()
    await create('naps', { date, minutes: 20 })
    tab()
    await user.click(await screen.findByRole('button', { name: `Edit ${dayLabel(date)}` }))
    expect(screen.queryByText('No sleep logged yet')).toBeNull()
    expect(screen.queryByText('Average')).toBeNull()
    await user.click(await screen.findByRole('button', { name: 'Delete 20 m nap' }))
    await waitFor(async () => expect((await db.naps.toArray())[0]?.deletedAt).not.toBeNull())
  })

  it('keeps that day out of the average', async () => {
    const date = todayKey()
    await create('sleepLogs', {
      ...{ date: addDays(date, -1), bedTime: '23:00', wakeTime: '06:00' },
      ...{ hours: 7, quality: 4 },
    })
    await create('naps', { date, minutes: 20 })
    tab()
    expect(await screen.findByText('Night not logged, 20 m napping')).toBeInTheDocument()
    expect(screen.getByText(/averaged 7 h/)).toBeInTheDocument()
  })
})

describe('NapQuickAdd', () => {
  it('saves the nap on the viewed day and closes', async () => {
    const user = userEvent.setup()
    const onDone = vi.fn()
    wrap(<NapQuickAdd date={DATE} onDone={onDone} />)
    await user.click(screen.getByRole('button', { name: 'Increase nap length' }))
    await user.click(screen.getByRole('button', { name: 'Add nap' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(await db.naps.toArray()).toMatchObject([{ date: DATE, minutes: 35 }])
  })
})

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addDays, todayKey } from '@/core/dates'
import { db } from '@/core/db'
import { buildRow } from '@/core/repo'
import { ToastProvider } from '@/ui/Toast'
import { MoodWidget } from './MoodWidget'
import { SleepWidget } from './SleepWidget'
import { quickAddWater } from './water.actions'
import { WaterWidget } from './WaterWidget'
import { WorkoutQuickAdd } from './WorkoutQuickAdd'
import { validateWorkout } from './workoutForm'

const DATE = '2026-03-04'
const wrap = (ui: React.ReactNode) => render(<ToastProvider>{ui}</ToastProvider>)

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('MoodWidget', () => {
  it('shows nothing selected and writes nothing until the user picks', async () => {
    wrap(<MoodWidget date={DATE} />)
    const moodGroup = await screen.findByRole('radiogroup', { name: 'Mood' })
    for (const r of within(moodGroup).getAllByRole('radio')) expect(r).not.toBeChecked()
    // Energy and tags only appear once a mood is picked.
    expect(screen.queryByRole('radiogroup', { name: 'Energy' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add tags or a note' })).toBeNull()
    await new Promise((r) => setTimeout(r, 500))
    expect(await db.moodLogs.count()).toBe(0)
  })

  it('asks about the day it is for', async () => {
    const { unmount } = wrap(<MoodWidget date={todayKey()} />)
    expect(await screen.findByText('How are you today?')).toBeInTheDocument()
    unmount()
    wrap(<MoodWidget date={addDays(todayKey(), -2)} />)
    expect(await screen.findByText('How were you?')).toBeInTheDocument()
  })

  it('saves one row per day however often it changes, then collapses to a summary', async () => {
    const user = userEvent.setup()
    wrap(<MoodWidget date={DATE} />)
    const moodGroup = await screen.findByRole('radiogroup', { name: 'Mood' })
    await user.click(within(moodGroup).getByRole('radio', { name: /^4, Good/ }))
    expect(await screen.findByText('Pick your energy to save.')).toBeInTheDocument()
    expect(screen.getByRole('radiogroup', { name: 'Energy' })).toBeInTheDocument()
    const energy = screen.getByRole('radiogroup', { name: 'Energy' })
    await user.click(within(energy).getByRole('radio', { name: /^4, Good/ }))
    await user.click(within(moodGroup).getByRole('radio', { name: /^2, Low/ }))
    await user.click(screen.getByRole('button', { name: 'Add tags or a note' }))
    await user.click(screen.getByRole('button', { name: 'outdoors' }))
    await waitFor(async () => {
      const [row] = await db.moodLogs.toArray()
      expect(row?.mood).toBe(2)
      expect(row?.energy).toBe(4)
      expect(row?.tags).toEqual(['outdoors'])
    })
    expect(await screen.findByText('Saved')).toBeInTheDocument()
    expect(await db.moodLogs.count()).toBe(1)
    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(await screen.findByText('Low · Energy 4')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit mood' })).toBeInTheDocument()
  })
})

describe('SleepWidget', () => {
  it('says "Not logged yet" with no saved-looking value and writes nothing', async () => {
    wrap(<SleepWidget date={DATE} />)
    expect(await screen.findByText('Not logged yet')).toBeInTheDocument()
    expect(screen.queryByText('8 h')).not.toBeInTheDocument()
    expect(screen.queryByText(/right on your/i)).not.toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 500))
    expect(await db.sleepLogs.count()).toBe(0)
  })

  it('opens with suggested times, no goal verdict and no quality selected', async () => {
    const user = userEvent.setup()
    wrap(<SleepWidget date={DATE} />)
    await user.click(await screen.findByRole('button', { name: 'Log sleep' }))
    expect(await screen.findByText('8 h')).toBeInTheDocument()
    expect(screen.queryByText(/right on your/i)).not.toBeInTheDocument()
    const quality = screen.getByRole('radiogroup', { name: 'Sleep quality' })
    for (const r of within(quality).getAllByRole('radio')) expect(r).not.toBeChecked()
    expect(await db.sleepLogs.count()).toBe(0)
  })

  it('saves hours for an overnight sleep once quality is picked', async () => {
    const user = userEvent.setup()
    wrap(<SleepWidget date={DATE} />)
    await user.click(await screen.findByRole('button', { name: 'Log sleep' }))
    await user.click(await screen.findByRole('radio', { name: /^4, Good/ }))
    await waitFor(async () => {
      const [row] = await db.sleepLogs.toArray()
      expect(row?.hours).toBe(8)
      expect(row?.bedTime).toBe('23:00')
      expect(row?.quality).toBe(4)
    })
  })
})

describe('late-arriving rows', () => {
  it('sleep: a night that arrives after mount seeds the edit sheet and is not overwritten', async () => {
    const user = userEvent.setup()
    wrap(<SleepWidget date={DATE} />)
    expect(await screen.findByText('Not logged yet')).toBeInTheDocument()
    await db.sleepLogs.add(
      buildRow('sleepLogs', {
        date: DATE,
        bedTime: '22:00',
        wakeTime: '05:30',
        hours: 7.5,
        quality: 3,
        source: 'health-connect',
      }),
    )
    await user.click(await screen.findByRole('button', { name: 'Edit sleep' }))
    expect(await screen.findByText('7.5 h')).toBeInTheDocument()
    await user.click(await screen.findByRole('radio', { name: /^4, Good/ }))
    await waitFor(async () => expect((await db.sleepLogs.toArray())[0]?.quality).toBe(4))
    const [row] = await db.sleepLogs.toArray()
    expect(row?.bedTime).toBe('22:00')
    expect(row?.wakeTime).toBe('05:30')
  })

  it('mood: tags and note from a late row are not replaced by empty ones', async () => {
    const user = userEvent.setup()
    wrap(<MoodWidget date={DATE} />)
    await screen.findByRole('radiogroup', { name: 'Mood' })
    await db.moodLogs.add(
      buildRow('moodLogs', { date: DATE, mood: 4, energy: 3, tags: ['outdoors'], note: 'hike' }),
    )
    const energy = await screen.findByRole('radiogroup', { name: 'Energy' })
    await user.click(within(energy).getByRole('radio', { name: /^5, / }))
    await waitFor(async () => expect((await db.moodLogs.toArray())[0]?.energy).toBe(5))
    const [row] = await db.moodLogs.toArray()
    expect(row?.tags).toEqual(['outdoors'])
    expect(row?.note).toBe('hike')
  })
})

describe('WaterWidget', () => {
  it('shows 0 clearly, adds glasses and never goes below zero', async () => {
    const user = userEvent.setup()
    wrap(<WaterWidget date={DATE} />)
    const minus = await screen.findByRole('button', { name: 'Remove a glass' })
    expect(screen.getByText(/of\s*8 glasses/)).toHaveTextContent(/0\s*of\s*8 glasses/)
    expect(await db.waterLogs.count()).toBe(0)
    expect(minus).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Add a glass' }))
    await user.click(screen.getByRole('button', { name: 'Add a glass' }))
    await waitFor(async () => expect((await db.waterLogs.toArray())[0]?.glasses).toBe(2))
    await user.click(screen.getByRole('button', { name: 'Remove a glass' }))
    await user.click(screen.getByRole('button', { name: 'Remove a glass' }))
    await waitFor(async () => expect((await db.waterLogs.toArray())[0]?.glasses).toBe(0))
    expect(screen.getByRole('button', { name: 'Remove a glass' })).toBeDisabled()
    expect(await db.waterLogs.count()).toBe(1)
  })
})

describe('WaterWidget multi-add', () => {
  afterEach(() => vi.useRealTimers())
  const glasses = async () => (await db.waterLogs.toArray())[0]?.glasses

  it('long-press on + offers 2 or 3 glasses; a tap still adds exactly one', async () => {
    const user = userEvent.setup()
    wrap(<WaterWidget date={DATE} />)
    const plus = await screen.findByRole('button', { name: 'Add a glass' })
    await user.click(plus)
    await waitFor(async () => expect(await glasses()).toBe(1))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    vi.useFakeTimers({ shouldAdvanceTime: true })
    fireEvent.pointerDown(plus, { pointerType: 'touch', clientX: 5, clientY: 5, button: 0 })
    act(() => void vi.advanceTimersByTime(450))
    fireEvent.pointerUp(plus)
    fireEvent.click(plus)
    vi.useRealTimers()
    const dialog = await screen.findByRole('dialog', { name: 'Add water' })
    expect(await glasses()).toBe(1) // the hold itself added nothing
    await user.click(within(dialog).getByRole('button', { name: 'Add 3 glasses' }))
    await waitFor(async () => expect(await glasses()).toBe(4))
  })

  it('shows an Undo toast that restores the previous count', async () => {
    const user = userEvent.setup()
    wrap(<WaterWidget date={DATE} />)
    await screen.findByRole('button', { name: 'Add a glass' })
    await user.click(screen.getByRole('button', { name: 'Add several glasses' }))
    await user.click(await screen.findByRole('button', { name: 'Add 2 glasses' }))
    await waitFor(async () => expect(await glasses()).toBe(2))
    expect(await screen.findByText('Added 2 glasses')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(async () => expect(await glasses()).toBe(0))
    await waitFor(() => expect(screen.queryByText('Added 2 glasses')).not.toBeInTheDocument())
  })
})

describe('quickAddWater', () => {
  it('adds one glass per call and returns a toast message', async () => {
    expect(await quickAddWater(DATE)).toBe('Water: 1 glass today')
    expect(await quickAddWater(DATE)).toBe('Water: 2 glasses today')
    expect(await db.waterLogs.count()).toBe(1)
  })
})

describe('validateWorkout', () => {
  it('accepts a valid workout', () => {
    expect(validateWorkout({ type: 'Run', minutes: 30, intensity: 2 })).toEqual({})
  })
  it('requires a type', () => {
    expect(validateWorkout({ type: ' ', minutes: 30, intensity: 2 }).type).toBeDefined()
  })
  it('requires whole minutes of at least 1', () => {
    expect(validateWorkout({ type: 'Run', minutes: 0, intensity: 2 }).minutes).toBeDefined()
    expect(validateWorkout({ type: 'Run', minutes: 1.5, intensity: 2 }).minutes).toBeDefined()
  })
})

describe('WorkoutQuickAdd', () => {
  it('blocks zero minutes, then saves a valid workout and finishes', async () => {
    const user = userEvent.setup()
    let done = 0
    wrap(<WorkoutQuickAdd date={DATE} onDone={() => done++} />)
    await user.click(await screen.findByRole('button', { name: 'Save workout' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/minute/i)
    expect(await db.workouts.count()).toBe(0)

    await user.click(screen.getByRole('button', { name: 'Yoga' }))
    await user.click(screen.getByRole('button', { name: 'Increase Minutes' }))
    await user.click(screen.getByRole('button', { name: 'Save workout' }))
    await waitFor(() => expect(done).toBe(1))
    const [row] = await db.workouts.toArray()
    expect(row?.type).toBe('Yoga')
    expect(row?.minutes).toBeGreaterThanOrEqual(1)
    expect(row?.date).toBe(DATE)
  })
})

describe('WaterWidget follows the stored value', () => {
  it('shows glasses added elsewhere (quick-add, another device) without remounting', async () => {
    wrap(<WaterWidget date="2026-03-02" />)
    const bar = await screen.findByRole('progressbar', { name: 'Water today' })
    expect(bar).toHaveAttribute('aria-valuenow', '0')
    await quickAddWater('2026-03-02')
    await quickAddWater('2026-03-02')
    await waitFor(() =>
      expect(screen.getByRole('progressbar', { name: 'Water today' })).toHaveAttribute(
        'aria-valuenow',
        '2',
      ),
    )
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Add a glass' }))
    await waitFor(() =>
      expect(screen.getByRole('progressbar', { name: 'Water today' })).toHaveAttribute(
        'aria-valuenow',
        '3',
      ),
    )
  })
})

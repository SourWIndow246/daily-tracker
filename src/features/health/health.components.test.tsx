import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/core/db'
import { ToastProvider } from '@/ui/Toast'
import { MoodWidget } from './MoodWidget'
import { SleepWidget } from './SleepWidget'
import { WaterWidget } from './WaterWidget'
import { WorkoutQuickAdd } from './WorkoutQuickAdd'
import { validateWorkout } from './workoutForm'

const DATE = '2026-03-04'
const wrap = (ui: React.ReactNode) => render(<ToastProvider>{ui}</ToastProvider>)

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('MoodWidget', () => {
  it('saves one row per day however often it is changed', async () => {
    const user = userEvent.setup()
    wrap(<MoodWidget date={DATE} />)
    const moodGroup = await screen.findByRole('radiogroup', { name: 'Mood' })
    await user.click(within(moodGroup).getByRole('radio', { name: /^4, Good/ }))
    await user.click(within(moodGroup).getByRole('radio', { name: /^2, Low/ }))
    await user.click(screen.getByRole('button', { name: 'outdoors' }))
    await waitFor(async () => expect((await db.moodLogs.toArray()).length).toBe(1))
    await waitFor(async () => {
      const [row] = await db.moodLogs.toArray()
      expect(row?.mood).toBe(2)
      expect(row?.tags).toEqual(['outdoors'])
    })
    expect(await screen.findByText('Saved')).toBeInTheDocument()
    expect(await db.moodLogs.count()).toBe(1)
  })

  it('does not write anything until a mood is chosen', async () => {
    wrap(<MoodWidget date={DATE} />)
    await screen.findByRole('radiogroup', { name: 'Mood' })
    await new Promise((r) => setTimeout(r, 500))
    expect(await db.moodLogs.count()).toBe(0)
  })
})

describe('SleepWidget', () => {
  it('computes overnight hours from the default 23:00-07:00', async () => {
    wrap(<SleepWidget date={DATE} />)
    expect(await screen.findByText('8 h')).toBeInTheDocument()
  })

  it('saves hours for an overnight sleep', async () => {
    const user = userEvent.setup()
    wrap(<SleepWidget date={DATE} />)
    await user.click(await screen.findByRole('radio', { name: /^4, Good/ }))
    await waitFor(async () => {
      const [row] = await db.sleepLogs.toArray()
      expect(row?.hours).toBe(8)
      expect(row?.bedTime).toBe('23:00')
      expect(row?.quality).toBe(4)
    })
  })
})

describe('WaterWidget', () => {
  it('adds glasses and never goes below zero', async () => {
    const user = userEvent.setup()
    wrap(<WaterWidget date={DATE} />)
    const minus = await screen.findByRole('button', { name: 'Remove a glass' })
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

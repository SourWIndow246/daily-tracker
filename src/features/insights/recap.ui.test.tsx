import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { addDays, todayKey } from '@/core/dates'
import { db } from '@/core/db'
import { create } from '@/core/repo'
import { ToastProvider } from '@/ui/Toast'
import MonthRecap from './MonthRecap'
import { WhatAffectsWhatCard } from './WhatAffectsWhatCard'
import { recapTiles } from './recapImage'
import { recapSlides } from './recap.slides'
import { buildRecap } from './recap.logic'
import type { AffectsData } from './affects.logic'

beforeEach(async () => {
  for (const t of db.tables) await t.clear()
})

const today = todayKey()
const month = today.slice(0, 7)

async function seed(days: number, step = 1) {
  for (let i = 0; i < days; i += step) {
    const date = addDays(today, -i)
    const good = i % 2 === 0
    await create('sleepLogs', {
      date,
      bedTime: '23:00',
      wakeTime: '07:00',
      hours: good ? 8 : 6,
      quality: 3,
    })
    await create('moodLogs', { date, mood: good ? 5 : 2, energy: 3, tags: [] })
  }
}

describe('WhatAffectsWhatCard', () => {
  it('shows progress until there are 14 days', async () => {
    await seed(5)
    render(<WhatAffectsWhatCard />)
    expect(await screen.findByText('Not enough data yet')).toBeInTheDocument()
    expect(screen.getByText('Log 14 days to unlock what affects what.')).toBeInTheDocument()
  })

  it('shows a plain sentence, and tapping it reveals both groups', async () => {
    await seed(40)
    render(<WhatAffectsWhatCard />)
    const finding = await screen.findByRole(
      'button',
      { name: /On days you slept 7 hours or more, your mood was/ },
      { timeout: 5000 },
    )
    expect(finding).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(finding)
    expect(finding).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Slept 7 hours or more')).toBeInTheDocument()
    expect(screen.getByText('Slept less than 7 hours')).toBeInTheDocument()
    expect(screen.getByText(/How this is worked out/)).toBeInTheDocument()
  })
})

describe('recap pieces', () => {
  const empty: AffectsData = {
    habits: [],
    habitLogs: [],
    moodLogs: [],
    sleepLogs: [],
    waterLogs: [],
    workouts: [],
    expenses: [],
    badHabits: [],
    badHabitLogs: [],
    tasks: [],
  }
  it('only makes slides for what was logged', () => {
    const r = buildRecap('2026-10', empty, [], { waterGoal: 8 })
    expect(recapSlides(r).map((s) => s.id)).toEqual(['days'])
    expect(recapTiles(r)).toEqual([])
  })
  it('formats money without paise on whole amounts', () => {
    const data = {
      ...empty,
      expenses: [
        {
          id: 'e',
          userId: null,
          createdAt: 0,
          updatedAt: 0,
          deletedAt: null,
          dirty: 0 as const,
          date: '2026-10-02',
          amount: 385900,
          category: 'Food',
        },
      ],
    }
    const r = buildRecap('2026-10', data, [], { waterGoal: 8 })
    const money = recapSlides(r).find((s) => s.id === 'money')
    expect(money?.format(r.money?.total ?? 0)).toBe('₹3,859')
    expect(recapTiles(r)[0]).toEqual({ label: 'Spent', value: '₹3,859' })
  })
})

describe('MonthRecap', () => {
  function renderRecap() {
    return render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/', `/recap?m=${month}`]} initialIndex={1}>
          <Routes>
            <Route path="/" element={<p>Home page</p>} />
            <Route path="/recap" element={<MonthRecap />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    )
  }

  it('steps through slides with the buttons and arrow keys, then closes', async () => {
    await seed(6)
    const user = userEvent.setup()
    renderRecap()
    const dialog = await screen.findByRole('dialog', { name: /^Your / })
    await waitFor(() => expect(screen.getByText(/days logged/)).toBeInTheDocument())
    expect(screen.getByText('1 of 4')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Next/ }))
    expect(screen.getByText('2 of 4')).toBeInTheDocument()
    expect(screen.getByText('average mood, out of 5')).toBeInTheDocument()
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(screen.getByText('4 of 4')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Share image' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByText('3 of 4')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Go to slide 1 of 4' }))
    expect(screen.getByText('1 of 4')).toBeInTheDocument()
    expect(dialog).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close recap' }))
    expect(await screen.findByText('Home page')).toBeInTheDocument()
  })

  it('closes on Escape', async () => {
    await seed(3)
    renderRecap()
    await screen.findByRole('dialog')
    await userEvent.keyboard('{Escape}')
    expect(await screen.findByText('Home page')).toBeInTheDocument()
  })
})

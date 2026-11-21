import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/core/db'
import { DEFAULT_SETTINGS, getSettings, setSettings, useSettingsStatus } from '@/core/settings'

vi.mock('@/app/registry', () => {
  const mk = (
    id: string,
    order: number,
    when?: (s: { cycleTracking: boolean | null }) => boolean,
  ) => ({
    id,
    order,
    size: 'md',
    when,
    Component: () => <p>{`${id} card`}</p>,
  })
  return {
    registry: {
      todayWidgets: [
        mk('habits', 10),
        mk('health-mood', 20),
        mk('cycle-today', 46, (s) => s.cycleTracking === true),
        mk('money-spend-today', 50),
        mk('brand-new-today', 70),
      ],
    },
  }
})

import { ToastProvider } from '@/ui/Toast'
import { TodayPage } from './TodayPage'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await setSettings({ name: 'Sam', onboarded: true })
})

const renderToday = () =>
  render(
    <MemoryRouter>
      <ToastProvider>
        <TodayPage />
      </ToastProvider>
    </MemoryRouter>,
  )

const shownCards = () =>
  screen
    .queryAllByRole('listitem')
    .flatMap((li) => (li.id.startsWith('card-') ? [li.id.slice(5)] : []))

async function openEdit(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Edit Today' }))
  return screen.findByRole('dialog', { name: 'Edit Today' })
}

describe('Edit Today', () => {
  it('starts with everything visible except spending', async () => {
    renderToday()
    await waitFor(() => expect(shownCards()).toEqual(['habits', 'health-mood', 'brand-new-today']))
    expect(DEFAULT_SETTINGS.todayCards.hidden).toEqual(['money-spend-today'])
  })

  it('lists every eligible card, respecting when() gates, with spending switched off', async () => {
    const user = userEvent.setup()
    renderToday()
    const dialog = await openEdit(user)
    const names = within(dialog)
      .getAllByRole('switch')
      .map((s) => s.textContent?.replace(/(On|Off)$/, ''))
    expect(names).toEqual(['Habits', 'Mood and energy', 'Spending', 'Brand new'])
    expect(within(dialog).getByRole('switch', { name: /Spending/ })).toHaveAttribute(
      'aria-checked',
      'false',
    )
    expect(within(dialog).queryByText('Cycle')).not.toBeInTheDocument()
  })

  it('shows a gated card once its rule passes', async () => {
    await setSettings({ cycleTracking: true })
    const user = userEvent.setup()
    renderToday()
    const dialog = await openEdit(user)
    expect(within(dialog).getByRole('switch', { name: /Cycle/ })).toBeInTheDocument()
  })

  it('hides a card, persists it, and the card leaves Today', async () => {
    const user = userEvent.setup()
    renderToday()
    const dialog = await openEdit(user)
    await user.click(within(dialog).getByRole('switch', { name: /Mood and energy/ }))
    await waitFor(async () =>
      expect((await getSettings()).todayCards.hidden).toEqual(['money-spend-today', 'health-mood']),
    )
    await user.click(within(dialog).getByRole('switch', { name: /Spending/ }))
    await waitFor(async () =>
      expect((await getSettings()).todayCards.hidden).toEqual(['health-mood']),
    )
    await user.keyboard('{Escape}')
    await waitFor(() =>
      expect(shownCards()).toEqual(['habits', 'money-spend-today', 'brand-new-today']),
    )
  })

  it('moves cards up and down, saves the order and returns focus to the button', async () => {
    const user = userEvent.setup()
    renderToday()
    const dialog = await openEdit(user)
    expect(within(dialog).getByRole('button', { name: 'Move Habits up' })).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: 'Move Brand new down' })).toBeDisabled()
    await user.click(within(dialog).getByRole('button', { name: 'Move Mood and energy up' }))
    await waitFor(async () =>
      expect((await getSettings()).todayCards.order).toEqual([
        'health-mood',
        'habits',
        'money-spend-today',
        'brand-new-today',
      ]),
    )
    await user.keyboard('{Escape}')
    await waitFor(() => expect(shownCards()).toEqual(['health-mood', 'habits', 'brand-new-today']))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit Today' })).toHaveFocus())
  })

  it('puts a card the saved order has never seen at its registry position', async () => {
    await setSettings({ todayCards: { order: ['health-mood', 'habits'], hidden: [] } })
    renderToday()
    await waitFor(() =>
      expect(shownCards()).toEqual([
        'health-mood',
        'habits',
        'money-spend-today',
        'brand-new-today',
      ]),
    )
  })

  it('Reset to default restores order and visibility', async () => {
    await setSettings({ todayCards: { order: ['health-mood', 'habits'], hidden: ['habits'] } })
    const user = userEvent.setup()
    renderToday()
    const dialog = await openEdit(user)
    await user.click(within(dialog).getByRole('button', { name: 'Reset to default' }))
    await waitFor(async () =>
      expect((await getSettings()).todayCards).toEqual({
        order: [],
        hidden: ['money-spend-today'],
      }),
    )
  })

  it('parses settings saved before this feature existed', async () => {
    await db.meta.put({ key: 'settings', value: { name: 'Sam', onboarded: true } })
    function Probe() {
      const { settings } = useSettingsStatus()
      return <p>{settings.todayCards.hidden.join(',')}</p>
    }
    render(<Probe />)
    expect(await screen.findByText('money-spend-today')).toBeInTheDocument()
  })

  it('hides a card from the day ring when its card is hidden', async () => {
    const user = userEvent.setup()
    renderToday()
    const dialog = await openEdit(user)
    await user.click(within(dialog).getByRole('switch', { name: /Mood and energy/ }))
    await user.keyboard('{Escape}')
    await user.click(await screen.findByRole('button', { name: /show checklist/i }))
    const checklist = await screen.findByRole('dialog', { name: /checklist/i })
    expect(checklist).not.toHaveTextContent('Mood')
  })
})

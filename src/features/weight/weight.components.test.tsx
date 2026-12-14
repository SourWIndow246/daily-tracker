import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { addDays, todayKey } from '@/core/dates'
import { db } from '@/core/db'
import { setSettings } from '@/core/settings'
import { WeightPreferences } from '@/features/settings/WeightPreferences'
import { ToastProvider } from '@/ui/Toast'
import { WeightQuickAdd } from './WeightQuickAdd'
import WeightPage from './WeightPage'
import { WeightWidget } from './WeightWidget'
import { addWeight } from './weight.data'

const TODAY = todayKey()
const wrap = (ui: React.ReactNode) =>
  render(
    <MemoryRouter>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  )

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

const openSheet = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: 'Log weight' }))
  return within(await screen.findByRole('dialog'))
}

describe('WeightWidget (Today card)', () => {
  it('invites the first weigh-in and writes nothing until asked', async () => {
    wrap(<WeightWidget date={TODAY} />)
    expect(await screen.findByText('Not logged yet')).toBeInTheDocument()
    expect(await db.weightLogs.count()).toBe(0)
  })

  it('keeps the form in a sheet: decimal keypad, unit label, nothing inline', async () => {
    const user = userEvent.setup()
    wrap(<WeightWidget date={TODAY} />)
    expect(await screen.findByRole('button', { name: 'Log weight' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Weight (kg)')).toBeNull()
    const sheet = await openSheet(user)
    const input = await sheet.findByLabelText('Weight (kg)')
    expect(input).toHaveAttribute('inputmode', 'decimal')
    expect(input).toHaveAttribute('autocomplete', 'off')
  })

  it('logs a weight (comma decimals work), closes the sheet and shows it', async () => {
    const user = userEvent.setup()
    wrap(<WeightWidget date={TODAY} />)
    const sheet = await openSheet(user)
    await user.type(await sheet.findByLabelText('Weight (kg)'), '72,4')
    await user.click(sheet.getByRole('button', { name: 'Log weight' }))
    await waitFor(async () => expect(await db.weightLogs.count()).toBe(1))
    const [row] = await db.weightLogs.toArray()
    expect(row).toMatchObject({ date: TODAY, weightKg: 72.4, source: 'manual' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(await screen.findByText('72.4 kg')).toBeInTheDocument()
  })

  it('rejects a typo with a readable message and saves nothing', async () => {
    const user = userEvent.setup()
    wrap(<WeightWidget date={TODAY} />)
    const sheet = await openSheet(user)
    await user.type(await sheet.findByLabelText('Weight (kg)'), '7')
    await user.click(sheet.getByRole('button', { name: 'Log weight' }))
    expect(await sheet.findByRole('alert')).toHaveTextContent(
      'Enter a weight between 20 and 500 kg.',
    )
    expect(await db.weightLogs.count()).toBe(0)
  })

  it('shows the change against a week ago', async () => {
    await addWeight({ date: addDays(TODAY, -7), weightKg: 73.0 })
    await addWeight({ date: TODAY, weightKg: 72.4 })
    wrap(<WeightWidget date={TODAY} />)
    expect(await screen.findByText('72.4 kg')).toBeInTheDocument()
    expect(screen.getByText(/-0\.6 kg vs 7 days ago/)).toBeInTheDocument()
  })

  it('reads and writes in pounds when that is the chosen unit, storing kg', async () => {
    await setSettings({ weightUnit: 'lb' })
    const user = userEvent.setup()
    wrap(<WeightWidget date={TODAY} />)
    const sheet = await openSheet(user)
    await user.type(await sheet.findByLabelText('Weight (lb)'), '160')
    await user.click(sheet.getByRole('button', { name: 'Log weight' }))
    await waitFor(async () => expect(await db.weightLogs.count()).toBe(1))
    expect((await db.weightLogs.toArray())[0]?.weightKg).toBe(72.575)
    expect(await screen.findByText('160.0 lb')).toBeInTheDocument()
  })

  it('says how long ago the latest weigh-in was', async () => {
    await addWeight({ date: addDays(TODAY, -3), weightKg: 72.0 })
    wrap(<WeightWidget date={TODAY} />)
    expect(await screen.findByText('72.0 kg')).toBeInTheDocument()
    expect(screen.getByText(/3 days ago/)).toBeInTheDocument()
  })
})

describe('WeightQuickAdd', () => {
  it('saves for the given day and closes', async () => {
    const user = userEvent.setup()
    let done = 0
    wrap(<WeightQuickAdd date="2026-03-04" onDone={() => done++} />)
    await user.type(await screen.findByLabelText('Weight (kg)'), '71.8')
    await user.click(screen.getByRole('button', { name: 'Log weight' }))
    await waitFor(() => expect(done).toBe(1))
    expect((await db.weightLogs.toArray())[0]).toMatchObject({ date: '2026-03-04', weightKg: 71.8 })
  })
})

describe('weight entry prefill and steppers', () => {
  it('prefills the latest weight, selected so typing replaces it', async () => {
    await addWeight({ date: addDays(TODAY, -3), weightKg: 72.0 })
    await addWeight({ date: addDays(TODAY, -1), weightKg: 71.5 })
    const user = userEvent.setup()
    wrap(<WeightWidget date={TODAY} />)
    const input = await (await openSheet(user)).findByLabelText('Weight (kg)')
    expect(input).toHaveValue('71.5')
    // The sheet focuses the field with its text selected.
    await waitFor(() => expect(input).toHaveFocus())
    expect((input as HTMLInputElement).selectionStart).toBe(0)
    expect((input as HTMLInputElement).selectionEnd).toBe(4)
    await user.keyboard('70.2')
    expect(input).toHaveValue('70.2')
  })

  it('has no prefill when nothing is logged yet, and the steppers do nothing', async () => {
    const user = userEvent.setup()
    wrap(<WeightWidget date={TODAY} />)
    const sheet = await openSheet(user)
    const input = await sheet.findByLabelText('Weight (kg)')
    expect(input).toHaveValue('')
    await user.click(sheet.getByRole('button', { name: 'Increase weight by 0.1 kg' }))
    expect(input).toHaveValue('')
  })

  it('steps by 0.1 without floating-point drift and saves the nudged value', async () => {
    await addWeight({ date: addDays(TODAY, -1), weightKg: 72.3 })
    const user = userEvent.setup()
    wrap(<WeightWidget date={TODAY} />)
    const sheet = await openSheet(user)
    const input = await sheet.findByLabelText('Weight (kg)')
    const plus = sheet.getByRole('button', { name: 'Increase weight by 0.1 kg' })
    await user.click(plus)
    await user.click(plus)
    await user.click(plus)
    expect(input).toHaveValue('72.6')
    await user.click(sheet.getByRole('button', { name: 'Decrease weight by 0.1 kg' }))
    expect(input).toHaveValue('72.5')
    await user.click(sheet.getByRole('button', { name: 'Log weight' }))
    await waitFor(async () => expect(await db.weightLogs.count()).toBe(2))
    const rows = await db.weightLogs.toArray()
    expect(rows.find((r) => r.date === TODAY)?.weightKg).toBe(72.5)
  })

  it('respects pounds: prefill and steps are in lb', async () => {
    await setSettings({ weightUnit: 'lb' })
    await addWeight({ date: addDays(TODAY, -1), weightKg: 72.575 })
    const user = userEvent.setup()
    wrap(<WeightWidget date={TODAY} />)
    const sheet = await openSheet(user)
    const input = await sheet.findByLabelText('Weight (lb)')
    expect(input).toHaveValue('160.0')
    await user.click(sheet.getByRole('button', { name: 'Decrease weight by 0.1 lb' }))
    expect(input).toHaveValue('159.9')
  })

  it('the quick-add sheet form is prefilled and focused with its text selected', async () => {
    await addWeight({ date: addDays(TODAY, -1), weightKg: 80.0 })
    wrap(<WeightQuickAdd date={TODAY} onDone={() => {}} />)
    const input = (await screen.findByLabelText('Weight (kg)')) as HTMLInputElement
    expect(input).toHaveValue('80.0')
    await waitFor(() => expect(input).toHaveFocus())
    expect(input.selectionEnd).toBe(4)
  })
})

describe('WeightPage', () => {
  it('empty state invites logging or importing', async () => {
    wrap(<WeightPage />)
    expect(await screen.findByText('No weight logged yet')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Log weight$/ }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: /import/i }).length).toBeGreaterThan(0)
  })

  it('lists only the last 3 days to edit, with delete and Undo bringing the same row back', async () => {
    const user = userEvent.setup()
    await addWeight({ date: addDays(TODAY, -3), weightKg: 74.0 })
    const a = await addWeight({ date: addDays(TODAY, -2), weightKg: 73.0 })
    await addWeight({ date: addDays(TODAY, -1), weightKg: 72.0 })
    wrap(<WeightPage />)
    const list = await screen.findByRole('list', { name: 'Recent weight entries' })
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(2))
    const items = within(list).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('72.0 kg')
    expect(items[1]).toHaveTextContent('73.0 kg')
    // The 3-day-old entry has no edit or delete.
    expect(screen.queryByRole('button', { name: /74\.0 kg/ })).toBeNull()

    await user.click(within(list).getByRole('button', { name: /^Delete 73\.0 kg on/ }))
    await waitFor(() => expect(within(list).queryByText('73.0 kg')).toBeNull())
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(await within(list).findByText('73.0 kg')).toBeInTheDocument()
    expect(await db.weightLogs.count()).toBe(3)
    expect((await db.weightLogs.get(a.id))?.deletedAt).toBeNull()
  }, 20_000)

  it('does not list every entry on the page', async () => {
    await addWeight({ date: addDays(TODAY, -40), weightKg: 75.0 })
    wrap(<WeightPage />)
    expect(await screen.findByText('Change vs 7 days ago')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: /weight entries/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Edit / })).toBeNull()
  })

  it('has zoom and reset controls', async () => {
    await addWeight({ date: addDays(TODAY, -60), weightKg: 75.0 })
    await addWeight({ date: TODAY, weightKg: 73.0 })
    wrap(<WeightPage />)
    expect(await screen.findByRole('button', { name: 'Zoom in' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Reset zoom' })).toBeEnabled()
  })

  it('edits an entry in the entered unit', async () => {
    const user = userEvent.setup()
    const a = await addWeight({ date: addDays(TODAY, -1), weightKg: 73.0 })
    wrap(<WeightPage />)
    await user.click(await screen.findByRole('button', { name: /^Edit 73\.0 kg on/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit weight' })
    const input = within(dialog).getByLabelText('Weight (kg)')
    expect(input).toHaveValue('73.0')
    await user.clear(input)
    await user.type(input, '72.2')
    await user.type(within(dialog).getByLabelText('Note (optional)'), 'morning')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(async () => expect((await db.weightLogs.get(a.id))?.weightKg).toBe(72.2))
    expect((await db.weightLogs.get(a.id))?.note).toBe('morning')
  })

  it('saving an unchanged lb edit keeps the stored kg', async () => {
    const user = userEvent.setup()
    await setSettings({ weightUnit: 'lb' })
    const a = await addWeight({ date: addDays(TODAY, -1), weightKg: 72.4 })
    wrap(<WeightPage />)
    await user.click(await screen.findByRole('button', { name: /^Edit 159\.6 lb on/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit weight' })
    expect(within(dialog).getByLabelText('Weight (lb)')).toHaveValue('159.6')
    await user.type(within(dialog).getByLabelText('Note (optional)'), 'same')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(async () => expect((await db.weightLogs.get(a.id))?.note).toBe('same'))
    expect((await db.weightLogs.get(a.id))?.weightKg).toBe(72.4)
  })

  it('offers the four ranges and shows the data as a text summary and table too', async () => {
    const user = userEvent.setup()
    await addWeight({ date: addDays(TODAY, -3), weightKg: 73.0 })
    await addWeight({ date: addDays(TODAY, -1), weightKg: 72.0 })
    wrap(<WeightPage />)
    const group = await screen.findByRole('group', { name: 'Date range' })
    const labels = within(group)
      .getAllByRole('button')
      .map((b) => b.textContent)
    expect(labels).toEqual(['30 days', '90 days', '1 year', 'All'])
    expect(within(group).getByRole('button', { name: '90 days' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await user.click(within(group).getByRole('button', { name: 'All' }))
    expect(within(group).getByRole('button', { name: 'All' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(await screen.findByText(/2 days with a weigh-in/)).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Weight by day (kg)' })).toBeInTheDocument()
  })

  it('shows the distance to a goal when one is set', async () => {
    await setSettings({ goalWeightKg: 70 })
    await addWeight({ date: TODAY, weightKg: 72.4 })
    wrap(<WeightPage />)
    expect(await screen.findByText('To goal')).toBeInTheDocument()
    expect(screen.getByText('+2.4 kg')).toBeInTheDocument()
    expect(screen.getByText('Goal 70.0 kg')).toBeInTheDocument()
  })
})

describe('Import weight flow', () => {
  const csv = (rows: string[]) => ['date,weight', ...rows].join('\n')
  async function openImport(user: ReturnType<typeof userEvent.setup>) {
    wrap(<WeightPage />)
    await user.click((await screen.findAllByRole('button', { name: /import/i }))[0] as HTMLElement)
    return screen.findByRole('dialog', { name: 'Import weight' })
  }
  const file = (text: string, name = 'weights.csv') => new File([text], name, { type: 'text/csv' })

  it('previews rows, then imports them as source "import" and skips what already exists', async () => {
    const user = userEvent.setup()
    await addWeight({ date: '2024-03-06', weightKg: 72.2 })
    const dialog = await openImport(user)
    await user.upload(
      within(dialog).getByLabelText(/Weight file/),
      file(csv(['2024-03-05,72.4', '2024-03-06,72.2', '2024-03-07,abc', '2024-03-08,72.0'])),
    )
    const preview = await within(dialog).findByRole('region', { name: 'Import preview' })
    expect(preview).toHaveTextContent('weights.csv')
    expect(preview).toHaveTextContent('3 entries ready')
    expect(preview).toHaveTextContent('5 Mar 2024 to 8 Mar 2024')
    // The duplicate count comes from a live query, so it lands a moment after the preview.
    await waitFor(() =>
      expect(preview).toHaveTextContent('1 already in your log and will be skipped'),
    )
    expect(preview).toHaveTextContent('1 row skipped')
    expect(preview).toHaveTextContent('Weight is not a number: 1 (line 4)')
    expect(within(preview).getAllByRole('row')).toHaveLength(4) // header + 3 rows
    expect(await db.weightLogs.count()).toBe(1) // nothing written yet

    await user.click(await within(dialog).findByRole('button', { name: 'Import 2 entries' }))
    await waitFor(async () => expect(await db.weightLogs.count()).toBe(3))
    const imported = (await db.weightLogs.toArray()).filter((r) => r.source === 'import')
    expect(imported.map((r) => r.date).sort()).toEqual(['2024-03-05', '2024-03-08'])
    expect(screen.queryByRole('dialog', { name: 'Import weight' })).toBeNull()
  })

  it('lets the user switch the unit and the preview follows', async () => {
    const user = userEvent.setup()
    const dialog = await openImport(user)
    await user.upload(
      within(dialog).getByLabelText(/Weight file/),
      file(csv(['2024-03-05,160.2', '2024-03-06,159.8'])),
    )
    const preview = await within(dialog).findByRole('region', { name: 'Import preview' })
    expect(preview).toHaveTextContent('we assumed kilograms')
    await user.click(within(preview).getByRole('radio', { name: 'Kilograms' }))
    expect(preview).toHaveTextContent('160.2 kg')
    await user.click(within(preview).getByRole('radio', { name: 'Pounds' }))
    expect(await within(preview).findByText('Using the unit you chose.')).toBeInTheDocument()
    expect(preview).toHaveTextContent('72.7 kg')
  })

  it('asks which way round ambiguous dates go', async () => {
    const user = userEvent.setup()
    const dialog = await openImport(user)
    await user.upload(
      within(dialog).getByLabelText(/Weight file/),
      file(csv(['03/04/2024,72.4', '05/04/2024,72.0'])),
    )
    const preview = await within(dialog).findByRole('region', { name: 'Import preview' })
    expect(preview).toHaveTextContent('3 Apr 2024')
    await user.click(within(preview).getByRole('radio', { name: 'Month first' }))
    await waitFor(() => expect(preview).toHaveTextContent('4 Mar 2024'))
  })

  it('shows a readable error for a file with no weight column and does not offer to import', async () => {
    const user = userEvent.setup()
    const dialog = await openImport(user)
    await user.upload(within(dialog).getByLabelText(/Weight file/), file('name,age\nSam,31'))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /date column and a weight column/,
    )
    expect(within(dialog).getByRole('button', { name: 'Import' })).toBeDisabled()
  })
})

describe('weight preferences', () => {
  it('switches the unit and keeps the goal the same weight', async () => {
    const user = userEvent.setup()
    await setSettings({ goalWeightKg: 70 })
    render(<WeightPreferences />)
    const goal = await screen.findByLabelText('Goal weight (kg)')
    await waitFor(() => expect(goal).toHaveValue('70.0'))
    await user.click(screen.getByRole('radio', { name: 'Pounds (lb)' }))
    const goalLb = await screen.findByLabelText('Goal weight (lb)')
    await waitFor(() => expect(goalLb).toHaveValue('154.3'))
    const stored = await db.meta.get('settings')
    expect(stored?.value).toMatchObject({ weightUnit: 'lb', goalWeightKg: 70 })
  })

  it('saves a typed goal in kg on blur, and clears it when emptied', async () => {
    const user = userEvent.setup()
    await setSettings({ weightUnit: 'lb' })
    render(<WeightPreferences />)
    const goal = await screen.findByLabelText('Goal weight (lb)')
    await user.type(goal, '154')
    await user.tab()
    await waitFor(
      async () =>
        expect((await db.meta.get('settings'))?.value).toMatchObject({ goalWeightKg: 69.853 }),
      { timeout: 4000 },
    )
    await waitFor(() => expect(goal).toHaveValue('154.0'), { timeout: 4000 })
    await user.clear(goal)
    expect(goal).toHaveValue('')
    await user.tab()
    await waitFor(
      async () =>
        expect((await db.meta.get('settings'))?.value).toMatchObject({ goalWeightKg: null }),
      { timeout: 4000 },
    )
  })

  it('refuses a goal that is not a sensible weight', async () => {
    const user = userEvent.setup()
    render(<WeightPreferences />)
    await user.type(await screen.findByLabelText('Goal weight (kg)'), '5')
    await user.tab()
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a weight between')
    expect((await db.meta.get('settings'))?.value ?? {}).not.toHaveProperty('goalWeightKg', 5)
  })
})

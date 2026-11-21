import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'

/** The first-run welcome flow is a dialog on Today; skip it the way a user would. */
async function skipFirstRun(page: Page) {
  const welcome = page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })
  await expect(welcome.or(page.getByRole('button', { name: 'Add a glass' }))).toBeVisible()
  if (!(await welcome.isVisible())) return
  for (const name of ['Skip', 'Skip', 'Skip', 'Not now']) {
    await welcome.getByRole('button', { name, exact: true }).click()
  }
  await expect(welcome).toBeHidden()
}

test('log a weight, see it on Today, then import a CSV on the Weight screen', async ({ page }) => {
  await page.goto('/')
  await skipFirstRun(page)

  // Log from the Today card.
  await page.getByRole('button', { name: 'Log weight' }).click()
  const sheet = page.getByRole('dialog', { name: 'Log weight' })
  const input = sheet.getByLabel('Weight (kg)')
  await expect(input).toHaveAttribute('inputmode', 'decimal')
  await input.fill('72,4')
  await sheet.getByRole('button', { name: 'Log weight' }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByText('72.4 kg').first()).toBeVisible()

  // Open the Weight screen from the Trends tab or nav.
  await page.goto('/weight')
  await expect(page.getByRole('heading', { level: 1, name: 'Weight' })).toBeVisible()
  const entries = page.getByRole('list', { name: 'Recent weight entries' })
  await expect(entries.getByText('72.4 kg')).toBeVisible()

  // Import a small file: preview first, nothing saved until confirmed.
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Import weight' })
  await dialog
    .getByLabel(/Weight file/)
    .setInputFiles(path.join(import.meta.dirname, 'fixtures', 'weight-import.csv'))
  const preview = dialog.getByRole('region', { name: 'Import preview' })
  await expect(preview).toContainText('3 entries ready')
  await expect(preview).toContainText('5 Mar 2024 to 7 Mar 2024')
  await expect(preview).toContainText('assumed kilograms')

  await dialog.getByRole('button', { name: 'Import 3 entries' }).click()
  await expect(dialog).toBeHidden()
  // Imported history is old, so it is chart-only: no list, nothing to edit.
  await expect(page.getByRole('table', { name: 'Weight by day (kg)' })).toBeAttached()
  await expect(page.getByRole('button', { name: /^Edit / })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Zoom in' })).toBeVisible()
  await page.getByRole('button', { name: 'All' }).click()
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.getByRole('button', { name: 'Reset zoom' }).click()

  // Survives a reload (IndexedDB), and importing the same file again adds nothing.
  await page.reload()
  await expect(
    page.getByRole('list', { name: 'Recent weight entries' }).getByText('72.4 kg').first(),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Import weight' })
    .getByLabel(/Weight file/)
    .setInputFiles(path.join(import.meta.dirname, 'fixtures', 'weight-import.csv'))
  await expect(page.getByRole('region', { name: 'Import preview' })).toContainText(
    '3 already in your log',
  )
  await expect(page.getByRole('button', { name: /^Import 0 entries/ })).toBeDisabled()
})

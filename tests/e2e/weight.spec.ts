import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'

/** The first-run welcome flow is a dialog on Today; skip it the way a user would. */
async function skipFirstRun(page: Page) {
  const welcome = page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })
  await expect(welcome.or(page.getByRole('button', { name: 'Add a glass' }))).toBeVisible()
  if (!(await welcome.isVisible())) return
  for (const name of ['Skip', 'Skip', 'Not now']) {
    await welcome.getByRole('button', { name, exact: true }).click()
  }
  await expect(welcome).toBeHidden()
}

test('log a weight, see it on Today, then import a CSV on the Weight screen', async ({ page }) => {
  await page.goto('/')
  await skipFirstRun(page)

  // Log from the Today card.
  const input = page.getByLabel('Weight (kg)')
  await expect(input).toHaveAttribute('inputmode', 'decimal')
  await input.fill('72,4')
  await page.getByRole('button', { name: 'Log weight' }).click()
  await expect(page.getByText('72.4 kg').first()).toBeVisible()
  await expect(input).toHaveValue('')

  // Open the Weight screen from the card header.
  await page
    .getByRole('link', { name: 'Weight', exact: true })
    .filter({ visible: true })
    .first()
    .click()
  await expect(page.getByRole('heading', { level: 1, name: 'Weight' })).toBeVisible()
  const entries = page.getByRole('list', { name: 'Weight entries' })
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
  await expect(entries.getByText('72.2 kg')).toHaveCount(0)

  await dialog.getByRole('button', { name: 'Import 3 entries' }).click()
  await expect(dialog).toBeHidden()
  await expect(entries.getByText('72.2 kg')).toBeVisible()
  await expect(entries.getByText('72.3 kg')).toBeVisible()
  await expect(entries.getByText(/imported/).first()).toBeVisible()

  // Survives a reload (IndexedDB), and importing the same file again adds nothing.
  await page.reload()
  await expect(
    page.getByRole('list', { name: 'Weight entries' }).getByText('72.4 kg').first(),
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

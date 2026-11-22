import { expect, test, type Page } from '@playwright/test'

async function skipFirstRun(page: Page) {
  const welcome = page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })
  await expect(welcome).toBeVisible()
  for (const name of ['Skip', 'Skip', 'Skip', 'Not now']) {
    await welcome.getByRole('button', { name, exact: true }).click()
  }
  await expect(welcome).toBeHidden()
}

test('count habit: create "Read 20 pages", tap to 20, see done, reload keeps the count', async ({
  page,
}) => {
  await page.goto('/')
  await skipFirstRun(page)

  await page.goto('/habits/new')
  await page.getByLabel('Name', { exact: true }).fill('Read')
  await page.getByRole('switch', { name: 'Track a number' }).click()
  await page.getByLabel('Daily target').fill('20')
  await page.getByLabel('Unit').fill('pages')
  await page.getByRole('button', { name: 'Save' }).click()

  await page.goto('/')
  const row = page.getByRole('button', { name: /^Read/ }).first()
  await expect(page.getByRole('img', { name: '0 of 20 pages' })).toBeVisible()
  for (let i = 0; i < 12; i++) await row.click()
  await expect(page.getByRole('img', { name: '12 of 20 pages' })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('img', { name: '12 of 20 pages' })).toBeVisible()

  for (let i = 0; i < 8; i++) await row.click()
  await expect(page.getByRole('img', { name: '20 of 20 pages' })).toBeVisible()
  await expect(page.getByText('1 of 1 done')).toBeVisible()

  await page.reload()
  await expect(page.getByRole('img', { name: '20 of 20 pages' })).toBeVisible()
  await expect(page.getByText('1 of 1 done')).toBeVisible()
})

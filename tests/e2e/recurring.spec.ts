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

async function addNetflix(page: Page) {
  await page.getByRole('tab', { name: 'Recurring' }).click()
  await page.getByRole('button', { name: 'Add recurring' }).click()
  const sheet = page.getByRole('dialog', { name: 'Add recurring' })
  await sheet.getByLabel('Name or note').fill('Netflix')
  await sheet.getByLabel('Amount per month (INR)').fill('649')
  await sheet.getByLabel('Day of the month').fill('1')
  await sheet.getByRole('button', { name: 'Add recurring' }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByText('Netflix · ₹649 · on the 1st')).toBeVisible()
  await expect(page.getByText('₹649 / month')).toBeVisible()
}

test('a recurring expense on a past day posts once, and a reload does not duplicate it', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-11-15T10:00:00') })
  await page.goto('/')
  await skipFirstRun(page)
  await page.goto('/money')
  await addNetflix(page)

  await page.getByRole('tab', { name: 'Expenses' }).click()
  const posted = page.getByText('Netflix', { exact: true })
  await expect(posted).toHaveCount(1)
  await expect(page.getByRole('img', { name: 'Repeats monthly' })).toHaveCount(1)

  await page.reload()
  await page.waitForTimeout(1200)
  await expect(page.getByText('Netflix', { exact: true })).toHaveCount(1)
})

test('a new month posts the next one, once', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-15T10:00:00') })
  await page.goto('/')
  await skipFirstRun(page)
  await page.goto('/money')
  await addNetflix(page)
  await page.getByRole('tab', { name: 'Expenses' }).click()
  await expect(page.getByText('Netflix', { exact: true })).toHaveCount(1)

  await page.clock.setFixedTime(new Date('2026-12-03T09:00:00'))
  await page.reload()
  await expect(page.getByRole('heading', { level: 2, name: 'December 2026' })).toBeVisible()
  await expect(page.getByText('Netflix', { exact: true })).toHaveCount(1)
  await page.waitForTimeout(1200)
  await expect(page.getByText('Netflix', { exact: true })).toHaveCount(1)
})

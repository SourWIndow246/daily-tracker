import { expect, test, type Page } from '@playwright/test'

async function skipFirstRun(page: Page) {
  const welcome = page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })
  await expect(welcome).toBeVisible()
  for (const name of ['Skip', 'Skip', 'Skip', 'Not now']) {
    await welcome.getByRole('button', { name, exact: true }).click()
  }
  await expect(welcome).toBeHidden()
}

async function addHabit(page: Page, name: string, restToday = false) {
  await page.goto('/habits/new')
  await page.getByLabel('Name').fill(name)
  if (restToday) {
    const day = new Date().toLocaleDateString('en-US', { weekday: 'short' })
    await page.getByRole('button', { name: day, exact: true }).click()
  }
  await page.getByRole('button', { name: 'Save' }).click()
}

test('a rest day on today shows Rest day and stays out of the count', async ({ page }) => {
  await page.goto('/')
  await skipFirstRun(page)
  await addHabit(page, 'Read', true)
  await addHabit(page, 'Stretch')
  await page.goto('/')
  await expect(page.getByRole('button', { name: /Read.*Rest day/ })).toBeVisible()
  await expect(page.getByText('0 of 1 done')).toBeVisible()
})

test('pause shows the banner on Today and Resume ends it', async ({ page }) => {
  await page.goto('/')
  await skipFirstRun(page)
  await addHabit(page, 'Read')
  await page.goto('/habits/pause')
  await page.getByLabel(/Note/).fill('Holiday')
  await page.getByRole('button', { name: 'Start pause' }).click()
  await expect(page.getByRole('list').getByText('Holiday')).toBeVisible()

  await page.goto('/')
  await expect(page.getByText('Paused until you resume')).toBeVisible()
  await expect(page.getByRole('button', { name: /Read/ })).toHaveCount(0)

  await page.getByRole('button', { name: 'Resume' }).click()
  await expect(page.getByText('Welcome back')).toBeVisible()
  await expect(page.getByRole('button', { name: /Read/ })).toBeVisible()
  await expect(page.getByText('Paused until you resume')).toHaveCount(0)
})

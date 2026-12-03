import { expect, test, type Page } from '@playwright/test'

async function skipFirstRun(page: Page) {
  const welcome = page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })
  await expect(welcome.or(page.getByRole('button', { name: 'Add a glass' }))).toBeVisible()
  if (!(await welcome.isVisible())) return
  for (const name of ['Skip', 'Skip', 'Skip', 'Not now']) {
    await welcome.getByRole('button', { name, exact: true }).click()
  }
  await expect(welcome).toBeHidden()
}

test('on the web there is no Health Connect or Steps card, but the steps goal can be set', async ({
  page,
}) => {
  await page.goto('/')
  await skipFirstRun(page)
  await page.goto('/settings')
  await expect(page.getByRole('link', { name: /Reminders/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Health Connect/ })).toHaveCount(0)

  // A direct link goes back to Me rather than showing a broken page.
  await page.goto('/settings/healthConnect')
  await expect(page.getByRole('heading', { name: 'Me' })).toBeVisible()

  await page.goto('/settings/goals')
  await expect(page.getByText('Daily steps goal')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Phone step tracking' })).toHaveCount(0)
  await expect(page.getByText('10,000 steps')).toBeVisible()

  await page.goto('/')
  await expect(page.getByText('Steps', { exact: true })).toHaveCount(0)
})

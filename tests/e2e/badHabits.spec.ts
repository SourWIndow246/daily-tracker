import { expect, test, type Page } from '@playwright/test'

/**
 * The first-run flow is a dialog on Today; skip it the way a user would, whatever number of steps it
 * has (each step has a Skip button, the last one says "Not now").
 */
async function skipFirstRun(page: Page) {
  const welcome = page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })
  // A fresh page always opens on the welcome flow once saved settings load; wait for it rather than
  // racing Today's own buttons, then step through it one screen at a time.
  await expect(welcome).toBeVisible()
  for (const name of ['Skip', 'Skip', 'Skip', 'Not now']) {
    await welcome.getByRole('button', { name, exact: true }).click()
  }
  await expect(welcome).toBeHidden()
}

test('add a bad habit, log clean days, see it on Today, edit and delete with Undo', async ({
  page,
}) => {
  await page.goto('/')
  await skipFirstRun(page)

  // No bad habits yet: no card on Today.
  await expect(page.getByRole('heading', { name: 'Bad habits', exact: true })).toHaveCount(0)

  // Habits has a third tab, and the empty state offers ideas.
  await page.goto('/habits')
  await page
    .getByRole('navigation', { name: 'Habit types' })
    .getByRole('link', { name: 'Bad habits' })
    .click()
  await expect(page).toHaveURL(/\/habits\/bad$/)
  await expect(page.getByText('Quit something, one clean day at a time')).toBeVisible()
  await page.getByRole('button', { name: 'Doomscrolling' }).click()
  await expect(page.getByLabel('What do you want to stop?')).toHaveValue('Doomscrolling')
  await page.getByLabel(/Why I'm quitting/).fill('Sleep better')
  await page.getByRole('button', { name: 'Add bad habit' }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Doomscrolling' })).toBeVisible()
  await expect(page.getByText('Sleep better')).toBeVisible()

  // Log today and yesterday: the streak grows.
  const today = page.getByRole('button', { name: 'Stayed clean today: Doomscrolling' })
  await expect(today).toHaveAttribute('aria-pressed', 'false')
  await today.click()
  await expect(today).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Streak').locator('xpath=following-sibling::dd')).toHaveText('1 day')
  const days = page.getByRole('group', { name: 'Day to log' }).getByRole('button')
  await expect(days).toHaveCount(8)
  await days.nth(6).click() // yesterday
  await page.getByRole('button', { name: /^Stayed clean on .*: Doomscrolling$/ }).click()
  await expect(page.getByText('Streak').locator('xpath=following-sibling::dd')).toHaveText('2 days')
  await expect(page.getByRole('img', { name: '2 of the last 30 days clean' })).toBeVisible()

  // Today shows the card with a quick toggle, and counts today only.
  await page.goto('/')
  await expect(page.getByText('1 of 1 clean today')).toBeVisible()
  const quick = page.getByRole('button', { name: 'Stayed clean today: Doomscrolling' })
  await quick.click()
  await expect(page.getByText('0 of 1 clean today')).toBeVisible()
  await quick.click()
  await expect(page.getByText('1 of 1 clean today')).toBeVisible()

  // Survives a reload (IndexedDB).
  await page.goto('/habits/bad')
  await page.reload()
  await expect(page.getByRole('img', { name: '2 of the last 30 days clean' })).toBeVisible()

  // Edit the name, then delete with Undo.
  await page.getByRole('button', { name: 'Edit Doomscrolling' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit bad habit' })
  await dialog.getByLabel('What do you want to stop?').fill('Late scrolling')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Late scrolling' })).toBeVisible()

  await page.getByRole('button', { name: 'Edit Late scrolling' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('Quit something, one clean day at a time')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Late scrolling' })).toBeVisible()
  await expect(page.getByRole('img', { name: '2 of the last 30 days clean' })).toBeVisible()
})

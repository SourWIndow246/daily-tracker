import { expect, test, type Page } from '@playwright/test'

/** The first-run flow is a dialog on Today; skip it the way a user would. */
async function skipFirstRun(page: Page) {
  const welcome = page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })
  await expect(welcome).toBeVisible()
  for (const name of ['Skip', 'Skip', 'Skip', 'Not now']) {
    await welcome.getByRole('button', { name, exact: true }).click()
  }
  await expect(welcome).toBeHidden()
}

// Reminders are scheduled by the Android app, so on the web the Reminders screen only says so.
test('Me, Reminders explains that reminders live in the Android app', async ({ page }) => {
  await page.goto('/')
  await skipFirstRun(page)
  await page.goto('/settings/reminders')
  await expect(page.getByRole('heading', { name: 'Reminders', level: 1 })).toBeVisible()
  await expect(page.getByText(/available in the Android app/i)).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Medicine reminders' })).toHaveCount(0)
})

// The habit form works on the web too: the time is saved with the habit and used by the app.
test('a habit can be given a reminder time in the form', async ({ page }) => {
  await page.goto('/')
  await skipFirstRun(page)
  await page.goto('/habits/new')
  await page.getByLabel('Name').fill('Meditate')

  const remind = page.getByRole('switch', { name: 'Remind me' })
  await expect(remind).toHaveAttribute('aria-checked', 'false')
  await expect(page.getByLabel('Reminder time')).toHaveCount(0)

  await remind.click()
  await expect(remind).toHaveAttribute('aria-checked', 'true')
  const time = page.getByLabel('Reminder time')
  await expect(time).toHaveValue('09:00')
  await time.fill('07:00')
  await expect(time).toHaveValue('07:00')

  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Habit added')).toBeVisible()

  // Reopen it: the time is still there.
  await page.goto('/habits')
  await page.getByRole('link', { name: 'Edit Meditate' }).click()
  await expect(page.getByLabel('Reminder time')).toHaveValue('07:00')

  // Turning it off clears it.
  await page.getByRole('switch', { name: 'Remind me' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await page.goto('/habits')
  await page.getByRole('link', { name: 'Edit Meditate' }).click()
  await expect(page.getByRole('switch', { name: 'Remind me' })).toHaveAttribute(
    'aria-checked',
    'false',
  )
})

import { expect, test, type Page } from '@playwright/test'

/** Step through the first-run welcome flow the way a user would. */
async function skipFirstRun(page: Page) {
  const welcome = page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })
  await expect(welcome).toBeVisible()
  for (const name of ['Skip', 'Skip', 'Skip', 'Not now']) {
    await welcome.getByRole('button', { name, exact: true }).click()
  }
  await expect(welcome).toBeHidden()
}

test('add a 2-dose medicine, tick one on Today, reload keeps it, adherence shows', async ({
  page,
}) => {
  await page.goto('/')
  await skipFirstRun(page)

  // No medicines yet: no card on Today.
  await expect(page.getByRole('heading', { name: 'Medicines', exact: true })).toHaveCount(0)

  // The page is reached from Me.
  await page.goto('/settings')
  await page.getByRole('link', { name: 'Medicines' }).first().click()
  await expect(page).toHaveURL(/\/meds$/)
  await expect(page.getByText('Keep track of your doses')).toBeVisible()

  await page.getByRole('button', { name: 'Vitamin D' }).click()
  await page.getByLabel('Dose (optional)').fill('1000 IU')
  await page.getByLabel('Dose 1 time').fill('00:01')
  await page.getByRole('button', { name: 'Add a time' }).click()
  await page.getByLabel('Dose 2 time').fill('23:58')
  await page.getByRole('button', { name: 'Add medicine' }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Vitamin D' })).toBeVisible()
  await expect(page.getByText('0:01', { exact: true })).toBeVisible()
  await expect(page.getByText('23:58', { exact: true })).toBeVisible()

  // Today shows both doses; the first is overdue (its time has passed).
  await page.goto('/')
  await expect(page.getByText('0 of 2 taken today')).toBeVisible()
  const first = page.getByRole('button', { name: 'Taken: Vitamin D · 1000 IU at 0:01' })
  await expect(first).toHaveAttribute('aria-pressed', 'false')
  await first.click()
  await expect(first).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('1 of 2 taken today')).toBeVisible()

  // Reload keeps it.
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'Taken: Vitamin D · 1000 IU at 0:01' }),
  ).toHaveAttribute('aria-pressed', 'true')

  // Tick the second: the card says all taken.
  await page.getByRole('button', { name: 'Taken: Vitamin D · 1000 IU at 23:58' }).click()
  await expect(page.getByText('All taken today')).toBeVisible()

  // Adherence on the page: 2 of 2 due (taken early counts), with a labelled strip.
  await page.goto('/meds')
  await expect(page.getByText('Taken 2 of 2 doses in the last 30 days')).toBeVisible()
  await expect(
    page.getByRole('img', { name: '2 of 2 doses taken in the last 30 days' }),
  ).toBeVisible()
})

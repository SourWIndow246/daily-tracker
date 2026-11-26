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

test('income is tracked apart from spending, and the Flow tab nets the two', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-15T10:00:00') })
  await page.goto('/')
  await skipFirstRun(page)
  await page.goto('/money')

  // One expense first.
  await page.getByRole('button', { name: 'Add expense' }).first().click()
  const expenseSheet = page.getByRole('dialog', { name: 'Add expense' })
  await expenseSheet.getByLabel('Amount (INR)').fill('1200')
  await expenseSheet.getByRole('button', { name: 'Bills', exact: true }).click()
  await expenseSheet.getByLabel('Note').fill('Rent share')
  await expenseSheet.locator('button[type="submit"]').click()
  await expect(expenseSheet).toBeHidden()
  await expect(page.getByText('Rent share')).toBeVisible()

  // Then income.
  await page.getByRole('tab', { name: 'Income' }).click()
  await expect(page.getByText('No income this month')).toBeVisible()
  await page.getByRole('button', { name: 'Add income' }).first().click()
  const incomeSheet = page.getByRole('dialog', { name: 'Add income' })
  await incomeSheet.getByLabel('Amount received (INR)').fill('5000')
  await incomeSheet.getByRole('button', { name: 'Freelance', exact: true }).click()
  await incomeSheet.getByLabel('Note').fill('Logo job')
  await incomeSheet.locator('button[type="submit"]').click()
  await expect(incomeSheet).toBeHidden()
  await expect(page.getByText('Logo job')).toBeVisible()
  await expect(page.getByText('+₹5,000').first()).toBeVisible()

  // Spending is unchanged by the income.
  await page.getByRole('tab', { name: 'Expenses' }).click()
  await expect(page.getByText('Spent this month').locator('..')).toContainText('₹1,200')
  await expect(page.getByText('Spent this month').locator('..')).not.toContainText('3,800')

  // Flow: in, out, net, with signs as text.
  await page.getByRole('tab', { name: 'Flow' }).click()
  const flow = page.getByRole('tabpanel')
  await expect(flow.getByText('Money in').locator('..')).toContainText('+₹5,000')
  await expect(flow.getByText('Money out').locator('..')).toContainText('−₹1,200')
  await expect(flow.getByText('Net this month').locator('..')).toContainText('+₹3,800')
  await expect(flow.getByText('Income · Freelance')).toBeVisible()
  await expect(flow.getByText('Expense · Bills')).toBeVisible()

  // Delete the income and undo it.
  await page.getByRole('tab', { name: 'Income' }).click()
  await page.getByRole('button', { name: 'Delete Logo job income' }).click()
  await expect(page.getByText('Logo job')).toBeHidden()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('Logo job')).toBeVisible()
})

test('all four Money tabs fit without scrolling sideways', async ({ page }) => {
  await page.goto('/')
  await skipFirstRun(page)
  await page.goto('/money')
  const list = page.getByRole('tablist', { name: 'Money sections' })
  await expect(list.getByRole('tab')).toHaveText(['Expenses', 'Income', 'Flow', 'Recurring'])
  const fits = await list.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
  expect(fits).toBe(true)
})

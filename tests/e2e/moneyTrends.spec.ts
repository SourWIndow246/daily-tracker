import fs from 'node:fs'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'

// Screenshots are only taken with SHOTS=1 (optionally SCHEME=dark), into screenshots/money-trends.
const SHOTS = process.env.SHOTS === '1'
const SCHEME = process.env.SCHEME === 'dark' ? 'dark' : 'light'
const SHOT_DIR = path.join(import.meta.dirname, '..', '..', 'screenshots', 'money-trends')

/** The clock is fixed so the 30 day window and "this month" are the same on every run. */
const NOW = new Date('2026-11-15T10:00:00')

const key = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const daysAgo = (n: number) => key(new Date(2026, 10, 15 - n))

async function skipFirstRun(page: Page) {
  const welcome = page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })
  await expect(welcome.or(page.getByRole('button', { name: 'Add a glass' }))).toBeVisible()
  if (!(await welcome.isVisible())) return
  for (const name of ['Skip', 'Skip', 'Skip', 'Not now']) {
    await welcome.getByRole('button', { name, exact: true }).click()
  }
  await expect(welcome).toBeHidden()
}

type Row = Record<string, unknown>

/** Writes rows straight into IndexedDB, the way the app stores them (placeholder data only). */
async function seed(page: Page, tables: Record<string, Row[]>) {
  await page.evaluate(
    (tables) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('daily-tracker')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const tx = open.result.transaction(Object.keys(tables), 'readwrite')
          const now = Date.now()
          for (const [name, rows] of Object.entries(tables)) {
            for (const r of rows) {
              tx.objectStore(name).put({
                id: crypto.randomUUID(),
                userId: null,
                createdAt: now,
                updatedAt: now,
                deletedAt: null,
                dirty: 1,
                ...r,
              })
            }
          }
          tx.oncomplete = () => {
            open.result.close()
            resolve()
          }
          tx.onerror = () => reject(tx.error)
        }
      }),
    tables,
  )
}

function placeholderData() {
  const expenses: Row[] = []
  // Last 30 days (2026-10-17 .. 2026-11-15): food most days, a few bigger buys.
  for (let i = 0; i < 30; i += 1) {
    expenses.push({ date: daysAgo(i), amount: 25000 + (i % 5) * 3000, category: 'Food' })
  }
  expenses.push(
    {
      date: daysAgo(3),
      amount: 450000,
      category: 'Shopping',
      note: 'Standing desk for the home office, with a very long accessory name',
    },
    {
      date: daysAgo(9),
      amount: 180000,
      category: 'Fun',
      note: 'Concert tickets for the whole group',
    },
    { date: daysAgo(14), amount: 90000, category: 'Transport', note: 'Train pass' },
    // Rent posted by the recurring payment this month and last month.
    {
      date: '2026-11-01',
      amount: 1200000,
      category: 'Bills',
      note: 'Rent',
      recurringId: 'rec-rent',
    },
    {
      date: '2026-10-20',
      amount: 1200000,
      category: 'Bills',
      note: 'Rent',
      recurringId: 'rec-rent',
    },
  )
  // Previous 30 days (2026-09-17 .. 2026-10-16): cheaper food, some travel, no shopping.
  for (let i = 30; i < 60; i += 1) {
    expenses.push({ date: daysAgo(i), amount: 24000, category: 'Food' })
  }
  expenses.push({
    date: '2026-09-20',
    amount: 1200000,
    category: 'Bills',
    note: 'Rent',
    recurringId: 'rec-rent',
  })
  expenses.push({ date: daysAgo(40), amount: 300000, category: 'Fun', note: 'Weekend away' })
  return {
    expenses,
    incomes: [
      { date: daysAgo(12), amount: 6500000, source: 'Salary' },
      { date: daysAgo(5), amount: 400000, source: 'Freelance', note: 'Logo job' },
    ],
    budgets: [
      { category: 'Food', monthlyLimit: 600000 },
      { category: 'Shopping', monthlyLimit: 300000 },
      { category: 'Transport', monthlyLimit: 500000 },
    ],
    recurringExpenses: [
      {
        id: 'rec-rent',
        amount: 1200000,
        category: 'Bills',
        note: 'Rent',
        dayOfMonth: 1,
        startMonth: '2026-10',
        active: true,
      },
      {
        id: 'rec-gym',
        amount: 150000,
        category: 'Health',
        note: 'Gym membership',
        dayOfMonth: 5,
        startMonth: '2026-12',
        active: true,
      },
    ],
  }
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: NOW })
  await page.emulateMedia({ colorScheme: SCHEME })
  await page.goto('/')
  await skipFirstRun(page)
})

test('Trends > Money shows the six analysis sections for the chosen range', async ({
  page,
}, info) => {
  test.setTimeout(90_000)
  await seed(page, placeholderData())
  await page.goto('/insights?view=money')
  const panel = page.getByRole('tabpanel')

  // 1. Summary
  await expect(panel.getByRole('heading', { name: 'Spending', exact: true })).toBeVisible()
  await expect(panel.getByText('Average per day')).toBeVisible()
  await expect(panel.getByText('Biggest day')).toBeVisible()
  await expect(
    panel.getByText(/You spent ₹[\d,.]+, \d+% more than the 30 days before\./),
  ).toBeVisible()
  await expect(panel.getByText(/↑ \d+% vs the previous 30 days/).first()).toBeVisible()
  await expect(panel.getByRole('table', { name: 'Spending by day' })).toBeAttached()

  // 2. Spending vs income
  const flow = panel.locator('section', {
    has: page.getByRole('heading', { name: 'Spending vs income' }),
  })
  await expect(flow.getByText('Savings rate')).toBeVisible()
  await expect(flow.getByText('Saved', { exact: true })).toBeVisible()
  await expect(flow.getByText('₹69,000', { exact: true })).toBeVisible()

  // 3. By category
  const cats = panel.locator('section', { has: page.getByRole('heading', { name: 'By category' }) })
  await expect(cats.getByText('Biggest riser')).toBeVisible()
  await expect(cats.getByText('Biggest faller')).toBeVisible()
  await expect(cats.getByRole('progressbar', { name: 'Shopping share of spending' })).toBeAttached()
  await expect(cats.getByText('New, nothing in the previous 30 days').first()).toBeVisible()

  // 4. Budgets
  const budgets = panel.locator('section', {
    has: page.getByRole('heading', { name: 'Budgets this month' }),
  })
  await expect(budgets.getByText('Day 15 of 30')).toBeVisible()
  await expect(budgets.getByRole('progressbar', { name: 'Food budget' })).toBeAttached()
  await expect(
    budgets.getByText(/At this pace you will spend ₹[\d,.]+ by month end/).first(),
  ).toBeVisible()
  await expect(budgets.getByText(/On track|Near limit|Over budget/).first()).toBeVisible()

  // 5. Recurring vs one-off
  const rec = panel.locator('section', {
    has: page.getByRole('heading', { name: 'Recurring vs one-off' }),
  })
  await expect(rec.getByText('Recurring', { exact: true })).toBeVisible()
  await expect(rec.getByText('One-off', { exact: true })).toBeVisible()
  await expect(rec.getByText('₹12,000 a month')).toBeVisible()
  await expect(rec.getByText('Gym membership')).toBeVisible()

  // 6. Patterns
  const patterns = panel.locator('section', {
    has: page.getByRole('heading', { name: 'Patterns' }),
  })
  await expect(patterns.getByRole('table', { name: 'Average spending by weekday' })).toBeAttached()
  const top = patterns.getByRole('list').last()
  await expect(top.getByRole('listitem')).toHaveCount(3)
  await expect(top.getByRole('listitem').first()).toContainText('Rent')
  await expect(top.getByText(/Standing desk for the home office/)).toBeVisible()

  // Nothing is cut off or pushed sideways on a phone.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)

  // The range picker changes the numbers: 7 days has less spending and still renders.
  await page.getByRole('button', { name: '7 days' }).click()
  await expect(
    panel.getByText(/the 7 days before|logged nothing in the 7 days before/).first(),
  ).toBeVisible()

  if (SHOTS) {
    await page.getByRole('button', { name: '30 days' }).click()
    await expect(panel.getByText(/the 30 days before/).first()).toBeVisible()
    fs.mkdirSync(SHOT_DIR, { recursive: true })
    // Grow the viewport to the page height (same width) so the charts draw once, then wait.
    const width = page.viewportSize()?.width ?? 375
    const height = await page.evaluate(() => document.documentElement.scrollHeight)
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(5000)
    const size = info.project.name === 'desktop' ? '1280x800' : '375x812'
    await page.screenshot({
      path: path.join(SHOT_DIR, `money-${size}-${SCHEME}.png`),
    })
  }
})

test('Trends > Money is calm with no data, and says so when there is no income', async ({
  page,
}) => {
  await page.goto('/insights?view=money')
  const panel = page.getByRole('tabpanel')
  await expect(panel.getByText('You have not logged any spending in this range.')).toBeVisible()
  await expect(panel.getByText('No income or spending logged in this range.')).toBeVisible()
  await expect(panel.getByRole('heading', { name: 'Budgets this month' })).toHaveCount(0)
  await expect(panel.getByText('NaN')).toHaveCount(0)
  await expect(panel.getByText('Infinity')).toHaveCount(0)

  // Spending but no income: a helpful line, not 0%.
  await seed(page, {
    expenses: [{ date: daysAgo(2), amount: 50000, category: 'Food' }],
  })
  await page.goto('/insights?view=money')
  await expect(panel.getByText(/No income logged in this range/)).toBeVisible()
  await expect(panel.getByText('Savings rate')).toHaveCount(0)
  await expect(panel.getByText(/You logged nothing in the 30 days before/)).toBeVisible()
})

import { expect, test, type Page } from '@playwright/test'

/** Opens the quick-add sheet and picks an action by its label. */
async function quickAdd(page: Page, action: string) {
  await page.getByRole('button', { name: 'Quick add' }).click()
  await page.getByRole('dialog').getByRole('button', { name: action, exact: true }).click()
}

/** Navigates via the visible nav (bottom tabs / "More" on mobile, sidebar on desktop). */
async function goTo(page: Page, label: string) {
  const link = page.getByRole('link', { name: label, exact: true }).filter({ visible: true })
  if ((await link.count()) === 0) {
    await page.getByRole('button', { name: 'More' }).filter({ visible: true }).click()
  }
  await page
    .getByRole('link', { name: label, exact: true })
    .filter({ visible: true })
    .first()
    .click()
  await expect(page.getByRole('heading', { level: 1, name: label })).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('first run: add a habit, check it off, and it survives a reload', async ({ page }) => {
  await quickAdd(page, 'New habit')
  await page.getByLabel('Habit name').fill('Drink tea slowly')
  await page.getByRole('button', { name: 'Add habit' }).click()

  const chip = page.getByRole('button', { name: /Drink tea slowly/ })
  await expect(chip).toBeVisible()
  await expect(chip).toHaveAttribute('aria-pressed', 'false')
  await chip.click()
  await expect(chip).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('1 of 1 done')).toBeVisible()

  await page.reload()
  await expect(page.getByRole('button', { name: /Drink tea slowly/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('water and journal entries persist across reloads', async ({ page }) => {
  const add = page.getByRole('button', { name: 'Add a glass' })
  await add.click()
  await add.click()
  await expect(page.getByLabel('Water today')).toContainText('2')

  await goTo(page, 'Journal')
  await page.getByLabel('Journal entry').fill('Quiet day. Long walk by the lake.')
  await expect(page.getByText('Saved', { exact: false }).first()).toBeVisible()

  await page.reload()
  await expect(page.getByLabel('Journal entry')).toHaveValue('Quiet day. Long walk by the lake.')
  await page.goto('/')
  await expect(page.getByLabel('Water today')).toContainText('2')
})

test('an expense added from quick add shows on the Money page in rupees', async ({ page }) => {
  await quickAdd(page, 'Expense')
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Amount (INR)').fill('249.50')
  await dialog.getByRole('button', { name: 'Food', exact: true }).click()
  await dialog.locator('button[type="submit"]').click()
  await expect(dialog).toBeHidden()

  await goTo(page, 'Money')
  await expect(page.getByText('₹249.50').first()).toBeVisible()
})

test('deleting a task and pressing Undo brings back the same task', async ({ page }) => {
  await page.getByLabel('Add a task for today').fill('Water the plants')
  await page.getByLabel('Add a task for today').press('Enter')
  await expect(page.getByText('Water the plants')).toBeVisible()

  await goTo(page, 'Tasks')
  const ids = () =>
    page.evaluate(
      () =>
        new Promise<string[]>((resolve) => {
          const req = indexedDB.open('daily-tracker')
          req.onsuccess = () => {
            const all = req.result.transaction('tasks').objectStore('tasks').getAll()
            all.onsuccess = () => resolve((all.result as { id: string }[]).map((r) => r.id))
          }
        }),
    )
  const before = await ids()
  await page
    .getByRole('button', { name: /delete/i })
    .filter({ visible: true })
    .first()
    .click()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('Water the plants')).toBeVisible()
  expect(await ids()).toEqual(before) // restored in place, no duplicate row
})

test('journal markdown cannot run scripts', async ({ page }) => {
  let dialogs = 0
  page.on('dialog', async (d) => {
    dialogs++
    await d.dismiss()
  })
  await goTo(page, 'Journal')
  await page
    .getByLabel('Journal entry')
    .fill('<img src=x onerror="alert(1)"> <script>alert(2)</script> [x](javascript:alert(3))')
  await page.getByRole('tab', { name: /preview/i }).click()
  await page.waitForTimeout(500)
  expect(dialogs).toBe(0)
  expect(await page.locator('main [onerror], main script').count()).toBe(0)
  const hrefs = await page
    .locator('main a')
    .evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''))
  expect(hrefs.some((h) => h.toLowerCase().startsWith('javascript:'))).toBe(false)
})

test('export, wipe, then import restores the data', async ({ page }) => {
  await page.getByLabel('Add a task for today').fill('Backup me')
  await page.getByLabel('Add a task for today').press('Enter')
  await expect(page.getByText('Backup me')).toBeVisible()

  await goTo(page, 'Settings')
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: /Download backup \(JSON\)/ }).click()
  const file = await (await downloadPromise).path()

  await page.getByRole('button', { name: /delete all local data/i }).click()
  await page.getByLabel('Type DELETE to confirm').fill('DELETE')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /delete/i })
    .last()
    .click()
  await page.goto('/')
  await expect(page.getByText('Backup me')).toHaveCount(0)

  await goTo(page, 'Settings')
  await page.getByLabel('Restore from a backup').setInputFiles(file)
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /import|restore/i })
    .last()
    .click()
  await page.goto('/')
  await expect(page.getByText('Backup me')).toBeVisible()
})

test('a malformed backup is rejected with a readable message', async ({ page }) => {
  await goTo(page, 'Settings')
  await page.getByLabel('Restore from a backup').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"app":"daily-tracker","version":1,"tables":{"expenses":[{"id":1}]}}'),
  })
  await expect(page.getByText(/Expenses, entry 1/)).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0) // no import preview for a bad file
})

test.describe('offline (real service worker)', () => {
  test.use({ serviceWorkers: 'allow' })

  test('installs for offline use: reload and navigate with no network, and writes still save', async ({
    page,
    context,
  }) => {
    // Wait until the service worker controls the page and has precached the app.
    // A first-install worker activates without claiming open pages, so the next load is controlled.
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
    await page.reload()
    expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
    await context.setOffline(true)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.getByRole('button', { name: 'Add a glass' }).click()
    await expect(page.getByLabel('Water today')).toContainText('1')
    await goTo(page, 'Insights') // lazy-loaded chunk must come from the precache
    await goTo(page, 'Journal')
    await context.setOffline(false)
  })
})

for (const path of [
  '/',
  '/habits',
  '/insights',
  '/health',
  '/money',
  '/tasks',
  '/journal',
  '/settings',
]) {
  test(`no sideways scrolling on ${path}`, async ({ page }) => {
    await page.goto(path)
    await page.waitForTimeout(600)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
}

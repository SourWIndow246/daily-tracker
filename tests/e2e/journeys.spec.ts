import { expect, test, type Page } from '@playwright/test'

/** The first-run welcome flow is a dialog on Today; skip it the way a user would. */
async function skipFirstRun(page: Page) {
  const welcome = page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })
  // The dialog appears once saved settings have loaded, so wait for either it or Today itself.
  await expect(welcome.or(page.getByRole('button', { name: 'Add a glass' }))).toBeVisible()
  if (!(await welcome.isVisible())) return
  for (const name of ['Skip', 'Skip', 'Skip', 'Not now']) {
    await welcome.getByRole('button', { name, exact: true }).click()
  }
  await expect(welcome).toBeHidden()
}

/** Opens quick-add (centre "+" tab on phones, sidebar button on laptops) and picks an action. */
async function quickAdd(page: Page, action: string) {
  await page
    .getByRole('button', { name: /^(Add to today|Quick add)/ })
    .filter({ visible: true })
    .first()
    .click()
  await page
    .getByRole('dialog', { name: 'Quick add' })
    .getByRole('button', { name: action, exact: true })
    .click()
}

/**
 * Navigates like a user: a visible tab/sidebar link if there is one, otherwise via the Me tab's
 * "Your logs" links (Tasks, Money, Journal live there on phones).
 */
async function goTo(page: Page, label: string, heading: string = label) {
  const direct = page.getByRole('link', { name: label, exact: true }).filter({ visible: true })
  if ((await direct.count()) === 0) {
    await page.getByRole('link', { name: 'Me', exact: true }).filter({ visible: true }).click()
  }
  // Me-page rows can carry a value after the name, so match on how the name starts.
  await page
    .getByRole('link', { name: new RegExp(`^${label}(\\s|$)`) })
    .filter({ visible: true })
    .first()
    .click()
  await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
}

/** From the Me overview, opens one of its settings rows (e.g. "Backup and data"). */
async function openSettingsRow(page: Page, label: string) {
  await page
    .getByRole('link', { name: new RegExp(`^${label}(\\s|$)`) })
    .filter({ visible: true })
    .first()
    .click()
  await expect(page.getByRole('heading', { level: 1, name: label })).toBeVisible()
}

const settingsLabel = async (page: Page) =>
  (await page.getByRole('link', { name: 'Me', exact: true }).filter({ visible: true }).count())
    ? 'Me'
    : 'Settings'

test('first run: the welcome flow sets a name and starter habits, and check-offs persist', async ({
  page,
}) => {
  await page.goto('/')
  const welcome = page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })
  await expect(welcome).toBeVisible()
  await welcome.getByLabel('Your first name').fill('Sam')
  await welcome.getByRole('button', { name: /^Next/ }).click()
  await welcome.getByRole('radio', { name: 'Female' }).click()
  await welcome.getByRole('button', { name: 'Next', exact: true }).click()
  await welcome.getByLabel('Add your own habit').fill('Drink tea slowly')
  await welcome.getByRole('button', { name: 'Add habit', exact: true }).click()
  await welcome.getByRole('button', { name: /^Next/ }).click()
  await welcome
    .getByRole('button', { name: /not now|finish|done|start/i })
    .first()
    .click()
  await expect(welcome).toBeHidden()

  await expect(page.getByRole('heading', { level: 1 })).toContainText('Sam')
  const habit = page.getByRole('button', { name: /Drink tea slowly/ }).first()
  await expect(habit).toHaveAttribute('aria-pressed', 'false')
  await habit.click()
  await expect(habit).toHaveAttribute('aria-pressed', 'true')

  await page.reload()
  await expect(page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Drink tea slowly/ }).first()).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test.describe('after first run', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await skipFirstRun(page)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  test('nothing looks logged before you log it', async ({ page }) => {
    await expect(page.getByText('Not logged yet').first()).toBeVisible()
    await expect(page.getByText(/right on your/i)).toHaveCount(0)
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(0)
  })

  test('water and journal entries persist across reloads', async ({ page }) => {
    const add = page.getByRole('button', { name: 'Add a glass' })
    await add.click()
    await add.click()
    await expect(page.getByRole('progressbar', { name: 'Water today' })).toHaveAttribute(
      'aria-valuenow',
      '2',
    )

    await goTo(page, 'Journal')
    await page.getByLabel('Journal entry').first().fill('Quiet day. Long walk by the lake.')
    await expect(page.getByText('Saved', { exact: false }).first()).toBeVisible()

    await page.reload()
    await expect(page.getByLabel('Journal entry').first()).toHaveValue(
      'Quiet day. Long walk by the lake.',
    )
    await page.goto('/')
    await expect(page.getByRole('progressbar', { name: 'Water today' })).toHaveAttribute(
      'aria-valuenow',
      '2',
    )
  })

  test('Water +1 from quick add saves instantly', async ({ page }) => {
    await quickAdd(page, 'Water +1')
    await expect(page.getByRole('dialog', { name: 'Quick add' })).toBeHidden()
    await expect(page.getByRole('progressbar', { name: 'Water today' })).toHaveAttribute(
      'aria-valuenow',
      '1',
    )
  })

  test('an expense added from quick add shows on the Money page in rupees', async ({ page }) => {
    await quickAdd(page, 'Spent money')
    const dialog = page.getByRole('dialog', { name: 'Quick add' })
    await dialog.getByLabel('Amount (INR)').fill('249.50')
    await dialog.getByRole('button', { name: 'Food', exact: true }).click()
    await dialog.locator('button[type="submit"]').click()
    await expect(dialog).toBeHidden()

    await goTo(page, 'Money')
    await expect(page.getByText('₹249.50').first()).toBeVisible()
  })

  test('deleting a task and pressing Undo brings back the same task', async ({ page }) => {
    await page.getByRole('button', { name: 'Add task' }).click()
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
    await page.getByRole('button', { name: 'Delete Water the plants' }).click()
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
      .first()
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
    await page.getByRole('button', { name: 'Add task' }).click()
    await page.getByLabel('Add a task for today').fill('Backup me')
    await page.getByLabel('Add a task for today').press('Enter')
    await expect(page.getByText('Backup me')).toBeVisible()

    await goTo(page, await settingsLabel(page), 'Me')
    await openSettingsRow(page, 'Backup and data')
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
    await skipFirstRun(page)
    await expect(page.getByText('Backup me')).toHaveCount(0)

    await goTo(page, await settingsLabel(page), 'Me')
    await openSettingsRow(page, 'Backup and data')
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
    await goTo(page, await settingsLabel(page), 'Me')
    await openSettingsRow(page, 'Backup and data')
    await page.getByLabel('Restore from a backup').setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"app":"daily-tracker","version":1,"tables":{"expenses":[{"id":1}]}}'),
    })
    await expect(page.getByText(/Expenses, entry 1/)).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0) // no import preview for a bad file
  })

  test('the old /health address lands on Trends', async ({ page }) => {
    await page.goto('/health')
    await expect(page).toHaveURL(/\/insights/)
    await expect(page.getByRole('heading', { level: 1, name: 'Trends' })).toBeVisible()
  })
})

test.describe('offline (real service worker)', () => {
  test.use({ serviceWorkers: 'allow' })

  test('installs for offline use: reload and navigate with no network, and writes still save', async ({
    page,
    context,
  }) => {
    await page.goto('/')
    await skipFirstRun(page)
    // A first-install worker activates without claiming open pages, so the next load is controlled.
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
    await page.reload()
    expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true)
    await context.setOffline(true)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.getByRole('button', { name: 'Add a glass' }).click()
    await expect(page.getByRole('progressbar', { name: 'Water today' })).toHaveAttribute(
      'aria-valuenow',
      '1',
    )
    await goTo(page, 'Trends') // lazy-loaded chunk must come from the precache
    await goTo(page, 'Journal')
    await context.setOffline(false)
  })
})

for (const path of [
  '/',
  '/habits',
  '/habits/new',
  '/insights',
  '/insights?view=sleep',
  '/money',
  '/tasks',
  '/journal',
  '/settings',
  '/settings/profile',
  '/settings/appearance',
  '/settings/goals',
  '/settings/data',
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

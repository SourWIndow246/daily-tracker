import { expect, test, type Page } from '@playwright/test'

/**
 * The first-run flow is a dialog on Today; skip it the way a user would, whatever number of steps it
 * has (each step has a Skip button, the last one says "Not now").
 */
async function skipFirstRun(page: Page) {
  const welcome = page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })
  await expect(welcome.or(page.getByRole('button', { name: 'Add a glass' }))).toBeVisible()
  for (let i = 0; i < 8 && (await welcome.isVisible()); i++) {
    await welcome
      .getByRole('button', { name: /^(Skip|Not now)$/ })
      .first()
      .click()
  }
  await expect(welcome).toBeHidden()
}

/** Turns the cycle tracker on in settings (the "Cycle tracker" switch in Me), then reloads. */
async function turnOnCycleTracker(page: Page) {
  await page.goto('/settings/profile')
  const toggle = page.getByRole('switch', { name: 'Cycle tracker' })
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  if ((await toggle.count()) > 0) {
    if ((await toggle.getAttribute('aria-checked')) !== 'true') await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
  } else {
    // Older builds without the switch: write the same setting the switch would.
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('daily-tracker')
          open.onerror = () => reject(open.error)
          open.onsuccess = () => {
            const tx = open.result.transaction('meta', 'readwrite')
            const store = tx.objectStore('meta')
            const get = store.get('settings')
            get.onsuccess = () => {
              const value = { ...(get.result?.value ?? {}), cycleTracking: true }
              store.put({ key: 'settings', value })
            }
            tx.oncomplete = () => {
              open.result.close()
              resolve()
            }
            tx.onerror = () => reject(tx.error)
          }
        }),
    )
  }
}

test('off by default: /cycle explains how to turn it on; on: log a day from Today and see it', async ({
  page,
}) => {
  await page.goto('/')
  await skipFirstRun(page)

  // Off: no Cycle card on Today, and the page is a friendly message rather than a 404.
  await expect(page.getByRole('heading', { name: 'Cycle', exact: true })).toHaveCount(0)
  await page.goto('/cycle')
  await expect(page.getByText('Cycle tracker is off')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Turn it on in Me' })).toBeVisible()

  await turnOnCycleTracker(page)
  await page.goto('/')
  await expect(page.getByText('Log your period to see predictions')).toBeVisible()

  // Log today from the Today card.
  await page.getByRole('button', { name: 'Log today' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Medium' }).click()
  await dialog.getByRole('button', { name: 'Cramps' }).click()
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Cycle day 1')).toBeVisible()
  await expect(page.getByText(/next in ~28 days/)).toBeVisible()

  // The Cycle page shows it on the calendar and in the header.
  await page
    .getByRole('link', { name: /^Cycle/ })
    .filter({ visible: true })
    .first()
    .click()
  await expect(page.getByRole('heading', { level: 1, name: 'Cycle' })).toBeVisible()
  await expect(page.getByText('Day 1 of your cycle')).toBeVisible()
  const today = page.getByRole('button', { name: /today, medium flow, logged, 1 symptom/ })
  await expect(today).toBeVisible()
  await expect(page.getByText(/not medical advice, and not for contraception/)).toBeVisible()

  // Edit it, then delete with Undo.
  await today.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Heavy' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click()
  const heavy = page.getByRole('button', { name: /today, heavy flow, logged/ })
  await expect(heavy).toBeVisible()
  await heavy.click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Delete/ })
    .click()
  await expect(page.getByRole('button', { name: /today, not logged/ })).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: /today, heavy flow, logged/ })).toBeVisible()

  // Survives a reload (IndexedDB).
  await page.reload()
  await expect(page.getByRole('button', { name: /today, heavy flow, logged/ })).toBeVisible()
})

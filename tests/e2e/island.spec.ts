import { expect, test, type Page } from '@playwright/test'

/** A fresh device always opens the welcome dialog on Today; skip it the way a user would. */
async function skipFirstRun(page: Page) {
  const welcome = page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })
  await expect(welcome).toBeVisible()
  for (const name of ['Skip', 'Skip', 'Skip', 'Not now']) {
    await welcome.getByRole('button', { name, exact: true }).click()
  }
  await expect(welcome).toBeHidden()
  await expect(page.getByRole('button', { name: 'Add a glass' })).toBeVisible()
}

async function openToday(page: Page, at: Date) {
  await page.clock.install({ time: at })
  await page.goto('/')
  await skipFirstRun(page)
  return page.getByTestId('date-island')
}

async function drag(page: Page, island: ReturnType<Page['getByTestId']>, dx: number) {
  const box = await island.boundingBox()
  if (!box) throw new Error('island not visible')
  const y = box.y + box.height / 2
  const x = box.x + box.width * 0.3
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx / 2, y, { steps: 6 })
  await page.mouse.move(x + dx, y, { steps: 6 })
}

test.describe('date island', () => {
  test('dragging scrubs the sky and it springs back to now on release', async ({ page }) => {
    const island = await openToday(page, new Date(2026, 10, 20, 12, 0))
    await expect(island).toHaveAttribute('data-phase', 'day')
    const slider = page.getByRole('slider', { name: /sky preview/i })
    await expect(slider).toHaveAttribute('aria-valuetext', '12:00 pm')

    await drag(page, island, ((await island.boundingBox())?.width ?? 300) * 0.6)
    await expect(island).toHaveAttribute('data-scrubbing', 'true')
    await expect(page.getByTestId('island-time')).toBeVisible()
    await expect(island).not.toHaveAttribute('data-phase', 'day')

    await page.mouse.up()
    await expect(island).toHaveAttribute('data-scrubbing', 'false')
    await expect(island).toHaveAttribute('data-phase', 'day')
    await expect(slider).toHaveAttribute('aria-valuetext', '12:00 pm')
  })

  test('a scrub never changes the selected day and the page does not overflow sideways', async ({
    page,
  }) => {
    const island = await openToday(page, new Date(2026, 10, 20, 12, 0))
    const overflow = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
    const before = await overflow()
    await drag(page, island, 200)
    await page.mouse.up()
    await expect(page.getByText('Past day')).toHaveCount(0)
    // Scrubbing and the parallax must not widen the page (anything already there is not the island's).
    expect(await overflow()).toBeLessThanOrEqual(before)
  })

  test('arrow keys preview other times and Escape returns to now', async ({ page }) => {
    await openToday(page, new Date(2026, 10, 20, 12, 0))
    const slider = page.getByRole('slider', { name: /sky preview/i })
    await slider.focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await expect(slider).toHaveAttribute('aria-valuetext', '1:00 pm')
    await page.keyboard.press('Escape')
    await expect(slider).toHaveAttribute('aria-valuetext', '12:00 pm')
  })

  test('tapping at night launches a shooting star', async ({ page }) => {
    const island = await openToday(page, new Date(2026, 10, 20, 23, 0))
    await island.click({ position: { x: 200, y: 90 } })
    await expect(island.locator('.island-shoot')).toHaveCount(1)
    await expect(island.locator('.island-wobble')).toHaveCount(1)
  })
})

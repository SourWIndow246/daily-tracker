import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'

/** Real touches: these regressions only show with a finger, not with clicks. */
async function drag(page: Page, from: [number, number], to: [number, number]) {
  const cdp = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: [number, number]) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: at ? [{ x: at[0], y: at[1] }] : [],
    })
  await send('touchStart', from)
  for (let i = 1; i <= 12; i++) {
    const t = i / 12
    await send('touchMove', [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t])
    await page.waitForTimeout(16)
  }
  await send('touchEnd')
}

async function boxOf(target: Locator) {
  const box = await target.boundingBox()
  if (!box) throw new Error('The element is not on screen')
  return box
}

const task = (page: Page, title: string) => page.getByRole('checkbox', { name: title })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  const welcome = page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })
  for (const name of ['Skip', 'Skip', 'Skip', 'Not now']) {
    await welcome.getByRole('button', { name, exact: true }).click()
  }
  await expect(welcome).toBeHidden()
  const card = page.locator('#card-tasks-today')
  await card.getByRole('button', { name: 'Add task' }).click()
  await card.getByLabel('Add a task for today').fill('Call mom')
  await card.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(task(page, 'Call mom')).toBeVisible()
})

test('swiping a task from its left edge completes it and leaves the day alone', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'touch only')
  const row = page.locator('#card-tasks-today label', { hasText: 'Call mom' })
  await row.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(400)
  const box = await boxOf(row)
  await drag(page, [box.x + 60, box.y + 20], [box.x + 240, box.y + 22])
  await expect(task(page, 'Call mom')).toBeChecked()
  expect(new URL(page.url()).search).toBe('')
})

test('the start of a task name is tappable', async ({ page }) => {
  const row = page.locator('#card-tasks-today label', { hasText: 'Call mom' })
  await row.click({ position: { x: 60, y: 20 } })
  await expect(task(page, 'Call mom')).toBeChecked()
})

test('swiping the page changes the day', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'touch only')
  await page.evaluate(() => window.scrollTo(0, 0))
  const title = await boxOf(page.getByRole('heading', { level: 1 }))
  await drag(page, [title.x + 20, title.y + 10], [title.x + 220, title.y + 14])
  await expect(page).toHaveURL(/\?date=/)
})

test('a ticked task moves to Done, and closing its edit sheet keeps the form until it is gone', async ({
  page,
}) => {
  await page.goto('/tasks')
  await page.getByRole('button', { name: 'Edit Call mom' }).click()
  const sheet = page.locator('.sheet-content')
  await expect(sheet.getByRole('textbox').first()).toBeVisible()
  await page.waitForTimeout(400)
  const heights = page.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const seen: number[] = []
        const t0 = performance.now()
        const step = () => {
          const el = document.querySelector<HTMLElement>('.sheet-content')
          if (el) seen.push(el.offsetHeight)
          if (performance.now() - t0 < 900) requestAnimationFrame(step)
          else resolve(seen)
        }
        step()
      }),
  )
  await sheet.getByRole('button', { name: 'Close' }).click()
  const seen = await heights
  expect(Math.min(...seen)).toBe(Math.max(...seen))
  await expect(sheet).toHaveCount(0)

  await task(page, 'Call mom').click()
  await expect(page.getByRole('region', { name: /^Done/ }).getByText('Call mom')).toBeVisible()
})

test('Today itself, without the welcome over it, has no serious accessibility violations', async ({
  page,
}) => {
  await page.waitForTimeout(500)
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(
    serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`),
  ).toEqual([])
})

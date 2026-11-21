import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const pages = [
  '/',
  '/habits',
  '/habits/new',
  '/insights',
  '/health',
  '/money',
  '/tasks',
  '/journal',
  '/settings',
  '/settings/profile',
  '/settings/appearance',
  '/settings/goals',
  '/settings/data',
]

for (const scheme of ['light', 'dark'] as const) {
  for (const path of pages) {
    test(`${path} has no serious accessibility violations (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForTimeout(400)
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      const serious = results.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      )
      expect(
        serious.map(
          (v) =>
            `${v.id}: ${v.help} -> ${v.nodes
              .map((n) => n.target.join(' '))
              .slice(0, 3)
              .join(' | ')}`,
        ),
      ).toEqual([])
    })
  }
}

test('the app is usable with the keyboard alone', async ({ page }) => {
  await page.goto('/habits') // Today opens the welcome dialog on a fresh device, which traps focus
  await page.keyboard.press('Tab')
  const first = await page.evaluate(() => document.activeElement?.textContent?.trim())
  expect(first).toMatch(/skip to content/i)
  for (let i = 0; i < 6; i++) await page.keyboard.press('Tab')
  const outline = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el) return 'none'
    const s = getComputedStyle(el)
    return `${s.outlineStyle} ${s.outlineWidth} ${s.boxShadow}`
  })
  expect(outline).not.toBe('none 0px none')
})

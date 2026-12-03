import { expect, test, type Page } from '@playwright/test'

async function mockPhone(page: Page, mode: 'available' | 'unavailable' | 'denied') {
  await page.addInitScript((mode) => {
    const shell = window as unknown as {
      androidBridge: { postMessage(): void }
      Capacitor: {
        getPlatform(): string
        isNativePlatform(): boolean
        PluginHeaders: { name: string; methods: { name: string; rtype: string }[] }[]
        nativePromise(plugin: string, method: string): Promise<unknown>
      }
    }
    let enabled = false
    shell.androidBridge = { postMessage() {} }
    shell.Capacitor = {
      getPlatform: () => 'android',
      isNativePlatform: () => true,
      PluginHeaders: [
        {
          name: 'PhoneSteps',
          methods: ['status', 'start', 'stop', 'acknowledge', 'clear'].map((name) => ({
            name,
            rtype: 'promise',
          })),
        },
      ],
      async nativePromise(plugin, method) {
        if (plugin !== 'PhoneSteps') return {}
        if (method === 'status') return { available: mode !== 'unavailable', enabled, pending: {} }
        if (method === 'start') {
          if (mode === 'denied') throw new Error('Allow Physical activity in Android settings.')
          enabled = true
        }
        if (method === 'stop' || method === 'clear') enabled = false
      },
    }
  }, mode)
}

async function openMe(page: Page) {
  await page.goto('/')
  const welcome = page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })
  await expect(welcome.or(page.getByRole('button', { name: 'Add a glass' }))).toBeVisible()
  if (await welcome.isVisible()) {
    for (const name of ['Skip', 'Skip', 'Skip', 'Not now']) {
      await welcome.getByRole('button', { name, exact: true }).click()
    }
    await expect(welcome).toBeHidden()
  }
  await page.getByRole('link', { name: /^(Me|Settings)$/ }).click()
  await expect(page.getByRole('heading', { name: 'Me' })).toBeVisible()
}

test('Android can discover phone tracking and see a zero-step day after opting in', async ({
  page,
}) => {
  await mockPhone(page, 'available')
  await openMe(page)
  await page.getByRole('link', { name: /Goals and units.*Phone steps/ }).click()
  await page.getByRole('button', { name: 'Start counting steps' }).click()
  await expect(page.getByRole('button', { name: 'Stop counting steps' })).toBeEnabled()
  // Client-side navigation keeps the mock bridge alive, like a native session.
  await page.getByRole('link', { name: 'Today', exact: true }).first().click()
  const steps = page.locator('#card-steps-today')
  await expect(steps.getByText('Steps', { exact: true })).toBeVisible()
  await expect(steps.getByText('0', { exact: true })).toBeVisible()
})

test('Android shows a denied permission and leaves tracking off', async ({ page }) => {
  await mockPhone(page, 'denied')
  await openMe(page)
  await page.getByRole('link', { name: /Goals and units/ }).click()
  await page.getByRole('button', { name: 'Start counting steps' }).click()
  await expect(page.getByText('Allow Physical activity in Android settings.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start counting steps' })).toBeEnabled()
})

test('Android presents unavailable step sensor status without a start button', async ({ page }) => {
  await mockPhone(page, 'unavailable')
  await openMe(page)
  await page.getByRole('link', { name: /Goals and units/ }).click()
  const control = page.getByRole('region', { name: 'Phone step tracking' })
  await expect(control.getByText('This phone has no supported step sensor.')).toBeVisible()
  await expect(control.getByRole('button')).toHaveCount(0)
})

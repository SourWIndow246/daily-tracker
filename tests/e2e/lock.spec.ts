import { expect, test, type Page } from '@playwright/test'

const lockScreen = (page: Page) => page.getByRole('dialog', { name: 'Daily is locked' })

async function tap(page: Page, pin: string) {
  const pad = lockScreen(page).getByRole('group', { name: 'PIN pad' })
  for (const d of pin) await pad.getByRole('button', { name: d, exact: true }).click()
}

test('turn the app lock on, reload to see it, get the PIN wrong then right, turn it off', async ({
  page,
}) => {
  await page.goto('/settings/lock')
  await expect(page.getByRole('heading', { level: 1, name: 'App lock' })).toBeVisible()

  // Turn on with a PIN entered twice.
  await page.getByRole('switch', { name: /Lock Daily with a PIN/ }).click()
  const setup = page.getByRole('dialog', { name: 'Set a PIN' })
  await setup.getByLabel('PIN', { exact: true }).fill('2468')
  await setup.getByLabel('Enter it again').fill('2468')
  await setup.getByRole('button', { name: 'Turn on' }).click()
  await expect(setup).toBeHidden()
  await expect(page.getByRole('switch', { name: /Lock Daily with a PIN/ })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  // Still in the app: turning the lock on does not lock you out of the page you are on.
  await expect(lockScreen(page)).toBeHidden()

  // A reload is a fresh open: the lock screen covers everything and no app content is rendered.
  await page.reload()
  await expect(lockScreen(page)).toBeVisible()
  await expect(lockScreen(page).getByText('Your day, in your pocket.')).toBeVisible()
  await expect(page.getByRole('main')).toHaveCount(0)
  await expect(page.getByRole('navigation')).toHaveCount(0)

  // Wrong PIN.
  await tap(page, '1111')
  await expect(lockScreen(page).getByText(/Wrong PIN\. 4 tries left/)).toBeVisible()
  await expect(lockScreen(page)).toBeVisible()

  // Right PIN.
  await tap(page, '2468')
  await expect(lockScreen(page)).toBeHidden()
  await expect(page.getByRole('heading', { level: 1, name: 'App lock' })).toBeVisible()

  // Turn it off (asks for the PIN) and confirm a reload no longer locks.
  await page.getByRole('switch', { name: /Lock Daily with a PIN/ }).click()
  const off = page.getByRole('dialog', { name: 'Turn off app lock' })
  await off.getByLabel('Current PIN').fill('2468')
  await off.getByRole('button', { name: 'Turn off' }).click()
  await expect(off).toBeHidden()
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'App lock' })).toBeVisible()
  await expect(lockScreen(page)).toBeHidden()
})

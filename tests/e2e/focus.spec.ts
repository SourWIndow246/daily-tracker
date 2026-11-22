import { expect, test, type Page } from '@playwright/test'

async function skipFirstRun(page: Page) {
  const welcome = page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })
  await expect(welcome.or(page.getByRole('button', { name: 'Add a glass' }))).toBeVisible()
  if (!(await welcome.isVisible())) return
  for (const name of ['Skip', 'Skip', 'Skip', 'Not now']) {
    await welcome.getByRole('button', { name, exact: true }).click()
  }
  await expect(welcome).toBeHidden()
}

/**
 * Move the persisted timer back in time, as if the phone had slept (or the app been killed) for
 * `minutes`, then reload. The fake clock is not used because it also freezes animation frames,
 * which the enter and exit animations need.
 */
async function sleepFor(page: Page, minutes: number) {
  await page.evaluate((ms) => {
    const key = 'daily.focus.timer.v1'
    const t = JSON.parse(localStorage.getItem(key) ?? 'null')
    t.startedAt -= ms
    if (t.segmentStartedAt !== null) t.segmentStartedAt -= ms
    localStorage.setItem(key, JSON.stringify(t))
  }, minutes * 60_000)
  await page.reload()
}

async function addTask(page: Page, title: string) {
  await page.goto('/tasks')
  await page.getByRole('button', { name: 'Add your first task' }).click()
  await page.getByRole('textbox', { name: 'Task' }).fill(title)
  await page.getByRole('button', { name: 'Add task', exact: true }).click()
  await expect(page.getByText(title)).toBeVisible()
}

test('focus on a task, jump past the end, session is logged and stats show', async ({ page }) => {
  await page.goto('/')
  await skipFirstRun(page)
  await addTask(page, 'Write the quarterly plan')

  await page.getByRole('button', { name: 'Focus on Write the quarterly plan' }).click()
  const view = page.getByRole('dialog', { name: 'Focus timer' })
  await expect(view).toBeVisible()
  await expect(view.getByText('Write the quarterly plan')).toBeVisible()
  await expect(view.getByText('25:00')).toBeVisible()

  // Pause and resume keep the remaining time.
  await view.getByRole('button', { name: 'Pause' }).click()
  await expect(view.getByRole('button', { name: 'Resume' })).toBeVisible()
  await view.getByRole('button', { name: 'Resume' }).click()

  // The phone sleeps for 26 minutes (app killed), then reopens.
  await sleepFor(page, 26)
  const done = page.getByRole('dialog', { name: 'Session finished' })
  await expect(done).toBeVisible()
  await expect(done.getByTestId('focus-finish-headline')).toContainText('25 min focused')
  await done.getByRole('button', { name: 'Done for now' }).click()
  await expect(done).toBeHidden()

  // Stats and the task row now show the time.
  await expect(page.getByTestId('focus-stats')).toContainText('Focused today: 25 min')
  await expect(page.getByText('Focused 25 min')).toBeVisible()
})

test('minimise shows the pill, which reopens the timer; stop logs elapsed minutes', async ({
  page,
}) => {
  await page.goto('/')
  await skipFirstRun(page)
  await page.goto('/tasks')
  await page.getByRole('button', { name: 'Start focus' }).click()
  const view = page.getByRole('dialog', { name: 'Focus timer' })
  await expect(view).toBeVisible()

  await view.getByRole('button', { name: /Minimise/ }).click()
  await expect(view).toBeHidden()
  const pill = page.getByTestId('focus-pill')
  await expect(pill).toBeVisible()
  await sleepFor(page, 7.5)
  await expect(pill).toBeVisible()

  await pill.click()
  await expect(view).toBeVisible()
  await view.getByRole('button', { name: 'Stop and log time' }).click()
  await expect(view).toBeHidden()
  await expect(page.getByTestId('focus-stats')).toContainText('Focused today: 7 min')
})

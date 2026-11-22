import fs from 'node:fs'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { subMonths } from 'date-fns'

// Screenshots for review are only taken when SHOTS=1 (npx playwright test insights --project=mobile).
const SHOTS = process.env.SHOTS === '1'
const SCHEME = process.env.SCHEME === 'dark' ? 'dark' : 'light'
const SHOT_DIR = path.join(import.meta.dirname, '..', '..', 'review-shots', 'insights')

const key = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** The first-run welcome flow is a dialog on Today; skip it the way a user would. */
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
async function seed(page: Page, tables: Record<string, Row[]>, settings: Row) {
  await page.evaluate(
    ({ tables, settings }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('daily-tracker')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const names = [...Object.keys(tables), 'meta']
          const tx = open.result.transaction(names, 'readwrite')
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
          const meta = tx.objectStore('meta')
          const get = meta.get('settings')
          get.onsuccess = () =>
            meta.put({ key: 'settings', value: { ...get.result?.value, ...settings } })
          tx.oncomplete = () => {
            open.result.close()
            resolve()
          }
          tx.onerror = () => reject(tx.error)
        }
      }),
    { tables, settings },
  )
}

function placeholderData() {
  const today = new Date()
  const sleepLogs: Row[] = []
  const moodLogs: Row[] = []
  const waterLogs: Row[] = []
  const workouts: Row[] = []
  const expenses: Row[] = []
  for (let i = 0; i < 45; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i)
    const date = key(d)
    const good = i % 2 === 0
    sleepLogs.push({ date, bedTime: '23:00', wakeTime: '07:00', hours: good ? 8 : 6, quality: 3 })
    moodLogs.push({
      date,
      mood: good ? 5 : 3 - (i % 4 === 1 ? 1 : 0),
      energy: good ? 4 : 2,
      tags: [],
    })
    waterLogs.push({ date, glasses: good ? 8 : 4 })
    if (good) workouts.push({ date, type: 'Walk', minutes: 30, intensity: 2 })
    expenses.push({ date, amount: good ? 12000 : 38590, category: i % 3 === 0 ? 'Food' : 'Travel' })
  }
  const back = (months: number) => key(subMonths(today, months))
  const journal: Row[] = [
    { date: back(1), body: '## A calm Tuesday\n\nWent for a **long walk** and finished the book.' },
    {
      date: back(6),
      body: 'Started a new notebook today. Feeling hopeful about the months ahead.',
    },
    { date: back(12), body: 'One year ago: a quiet day at home with tea and music.' },
  ]
  return { sleepLogs, moodLogs, waterLogs, workouts, expenses, journal }
}

test('what affects what, the monthly recap with its share image, and On this day', async ({
  page,
}) => {
  test.setTimeout(90_000)
  if (SHOTS) await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: SCHEME })
  await page.goto('/')
  await skipFirstRun(page)
  await seed(page, placeholderData(), { name: 'Alex', onboarded: true })
  const shot = async (name: string) => {
    if (!SHOTS) return
    fs.mkdirSync(SHOT_DIR, { recursive: true })
    await page.waitForTimeout(900)
    await page.screenshot({ path: path.join(SHOT_DIR, `${name}-${SCHEME}.png`) })
  }

  // --- What affects what ---
  await page.goto('/insights')
  await expect(page.getByRole('heading', { name: 'What affects what' })).toBeVisible()
  const finding = page.getByRole('button', {
    name: /On days you slept 7 hours or more, your energy was/,
  })
  await expect(finding).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText(/How this is worked out/)).toBeVisible()
  await finding.click()
  await expect(page.getByText('Slept 7 hours or more', { exact: true })).toBeVisible()
  await expect(page.getByText('Slept less than 7 hours', { exact: true })).toBeVisible()
  await page.getByRole('heading', { name: 'What affects what' }).scrollIntoViewIfNeeded()
  await shot('trends-finding')

  // --- The recap ---
  await page.getByRole('button', { name: /^Your \w+/ }).click()
  const recap = page.getByRole('dialog', { name: /^Your \w+/ })
  await expect(recap).toBeVisible()
  await expect(recap.getByText(/days logged/).first()).toBeVisible()
  await shot('recap-1-days')
  await recap.getByRole('button', { name: /Next/ }).click()
  await expect(recap.getByText('2 of', { exact: false })).toBeVisible()
  await shot('recap-2')
  await page.keyboard.press('ArrowRight')
  await shot('recap-3')
  // Jump to the last slide with the progress dots.
  const dots = recap.getByRole('group', { name: 'Slides' }).getByRole('button')
  await dots.last().click()
  await expect(recap.getByRole('button', { name: 'Share image' })).toBeVisible()
  await shot('recap-summary')

  // The image: 1080x1920 PNG with totals only.
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    recap.getByRole('button', { name: 'Save image' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/^daily-\d{4}-\d{2}\.png$/)
  const file = await download.path()
  const bytes = fs.readFileSync(file)
  expect(bytes.subarray(1, 4).toString('ascii')).toBe('PNG')
  expect(bytes.readUInt32BE(16)).toBe(1080)
  expect(bytes.readUInt32BE(20)).toBe(1920)
  if (SHOTS) {
    fs.mkdirSync(SHOT_DIR, { recursive: true })
    fs.copyFileSync(file, path.join(SHOT_DIR, `share-image-${SCHEME}.png`))
  }

  // Escape closes it and we are back on Trends.
  await page.keyboard.press('Escape')
  await expect(recap).toBeHidden()
  await expect(page).toHaveURL(/\/insights/)

  // --- On this day ---
  await page.goto('/')
  await expect(page.getByRole('button', { name: /A month ago/ })).toBeVisible()
  await page.goto('/journal')
  const section = page.getByRole('region', { name: 'On this day' })
  await expect(section).toBeVisible()
  await expect(section.getByRole('button', { name: /A year ago/ })).toBeVisible()
  await expect(section.getByText(/finished the book/)).toHaveCount(0)
  await section.getByRole('button', { name: /A month ago/ }).click()
  await expect(section.getByText(/finished the book/)).toBeVisible()
  await shot('on-this-day')
})

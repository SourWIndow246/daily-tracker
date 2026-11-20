// Drives the real Android app (debug build) inside an emulator and saves device screenshots,
// status bar and keyboard included. Run by .github/workflows/android-ui.yml after `adb install`.
// Uses Playwright's Android support to control the app's WebView (debug builds allow inspection).
//
//   node scripts/android-ui-check.mjs <out-dir>
//
// Data shown is generated placeholder data, never real entries.
import fs from 'node:fs'
import { _android as android } from 'playwright-core'

const PKG = 'com.dailytracker.app'
const out = process.argv[2] ?? 'android-shots'
fs.mkdirSync(out, { recursive: true })
const log = []
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function seedSample() {
  const pad = (n) => String(n).padStart(2, '0')
  const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  let n = 0
  const id = () => `0190a000-0000-7000-8000-${String(++n).padStart(12, '0')}`
  const now = Date.now()
  const base = () => ({
    id: id(),
    userId: null,
    createdAt: now - 70 * 864e5,
    updatedAt: now,
    deletedAt: null,
    dirty: 0,
  })
  let seed = 7
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280
  const rows = {
    habits: [],
    habitLogs: [],
    moodLogs: [],
    sleepLogs: [],
    waterLogs: [],
    expenses: [],
    tasks: [],
    journal: [],
  }
  ;[
    ['Read 20 pages', 'BookOpen', 'teal'],
    ['Meditate', 'Brain', 'violet'],
    ['Walk 8k steps', 'Footprints', 'lime'],
  ].forEach(([name, icon, color], i) =>
    rows.habits.push({
      ...base(),
      name,
      icon,
      color,
      schedule: { kind: 'daily' },
      archived: false,
      order: i,
    }),
  )
  for (let back = 30; back >= 1; back--) {
    const d = new Date()
    d.setDate(d.getDate() - back)
    const date = key(d)
    for (const h of rows.habits)
      if (rnd() < 0.7) rows.habitLogs.push({ ...base(), habitId: h.id, date, done: true })
    const mood = 2 + Math.floor(rnd() * 4)
    rows.moodLogs.push({ ...base(), date, mood, energy: Math.max(1, mood - 1), tags: [] })
    rows.sleepLogs.push({
      ...base(),
      date,
      bedTime: '23:00',
      wakeTime: '07:00',
      hours: 7 + Math.round(rnd() * 15) / 10,
      quality: 4,
    })
    rows.waterLogs.push({ ...base(), date, glasses: 4 + Math.floor(rnd() * 5) })
    if (rnd() < 0.6)
      rows.expenses.push({
        ...base(),
        date,
        amount: (100 + Math.floor(rnd() * 600)) * 100,
        category: 'Food',
      })
  }
  const today = key(new Date())
  rows.tasks.push({ ...base(), title: 'Call the bank', dueDate: today, priority: 2, doneAt: null })
  rows.tasks.push({ ...base(), title: 'Buy groceries', dueDate: today, priority: 3, doneAt: null })
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('daily-tracker')
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result
      const tx = db.transaction([...Object.keys(rows), 'meta'], 'readwrite')
      for (const [t, list] of Object.entries(rows)) for (const r of list) tx.objectStore(t).put(r)
      tx.objectStore('meta').put({
        key: 'settings',
        value: {
          name: 'Alex',
          theme: 'system',
          accent: 'teal',
          weekStartsOn: 1,
          waterGoal: 8,
          sleepGoalHours: 8,
          lastPulledAt: 0,
          onboarded: true,
        },
      })
      tx.oncomplete = () => {
        db.close()
        resolve(true)
      }
      tx.onerror = () => reject(tx.error)
    }
  })
}

// Finding the device can hang when the CI adb server is flaky: give each try a time limit.
let device
for (let attempt = 1; attempt <= 4 && !device; attempt++) {
  log.push(`finding device, attempt ${attempt}`)
  device = await Promise.race([
    android.devices().then((list) => list[0]),
    sleep(45_000).then(() => undefined),
  ]).catch(() => undefined)
  if (!device) await sleep(5000)
}
if (!device) {
  fs.writeFileSync(`${out}/log.txt`, [...log, 'No Android device/emulator found'].join('\n'))
  process.exit(1)
}
log.push('device found')

// Never hang silently: every adb shell call gets a time limit, and a watchdog saves what we have.
const rawShell = device.shell.bind(device)
device.shell = (cmd) =>
  Promise.race([
    rawShell(cmd),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`adb shell timed out: ${cmd}`)), 20_000),
    ),
  ])
setTimeout(() => {
  log.push('WATCHDOG: 22 minutes elapsed, saving results and exiting')
  fs.writeFileSync(`${out}/log.txt`, log.join(String.fromCharCode(10)))
  process.exit(1)
}, 22 * 60_000).unref()
const shot = async (name) => {
  await sleep(1500)
  // The emulator's own System UI sometimes stalls on CI machines; never let its dialog cover a shot.
  await device.shell('am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS').catch(() => {})
  await device.screenshot({ path: `${out}/${name}.png` })
  log.push(`shot ${name}`)
}

async function attach() {
  const webview = await device.webView({ pkg: PKG }, { timeout: 90_000 })
  const page = await webview.page()
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') log.push(`console ${m.type()}: ${m.text()}`)
  })
  page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`))
  page.on('response', (r) => {
    if (r.status() >= 400) log.push(`http ${r.status()}: ${r.url()}`)
  })
  page.on('requestfailed', (r) => log.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`))
  page.on('close', () => log.push('page closed'))
  await page.waitForLoadState('domcontentloaded')
  return page
}

async function launch() {
  await device.shell(`am force-stop ${PKG}`)
  await device.shell(`am start -n ${PKG}/.MainActivity`)
  const page = await attach()
  await sleep(2500)
  return page
}

/** What is on screen: placeholders still showing, and what draws at the top-centre (the "blob"). */
async function diagnose(page, label) {
  try {
    const info = await page.evaluate(() => {
      const describe = (el) =>
        el
          ? `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 120)} id=${el.id} role=${el.getAttribute('role')} aria=${el.getAttribute('aria-label')}`
          : 'none'
      const w = innerWidth
      return {
        url: location.pathname + location.search,
        viewport: `${innerWidth}x${innerHeight} dpr=${devicePixelRatio}`,
        skeletons: document.querySelectorAll(
          '[class*="skeleton"],[class*="animate-pulse"],[aria-busy="true"]',
        ).length,
        topCentre: [8, 20, 32].map((y) => `${y}: ${describe(document.elementFromPoint(w / 2, y))}`),
        safeTop: getComputedStyle(document.documentElement).getPropertyValue(
          '--safe-area-inset-top',
        ),
        envTop: (() => {
          const d = document.createElement('div')
          d.style.cssText = 'position:fixed;top:0;height:env(safe-area-inset-top)'
          document.body.append(d)
          const h = d.getBoundingClientRect().height
          d.remove()
          return h
        })(),
        h1: document.querySelector('h1')?.textContent,
        ua: navigator.userAgent,
      }
    })
    log.push(`diag ${label}: ${JSON.stringify(info)}`)
  } catch (e) {
    log.push(`diag ${label} failed: ${e instanceof Error ? e.message : String(e)}`)
  }
}

let page
/** Runs one step; on failure records it, re-attaches to the app if needed, and carries on. */
async function step(name, fn) {
  try {
    await fn()
  } catch (e) {
    log.push(`STEP FAILED ${name}: ${e instanceof Error ? e.message.split('\n')[0] : String(e)}`)
    process.exitCode = 1
    await device.screenshot({ path: `${out}/fail-${name}.png` }).catch(() => {})
    if (page.isClosed()) {
      log.push('re-attaching to the app webview')
      page = await attach().catch(async () => launch())
      await sleep(2000)
    }
  }
}

const tab = (name) =>
  page
    .getByRole('link', { name: new RegExp(`^${name}(\\s|$)`) })
    .filter({ visible: true })
    .first()
    .click()

try {
  // Suppress "isn't responding" dialogs from the emulator's own system apps (CI machines are slow).
  await device.shell('settings put global hide_error_dialogs 1').catch(() => {})
  await device.shell('cmd uimode night no')
  page = await launch()
  await diagnose(page, 'first-run')
  await shot('00-first-run')

  // The app can reload once right after launch; retry the seed on a fresh page if that happens.
  await step('seed', async () => {
    for (let attempt = 1; ; attempt++) {
      try {
        // Let the start-up reload finish, then talk to the page that is actually showing.
        await sleep(6000)
        if (page.isClosed()) page = await attach()
        await page.evaluate(seedSample)
        break
      } catch (e) {
        if (attempt >= 3) throw e
        log.push(`seed attempt ${attempt} failed, retrying`)
        await sleep(2000)
      }
    }
    await page.reload()
    await sleep(3000)
  })
  await diagnose(page, 'today')
  await shot('01-today')
  await step('scroll', () => page.mouse.wheel(0, 900))
  await shot('02-today-scrolled')

  for (const [name, file] of [
    ['Habits', '03-habits'],
    ['Trends', '04-trends'],
    ['Me', '05-me'],
  ]) {
    await step(`tab-${name}`, async () => {
      await tab(name)
      await sleep(2000)
      await diagnose(page, name)
      await shot(file)
    })
  }
  // Pages reached from Me: open them by address (navigation itself is covered by the web e2e).
  const open = async (path) => {
    await page.goto(new URL(path, page.url()).href)
    await sleep(2000)
  }
  await step('money', async () => {
    await open('/money')
    await shot('06-money')
  })
  await step('journal', async () => {
    await open('/journal')
    await shot('07-journal')
  })

  // Keyboard: type into the journal; the field must stay visible and the tab bar step aside.
  await step('keyboard', async () => {
    await page.getByLabel('Journal entry').first().click()
    await sleep(1200)
    await page.keyboard.type('Testing the keyboard on Android.')
    await shot('08-keyboard-journal')
    await device.shell('input keyevent KEYCODE_BACK') // hide the keyboard
    await sleep(800)
  })

  // Quick add sheet from the centre "+".
  await step('quick-add', async () => {
    await tab('Today')
    await page.getByRole('button', { name: 'Add to today' }).click()
    await shot('09-quick-add')
    await device.shell('input keyevent KEYCODE_BACK')
  })

  // New habit form: Save must be reachable above the tab bar.
  await step('new-habit', async () => {
    await page.goto(new URL('/habits/new', page.url()).href)
    await sleep(1500)
    await page.mouse.wheel(0, 2000)
    await shot('10-new-habit-bottom')
  })

  // Dark mode.
  await step('dark', async () => {
    await device.shell('cmd uimode night yes')
    await sleep(3000) // let the system finish switching to dark mode before starting the app
    page = await launch().catch(async () => {
      log.push('dark launch timed out, retrying once')
      return launch()
    })
    log.push(
      `dark check: ${await page.evaluate(() => `os=${document.documentElement.dataset.osTheme} bg=${getComputedStyle(document.body).backgroundColor}`)}`,
    )
    await shot('11-today-dark')
    await tab('Trends')
    await shot('12-trends-dark')
  })
  await device.shell('cmd uimode night no')
} catch (e) {
  log.push(`FAILED: ${e instanceof Error ? e.stack : String(e)}`)
  await device.screenshot({ path: `${out}/zz-failure.png` }).catch(() => {})
  process.exitCode = 1
} finally {
  // App crashes and WebView errors show up in the system log, not the page.
  const logcat = await device.shell('logcat -d -v time *:W').catch(() => Buffer.from(''))
  fs.writeFileSync(`${out}/logcat.txt`, logcat)
  fs.writeFileSync(`${out}/log.txt`, log.join('\n') + '\n')
  console.log(log.join('\n'))
  await device.close()
}

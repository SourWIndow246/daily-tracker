// Screenshots of the Health Connect settings section and the Steps card, with the Android bridge
// mocked so the web build behaves like the app. Placeholder data only.
//   npm run build && npm run preview -- --port 4204 --strictPort &
//   node scripts/hc-shots.mjs http://localhost:4204 review-shots/hc
import fs from 'node:fs'
import { chromium } from '@playwright/test'

const base = process.argv[2] ?? 'http://localhost:4204'
const out = process.argv[3] ?? 'review-shots/hc'
fs.mkdirSync(out, { recursive: true })

// Capacitor decides it is on Android when window.androidBridge exists; answer its calls here.
function bridge() {
  const day = (n) => {
    const d = new Date()
    d.setDate(d.getDate() - n)
    const p = (x) => String(x).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  }
  const answers = {
    getStatus: { status: 'available', granted: [] },
    requestHealthPermissions: { granted: ['steps', 'sleep', 'weight'], denied: [] },
    readSteps: { days: [0, 1, 2, 3].map((n) => ({ date: day(n), steps: [6420, 9100, 12040, 4300][n] })) },
    readSleep: { sessions: [] },
    readWeight: { records: [] },
  }
  // The app reads window.Capacitor (injected by the Android shell) to know it is native.
  const methods = Object.keys(answers).concat(['openSettings', 'openPlayStore'])
  window.Capacitor = {
    isNativePlatform: () => true,
    getPlatform: () => 'android',
    PluginHeaders: [
      { name: 'HealthConnect', methods: methods.map((name) => ({ name, rtype: 'promise' })) },
    ],
  }
  // The Android shell's native-bridge.js normally supplies these two; answer for the plugin here.
  window.Capacitor.nativePromise = (pluginName, methodName) => {
    if (pluginName !== 'HealthConnect') return Promise.resolve({})
    const data = answers[methodName] ?? {}
    if (methodName === 'requestHealthPermissions') answers.getStatus.granted = ['steps', 'sleep', 'weight']
    return Promise.resolve(data)
  }
  window.Capacitor.nativeCallback = () => {}
  window.androidBridge = { postMessage() {} }
}

const browser = await chromium.launch()
for (const scheme of ['light', 'dark']) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    colorScheme: scheme,
  })
  const page = await ctx.newPage()
  await page.addInitScript(bridge)
  await page.goto(`${base}/settings/healthConnect`)
  const welcome = page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })
  if (await welcome.isVisible({ timeout: 3000 }).catch(() => false)) {
    for (const name of ['Skip', 'Skip', 'Skip', 'Not now']) {
      await welcome.getByRole('button', { name, exact: true }).click()
    }
    await page.goto(`${base}/settings/healthConnect`)
  }
  await page.getByRole('button', { name: 'Connect' }).waitFor()
  await page.screenshot({ path: `${out}/settings-connect-${scheme}.png` })
  await page.getByRole('button', { name: 'Connect' }).click()
  await page.getByTestId('hc-last-synced').waitFor()
  await page.getByRole('status').first().waitFor()
  await page.screenshot({ path: `${out}/settings-connected-${scheme}.png` })
  await page.goto(`${base}/`)
  const intro = page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })
  if (await intro.waitFor({ timeout: 6000 }).then(() => true, () => false)) {
    for (const name of ['Skip', 'Skip', 'Skip', 'Not now']) {
      await intro.getByRole('button', { name, exact: true }).click()
    }
  }
  await page.getByText('6,420').waitFor()
  await page.getByText('6,420').scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollBy(0, 120))
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `${out}/today-steps-${scheme}.png` })
  await ctx.close()
}
await browser.close()

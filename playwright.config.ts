import { defineConfig } from '@playwright/test'

// Uses the installed Edge by default (no Playwright browser download needed).
// Set PW_CHANNEL=bundled to use Playwright's own Chromium, or another channel name (e.g. chrome).
const channelEnv = process.env.PW_CHANNEL ?? 'msedge'
const channel = channelEnv === 'bundled' ? undefined : channelEnv
// PW_PORT lets several checkouts run their e2e suites side by side without testing each other's build.
const port = Number(process.env.PW_PORT ?? 4173)
const baseURL = `http://localhost:${port}`

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  // Many parallel browsers starve animations on a laptop; cap it, and report (not hide) flakes.
  workers: 3,
  retries: 1,
  reporter: 'list',
  use: { baseURL, trace: 'off', channel, serviceWorkers: 'block' },
  projects: [
    {
      name: 'mobile',
      use: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true },
    },
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: `npm run preview -- --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: true,
  },
})

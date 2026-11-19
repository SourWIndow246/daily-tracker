import { defineConfig } from '@playwright/test'

// Uses the installed Edge by default (no Playwright browser download needed).
// Set PW_CHANNEL=bundled to use Playwright's own Chromium, or another channel name (e.g. chrome).
const channelEnv = process.env.PW_CHANNEL ?? 'msedge'
const channel = channelEnv === 'bundled' ? undefined : channelEnv

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  // Many parallel browsers starve animations on a laptop; cap it, and report (not hide) flakes.
  workers: 3,
  retries: 1,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173', trace: 'off', channel, serviceWorkers: 'block' },
  projects: [
    {
      name: 'mobile',
      use: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true },
    },
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
  },
})

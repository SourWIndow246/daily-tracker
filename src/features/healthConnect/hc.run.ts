/**
 * Real wiring of the Health Connect sync (plugin, database, clock, settings). Loaded lazily, and only
 * inside the Android app, so none of it reaches the web bundle's startup path.
 */
import { todayKey } from '@/core/dates'
import { isNative } from '@/core/platform'
import { getSettings, setSettings } from '@/core/settings'
import { runSync, type SyncOptions, type SyncOutcome } from './hc.sync'
import type { HealthConnectSettings } from './hc.types'

export async function loadHealthConnect(): Promise<HealthConnectSettings> {
  return (await getSettings()).healthConnect
}

/** Merge into the saved Health Connect settings (the whole object is stored together). */
export async function saveHealthConnect(patch: Partial<HealthConnectSettings>): Promise<void> {
  const current = await loadHealthConnect()
  await setSettings({ healthConnect: { ...current, ...patch } })
}

/** One sync with the real plugin and database. */
export async function syncHealthConnect(opts?: SyncOptions): Promise<SyncOutcome> {
  const [{ HealthConnect }, { createRepoStore }] = await Promise.all([
    import('./hc.plugin'),
    import('./hc.store'),
  ])
  return runSync(
    {
      plugin: HealthConnect,
      store: createRepoStore(),
      load: loadHealthConnect,
      save: saveHealthConnect,
      now: Date.now,
      today: todayKey,
    },
    opts,
  )
}

/**
 * Start and resume hook: does nothing (and loads nothing) unless this is the Android app and Health
 * Connect is connected; the 15 minute throttle lives in the sync itself.
 */
export async function syncIfConnected(): Promise<void> {
  if (!isNative()) return
  if (!(await loadHealthConnect()).enabled) return
  await syncHealthConnect()
}

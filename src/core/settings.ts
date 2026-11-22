import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { DEFAULT_REMINDERS, migrateReminders } from './reminders'
import { settingsSchema } from './schema'
import type { HealthConnectSettings, Settings, TodayCards } from './types'

const KEY = 'settings'

/** Everything on Today in registry order, except the spend card (reachable from + and Me). */
export const DEFAULT_TODAY_CARDS: TodayCards = { order: [], hidden: ['money-spend-today'] }

/** Health Connect starts disconnected, with all three kinds of data ready to switch on. */
export const DEFAULT_HEALTH_CONNECT: HealthConnectSettings = {
  enabled: false,
  steps: true,
  sleep: true,
  weight: true,
  lastSyncAt: null,
}

export const DEFAULT_SETTINGS: Settings = {
  name: '',
  theme: 'system',
  accent: 'teal',
  weekStartsOn: 1,
  waterGoal: 8,
  sleepGoalHours: 8,
  weightUnit: 'kg',
  goalWeightKg: null,
  lastPulledAt: 0,
  reminders: DEFAULT_REMINDERS,
  medicineReminders: true,
  skipIfLogged: true,
  onboarded: false,
  habitsCollapsed: false,
  todayCards: DEFAULT_TODAY_CARDS,
  gender: null,
  cycleTracking: null,
  weatherLocation: null,
  appLock: null,
  focus: { minutes: 25, breakMinutes: 5 },
  stepsGoal: 10_000,
  healthConnect: DEFAULT_HEALTH_CONNECT,
}

/** Whether the cycle tracker is shown: an explicit choice wins, otherwise on for women. */
export function cycleTrackerOn(s: Pick<Settings, 'gender' | 'cycleTracking'>): boolean {
  return s.cycleTracking ?? s.gender === 'female'
}

async function readStored(): Promise<Partial<Settings>> {
  const row = await db.meta.get(KEY)
  const parsed = settingsSchema.safeParse(row?.value)
  if (!parsed.success) return {}
  const { reminders } = parsed.data
  return reminders ? { ...parsed.data, reminders: migrateReminders(reminders) } : parsed.data
}

/** Non-hook read, for the sync engine and exports. */
export async function getSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await readStored()) }
}

/** Merge a validated patch into the stored settings. Lives in `meta`, never in the synced tables. */
export async function setSettings(patch: Partial<Settings>): Promise<void> {
  const clean = settingsSchema.parse(patch)
  await db.transaction('rw', db.meta, async () => {
    const current = await readStored()
    await db.meta.put({ key: KEY, value: { ...current, ...clean } })
  })
}

/** Settings with defaults applied, plus whether the stored value has loaded yet. */
export function useSettingsStatus(): { settings: Settings; ready: boolean } {
  const stored = useLiveQuery(() => readStored(), [])
  return useMemo(
    () => ({ settings: { ...DEFAULT_SETTINGS, ...stored }, ready: stored !== undefined }),
    [stored],
  )
}

/** Settings with defaults applied; returns defaults until the stored value has loaded. */
export function useSettings(): Settings {
  return useSettingsStatus().settings
}

const inrWhole = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})
const inrPaise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

/** Minor units (paise) to a display string: "₹1,250" when whole, "₹12.50" otherwise. */
export function formatMoney(minor: number): string {
  return (Number.isInteger(minor / 100) ? inrWhole : inrPaise).format(minor / 100)
}

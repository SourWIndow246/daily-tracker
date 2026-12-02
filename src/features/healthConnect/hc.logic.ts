/**
 * Pure rules for the Health Connect sync: how plugin data becomes Daily Tracker rows, what must not
 * be written (manual entries, duplicates), and when a sync is due. No I/O, so every rule is tested.
 */
import { addDays, toKey } from '@/core/dates'
import type { DateKey } from '@/core/types'
import type {
  ExistingSleep,
  ExistingStep,
  ExistingWeight,
  HcRange,
  HcSleepSession,
  HcStepDay,
  HcWeightRecord,
  SleepLogDraft,
  StepLogDraft,
  WeightLogDraft,
} from './hc.types'

/** At most one automatic sync per this long (start and resume). "Sync now" ignores it. */
export const SYNC_THROTTLE_MS = 15 * 60_000
/** First connect imports this many days (today included): Health Connect only lends 30 days anyway. */
export const FIRST_IMPORT_DAYS = 30
/** Later syncs re-read this many days before the last one, to catch data a watch delivered late. */
export const OVERLAP_DAYS = 2
/** Health Connect has no sleep quality, so imported nights start at the middle of the scale. */
export const DEFAULT_SLEEP_QUALITY = 3
/** Shorter "sleep" than this is a nap or noise, not the night. */
export const MIN_SLEEP_MS = 30 * 60_000
/** More steps than this in a day is a bad reading, not a person. */
const MAX_DAILY_STEPS = 200_000

const pad = (n: number): string => String(n).padStart(2, '0')

/** Whether an automatic sync is due. A clock that moved backwards counts as due. */
export function shouldSync(opts: {
  now: number
  lastSyncAt: number | null
  force?: boolean
  throttleMs?: number
}): boolean {
  if (opts.force) return true
  const { now, lastSyncAt, throttleMs = SYNC_THROTTLE_MS } = opts
  if (lastSyncAt === null) return true
  if (now < lastSyncAt) return true
  return now - lastSyncAt >= throttleMs
}

/**
 * Days to read: the last 30 on the first sync (or when `full`), then from a couple of days before
 * the previous sync, never further back than 30 days.
 */
export function syncWindow(lastSyncAt: number | null, today: DateKey, full = false): HcRange {
  const earliest = addDays(today, -(FIRST_IMPORT_DAYS - 1))
  if (full || lastSyncAt === null) return { startDate: earliest, endDate: today }
  const from = addDays(toKey(new Date(lastSyncAt)), -OVERLAP_DAYS)
  return { startDate: from < earliest ? earliest : from > today ? today : from, endDate: today }
}

/** Local date and 'HH:mm' of an instant, as seen at a recorded UTC offset (no time zone needed). */
export function localParts(ms: number, offsetSec: number): { date: DateKey; time: string } {
  const d = new Date(ms + offsetSec * 1000)
  return {
    date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
  }
}

/** One row per day with steps; days with none (or nonsense) are skipped. */
export function mapSteps(days: readonly HcStepDay[]): StepLogDraft[] {
  const byDate = new Map<DateKey, number>()
  for (const d of days) {
    const steps = Math.round(d.steps)
    if (!Number.isFinite(steps) || steps < 1 || steps > MAX_DAILY_STEPS) continue
    byDate.set(d.date, steps)
  }
  return [...byDate]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([date, steps]) => ({ date, steps, source: 'health-connect' as const }))
}

/**
 * One night per wake-up day: the longest session that ends on that day (time asleep, so awake
 * stages inside it do not count). Sessions ending outside `range` are ignored.
 */
export function mapSleep(sessions: readonly HcSleepSession[], range: HcRange): SleepLogDraft[] {
  const best = new Map<DateKey, { asleepMs: number; draft: SleepLogDraft }>()
  for (const s of sessions) {
    const span = s.endMs - s.startMs
    const asleepMs = span - Math.max(0, s.awakeMs)
    if (!Number.isFinite(asleepMs) || span <= 0 || asleepMs < MIN_SLEEP_MS) continue
    const wake = localParts(s.endMs, s.endOffsetSec)
    if (wake.date < range.startDate || wake.date > range.endDate) continue
    const prior = best.get(wake.date)
    if (prior && prior.asleepMs >= asleepMs) continue
    const bed = localParts(s.startMs, s.startOffsetSec)
    best.set(wake.date, {
      asleepMs,
      draft: {
        date: wake.date,
        bedTime: bed.time,
        wakeTime: wake.time,
        hours: Math.min(24, Math.round((asleepMs / 3_600_000) * 100) / 100),
        quality: DEFAULT_SLEEP_QUALITY,
        source: 'health-connect',
      },
    })
  }
  return [...best.values()].map((b) => b.draft).sort((a, b) => (a.date < b.date ? -1 : 1))
}

const kg2 = (kg: number): number => Math.round(kg * 100) / 100

/** Weigh-ins in kg to two decimals, with exact repeats within the batch dropped. */
export function mapWeights(records: readonly HcWeightRecord[]): WeightLogDraft[] {
  const seen = new Set<string>()
  const out: WeightLogDraft[] = []
  for (const r of records) {
    const weightKg = kg2(r.kg)
    if (!Number.isFinite(weightKg) || weightKg < 1 || weightKg > 1000) continue
    const { date, time } = localParts(r.timeMs, r.offsetSec)
    const key = `${date}|${time}|${weightKg}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ date, time, weightKg, source: 'health-connect' })
  }
  return out.sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1))
}

/** A row with no source predates the field, so it was typed in: treat it as manual. */
const isImported = (source: string | undefined): boolean => source === 'health-connect'

/** Steps to write: new days, and days whose count changed since a previous import. Never manual days. */
export function planSteps(
  drafts: readonly StepLogDraft[],
  existing: ReadonlyMap<DateKey, ExistingStep>,
): StepLogDraft[] {
  return drafts.filter((d) => {
    const row = existing.get(d.date)
    if (!row) return true
    if (row.source === 'phone-sensor') return d.steps > row.steps
    return isImported(row.source) && row.steps !== d.steps
  })
}

/** Nights to write: new days, and imported nights that changed. Never a night you logged yourself. */
export function planSleep(
  drafts: readonly SleepLogDraft[],
  existing: ReadonlyMap<DateKey, ExistingSleep>,
): SleepLogDraft[] {
  return drafts.filter((d) => {
    const row = existing.get(d.date)
    if (!row) return true
    if (!isImported(row.source)) return false
    return row.bedTime !== d.bedTime || row.wakeTime !== d.wakeTime || row.hours !== d.hours
  })
}

const weightKey = (date: string, time: string | undefined, kg: number): string =>
  `${date}|${time ?? ''}|${kg2(kg)}`

/** Weigh-ins to add: those whose date, time and value are not already stored. */
export function planWeights(
  drafts: readonly WeightLogDraft[],
  existing: readonly ExistingWeight[],
): WeightLogDraft[] {
  const have = new Set(existing.map((w) => weightKey(w.date, w.time, w.weightKg)))
  return drafts.filter((d) => {
    const key = weightKey(d.date, d.time, d.weightKg)
    if (have.has(key)) return false
    have.add(key)
    return true
  })
}

/** "Just now", "12 min ago", "3 h ago", "Yesterday", or the date. */
export function formatSyncedAt(now: number, at: number | null): string {
  if (at === null) return 'Not synced yet'
  const min = Math.floor((now - at) / 60_000)
  if (min < 1) return 'Just now'
  if (min < 60) return `${min} min ago`
  const hours = Math.floor(min / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(
    (Date.parse(toKey(new Date(now))) - Date.parse(toKey(new Date(at)))) / 864e5,
  )
  if (days === 1) return 'Yesterday'
  return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

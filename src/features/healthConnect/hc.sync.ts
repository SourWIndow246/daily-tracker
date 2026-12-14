/**
 * The Health Connect sync, with every outside thing passed in (the plugin, the database, the
 * clock), so the rules around it can be tested without a phone. `hc.run.ts` wires the real ones.
 */
import type { DateKey } from '@/core/types'
import {
  mapSleep,
  mapSteps,
  mapWeights,
  planSleep,
  planSteps,
  planWeights,
  shouldSync,
  syncWindow,
} from './hc.logic'
import {
  HC_TYPES,
  type ExistingSleep,
  type ExistingStep,
  type ExistingWeight,
  type HcAvailability,
  type HcRange,
  type HcType,
  type HealthConnectPlugin,
  type HealthConnectSettings,
  type SleepLogDraft,
  type StepLogDraft,
  type WeightLogDraft,
} from './hc.types'

/** Reads what is already stored in a date range, and writes the rows the sync decided on. */
export interface HcStore {
  stepsIn(range: HcRange): Promise<Map<DateKey, ExistingStep>>
  sleepIn(range: HcRange): Promise<Map<DateKey, ExistingSleep>>
  weightsIn(range: HcRange): Promise<ExistingWeight[]>
  writeSteps(rows: StepLogDraft[]): Promise<void>
  writeSleep(rows: SleepLogDraft[]): Promise<void>
  writeWeights(rows: WeightLogDraft[]): Promise<void>
}

export interface SyncDeps {
  plugin: Pick<HealthConnectPlugin, 'getStatus' | 'readSteps' | 'readSleep' | 'readWeight'>
  store: HcStore
  /** The saved device settings for Health Connect. */
  load: () => Promise<HealthConnectSettings>
  /** Merge into the saved settings. */
  save: (patch: Partial<HealthConnectSettings>) => Promise<void>
  now: () => number
  today: () => DateKey
}

export interface SyncOptions {
  /** Skip the 15 minute throttle ("Sync now", first connect). */
  force?: boolean
  /** Read the full 30 days for these types, whatever the last sync time says. */
  full?: readonly HcType[]
}

export type SyncState =
  /** Everything asked for was read and stored. */
  | 'synced'
  /** Connected, but a sync ran recently. */
  | 'skipped'
  /** Not connected, or no type switched on. */
  | 'off'
  /** Health Connect is missing, too old or not supported here. */
  | 'unavailable'
  /** Health Connect is there but none of the switched-on types is allowed. */
  | 'no-access'
  /** At least one type failed; see `failed`. */
  | 'error'

export interface SyncOutcome {
  state: SyncState
  availability?: HcAvailability
  /** Rows written, per type. */
  written: Record<HcType, number>
  /** Switched-on types that Health Connect has not allowed (they are skipped). */
  missing: HcType[]
  failed: HcType[]
}

const outcome = (state: SyncState, extra: Partial<SyncOutcome> = {}): SyncOutcome => ({
  state,
  written: { steps: 0, sleep: 0, weight: 0 },
  missing: [],
  failed: [],
  ...extra,
})

/**
 * Only one sync runs at a time; a second request while one runs gets the same answer. The
 * exception is a request with `full` types (Connect, or switching a type back on): the running
 * sync may not cover them, so one follow-up run is queued with the union of every requested full
 * type, and that request gets the follow-up's answer.
 */
let inflight: Promise<SyncOutcome> | null = null
let queued: { full: Set<HcType>; promise: Promise<SyncOutcome> } | null = null

function start(deps: SyncDeps, opts: SyncOptions): Promise<SyncOutcome> {
  const run = doSync(deps, opts).finally(() => {
    if (inflight === run) inflight = null
  })
  inflight = run
  return run
}

export function runSync(deps: SyncDeps, opts: SyncOptions = {}): Promise<SyncOutcome> {
  if (queued) {
    for (const t of opts.full ?? []) queued.full.add(t)
    return queued.promise
  }
  if (!inflight) return start(deps, opts)
  if (!opts.full?.length) return inflight
  const full = new Set<HcType>(opts.full)
  const promise = inflight
    .catch(() => undefined)
    .then(() => {
      queued = null
      // Forced: the run before it just moved lastSyncAt, which would make this one a no-op.
      return start(deps, { force: true, full: [...full] })
    })
  queued = { full, promise }
  return promise
}

async function doSync(deps: SyncDeps, opts: SyncOptions): Promise<SyncOutcome> {
  const hc = await deps.load()
  const wanted = HC_TYPES.filter((t) => hc[t])
  if (!hc.enabled || wanted.length === 0) return outcome('off')
  const now = deps.now()
  if (!shouldSync({ now, lastSyncAt: hc.lastSyncAt, ...(opts.force ? { force: true } : {}) })) {
    return outcome('skipped')
  }

  let status
  try {
    status = await deps.plugin.getStatus()
  } catch {
    return outcome('error', { failed: wanted })
  }
  if (status.status !== 'available') {
    return outcome('unavailable', { availability: status.status })
  }
  const types = wanted.filter((t) => status.granted.includes(t))
  const missing = wanted.filter((t) => !types.includes(t))
  if (types.length === 0) return outcome('no-access', { missing })

  const today = deps.today()
  const written = { steps: 0, sleep: 0, weight: 0 }
  const failed: HcType[] = []
  // One type after another: Health Connect rate limits bursts, and a failure stays contained.
  for (const type of types) {
    const range = syncWindow(hc.lastSyncAt, today, opts.full?.includes(type) ?? false)
    try {
      written[type] = await syncType(deps, type, range)
    } catch {
      failed.push(type)
    }
  }
  // lastSyncAt only moves when everything read worked, so a failed type is retried from the same day.
  if (failed.length === 0) await deps.save({ lastSyncAt: now })
  return outcome(failed.length === 0 ? 'synced' : 'error', { written, missing, failed })
}

async function syncType(deps: SyncDeps, type: HcType, range: HcRange): Promise<number> {
  const { plugin, store } = deps
  if (type === 'steps') {
    const drafts = mapSteps((await plugin.readSteps(range)).days)
    const rows = planSteps(drafts, await store.stepsIn(range))
    if (rows.length > 0) await store.writeSteps(rows)
    return rows.length
  }
  if (type === 'sleep') {
    const drafts = mapSleep((await plugin.readSleep(range)).sessions, range)
    const rows = planSleep(drafts, await store.sleepIn(range))
    if (rows.length > 0) await store.writeSleep(rows)
    return rows.length
  }
  const drafts = mapWeights((await plugin.readWeight(range)).records).filter(
    (w) => w.date >= range.startDate && w.date <= range.endDate,
  )
  const rows = planWeights(drafts, await store.weightsIn(range))
  if (rows.length > 0) await store.writeWeights(rows)
  return rows.length
}

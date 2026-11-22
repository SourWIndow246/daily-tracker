/**
 * Types for the Health Connect sync. Two groups:
 *  - what the native plugin returns (plain numbers and strings, see HealthConnectReader.kt), and
 *  - the rows we write, as local shapes. Stage 1 keeps these local; once the data foundation is
 *    merged they are replaced by the core row types (`NewRow<'stepLogs'>` and friends).
 */
import type { DateKey } from '@/core/types'

/** The three kinds of data we read. Names match the plugin's `types` argument. */
export type HcType = 'steps' | 'sleep' | 'weight'
export const HC_TYPES: readonly HcType[] = ['steps', 'sleep', 'weight']

/** `update-required` covers "not installed" and "too old": both are fixed from Google Play. */
export type HcAvailability = 'available' | 'update-required' | 'unsupported'

export interface HcStatus {
  status: HcAvailability
  /** Types the person has already allowed in Health Connect. */
  granted: HcType[]
}

export interface HcPermissionResult {
  granted: HcType[]
  denied: HcType[]
}

// ---- Plugin payloads ----

export interface HcStepDay {
  /** Local calendar day, 'YYYY-MM-DD'. */
  date: DateKey
  steps: number
}

export interface HcSleepSession {
  startMs: number
  endMs: number
  /** UTC offset the session was recorded in, in seconds (local time = UTC + offset). */
  startOffsetSec: number
  endOffsetSec: number
  /** Time inside the session spent awake or out of bed; 0 when the source gave no stages. */
  awakeMs: number
}

export interface HcWeightRecord {
  timeMs: number
  offsetSec: number
  kg: number
}

export interface HcRange {
  startDate: DateKey
  endDate: DateKey
}

/** The native plugin, as the web layer sees it. */
export interface HealthConnectPlugin {
  getStatus(): Promise<HcStatus>
  requestPermissions(opts: { types: HcType[] }): Promise<HcPermissionResult>
  readSteps(range: HcRange): Promise<{ days: HcStepDay[] }>
  readSleep(range: HcRange): Promise<{ sessions: HcSleepSession[] }>
  readWeight(range: HcRange): Promise<{ records: HcWeightRecord[] }>
  openSettings(): Promise<void>
  openPlayStore(): Promise<void>
}

// ---- Rows we write ----

export type StepSource = 'manual' | 'health-connect'
export type SleepSource = 'manual' | 'health-connect'
export type WeightSource = 'manual' | 'import' | 'health-connect'

export interface StepLogDraft {
  date: DateKey
  steps: number
  source: StepSource
}

export interface SleepLogDraft {
  /** The day you woke up. */
  date: DateKey
  bedTime: string
  wakeTime: string
  hours: number
  quality: 1 | 2 | 3 | 4 | 5
  source: SleepSource
}

export interface WeightLogDraft {
  date: DateKey
  time: string
  weightKg: number
  source: WeightSource
}

/** What the sync reads from the database before deciding what to write. */
export interface ExistingStep {
  steps: number
  source?: StepSource | undefined
}
export interface ExistingSleep {
  bedTime: string
  wakeTime: string
  hours: number
  source?: SleepSource | undefined
}
export interface ExistingWeight {
  date: DateKey
  time?: string | undefined
  weightKg: number
}

/** Device-local settings (never exported or synced); the type lives with the other settings. */
export type { HealthConnectSettings } from '@/core/types'

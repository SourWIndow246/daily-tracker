/**
 * Android home-screen widget: keeps the native side in step with the app (Android only).
 *
 * The widget cannot read IndexedDB, so the app pushes a small snapshot of today (due habits, water,
 * spent, medicines, steps, focus minutes) to the local `WidgetBridge` plugin, and the widget queues its taps natively for the app to apply
 * through the normal data layer. The flow, per run of `sync()`:
 *
 *   1. getPendingActions()      taps made on the widget since the last run (not cleared yet)
 *   2. apply each one           once only: its id is recorded in the same Dexie transaction
 *   3. build today's snapshot   from the database, which now includes those taps
 *   4. setSnapshot({json, ack}) native stores it and drops the acked taps in one write
 *
 * Until step 4 the widget redraws from the old snapshot plus the queued taps, so it is right at
 * every moment, and a crash anywhere only means the same taps are offered again and skipped.
 *
 * Snapshot v2 only adds fields to v1 (spent, meds, steps, focus); the native side reads both. Only
 * habits and water can be changed from a widget: the other sections are read-only.
 */
import { liveQuery } from 'dexie'
import { z } from 'zod'
import { db } from '@/core/db'
import { addDays, toKey, weekRange } from '@/core/dates'
import { isNative } from '@/core/platform'
import { formatMoney, getSettings } from '@/core/settings'
import type {
  DateKey,
  Expense,
  FocusSession,
  Habit,
  HabitLog,
  MedLog,
  Medication,
} from '@/core/types'
import { getGlasses, setGlasses } from '@/features/health/water.actions'
import { setHabitDone } from '@/features/habits/habits.data'
import { selectDueHabits } from '@/features/habits/habits.due'
import type { PauseSpan } from '@/features/habits/habits.rest'
import { dosesFor, medTitle } from '@/features/meds/meds.logic'

// ---- Snapshot -----------------------------------------------------------------------------------

export interface WidgetSnapshot {
  v: 2
  date: DateKey
  habits: { id: string; name: string; done: boolean }[]
  water: { glasses: number; goal: number }
  /** What was spent today: minor units (paise) and the same figure as the app shows it ("₹1,250"). */
  spent: { minor: number; text: string }
  /** Every medicine dose due today, earliest first, with whether it was taken. */
  meds: { name: string; time: string; taken: boolean }[]
  steps: { count: number; goal: number }
  focus: { minutes: number }
}

export interface SnapshotInput {
  date: DateKey
  habits: readonly Habit[]
  /** Habit logs covering at least the week of `date`. */
  logs: readonly HabitLog[]
  glasses: number
  waterGoal: number
  weekStartsOn: 0 | 1
  /** Pauses: a paused day lists no habits (as on Today). */
  pauses?: readonly PauseSpan[]
  /** Rows of any date: only live ones dated `date` count. All of these default to "nothing". */
  expenses?: readonly Expense[]
  medications?: readonly Medication[]
  medLogs?: readonly MedLog[]
  steps?: number
  stepsGoal?: number
  focusSessions?: readonly FocusSession[]
}

/** Today's due habits (the same rule as the Today list) with their done state, plus the read-only figures. */
export function buildSnapshot(input: SnapshotInput): WidgetSnapshot {
  const { date, logs } = input
  const live = [...input.habits]
    .filter((h) => h.deletedAt === null)
    .sort((a, b) => a.order - b.order)
  const due = selectDueHabits(live, logs, date, input.weekStartsOn, input.pauses ?? [])
  const spent = (input.expenses ?? [])
    .filter((e) => e.deletedAt === null && e.date === date)
    .reduce((sum, e) => sum + e.amount, 0)
  const meds = [...(input.medications ?? [])]
    .filter((m) => m.deletedAt === null)
    .sort((a, b) => a.order - b.order)
  const medLogs = (input.medLogs ?? []).filter((l) => l.deletedAt === null)
  const focus = (input.focusSessions ?? [])
    .filter((f) => f.deletedAt === null && f.date === date)
    .reduce((sum, f) => sum + Math.max(0, f.minutes), 0)
  return {
    v: 2,
    date,
    habits: due.map((h) => ({
      id: h.id,
      name: h.name, // the full name: the widget wraps it, never shortens it
      done: logs.some(
        (l) => l.habitId === h.id && l.date === date && l.done && l.deletedAt === null,
      ),
    })),
    water: { glasses: Math.max(0, input.glasses), goal: input.waterGoal },
    spent: { minor: spent, text: formatMoney(spent) },
    // Only today's doses matter, so "overdue" (which needs the clock) is not asked for.
    meds: dosesFor(meds, medLogs, date, date, 0).map((d) => ({
      name: medTitle(d.med),
      time: d.time,
      taken: d.taken,
    })),
    steps: { count: Math.max(0, Math.round(input.steps ?? 0)), goal: input.stepsGoal ?? 0 },
    focus: { minutes: Math.round(focus) },
  }
}

/**
 * Reads what the widget needs from the database. Safe inside a Dexie liveQuery: every query is
 * started before the first await, because Dexie only watches the tables a liveQuery touches
 * synchronously (an await on a non-Dexie promise first would leave it watching nothing). The habit
 * logs are therefore read for the widest week that could contain `date` and trimmed afterwards.
 */
export async function readSnapshot(date: DateKey): Promise<WidgetSnapshot> {
  const live = <T extends { deletedAt: number | null }>(r: T) => r.deletedAt === null
  const [
    settings,
    allLogs,
    habits,
    glasses,
    pauses,
    expenses,
    medications,
    medLogs,
    stepRows,
    focus,
  ] = await Promise.all([
    getSettings(),
    db.habitLogs
      .where('date')
      .between(addDays(date, -6), addDays(date, 6), true, true)
      .filter(live)
      .toArray(),
    db.habits.filter(live).toArray(),
    getGlasses(date),
    db.pauses.filter(live).toArray(),
    db.expenses.where('date').equals(date).filter(live).toArray(),
    db.medications.filter(live).toArray(),
    db.medLogs.where('date').equals(date).filter(live).toArray(),
    db.stepLogs.where('date').equals(date).filter(live).toArray(),
    db.focusSessions.where('date').equals(date).filter(live).toArray(),
  ])
  const { from, to } = weekRange(date, settings.weekStartsOn)
  return buildSnapshot({
    date,
    habits,
    logs: allLogs.filter((l) => l.date >= from && l.date <= to),
    glasses,
    waterGoal: settings.waterGoal,
    weekStartsOn: settings.weekStartsOn,
    pauses,
    expenses,
    medications,
    medLogs,
    steps: stepRows[0]?.steps ?? 0,
    stepsGoal: settings.stepsGoal,
    focusSessions: focus,
  })
}

// ---- Actions from the widget ---------------------------------------------------------------------

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const actionSchema = z.discriminatedUnion('type', [
  z.object({
    id: z.string().min(1),
    ts: z.number(),
    type: z.literal('toggleHabit'),
    habitId: z.string().min(1),
    date: dateKey,
    done: z.boolean(),
  }),
  z.object({
    id: z.string().min(1),
    ts: z.number(),
    type: z.literal('addWater'),
    date: dateKey,
    delta: z.number().int().min(1).max(50),
  }),
])
export type WidgetAction = z.infer<typeof actionSchema>

/** Ids of actions already applied, kept in `meta` (device-local, never synced). */
const APPLIED_KEY = 'widgetApplied'
const APPLIED_KEEP = 500

async function readApplied(): Promise<string[]> {
  const row = await db.meta.get(APPLIED_KEY)
  return Array.isArray(row?.value)
    ? (row.value as unknown[]).filter((v) => typeof v === 'string')
    : []
}

/**
 * Applies one widget tap through the normal data layer (repo writes, so it syncs), at most once:
 * the write and the "applied" record share one transaction, so they happen together or not at all.
 * Returns false if it had been applied before.
 */
export async function applyAction(action: WidgetAction): Promise<boolean> {
  return db.transaction('rw', [db.habits, db.habitLogs, db.waterLogs, db.meta], async () => {
    const applied = await readApplied()
    if (applied.includes(action.id)) return false
    if (action.type === 'toggleHabit') {
      const habit = await db.habits.get(action.habitId)
      // A habit deleted or archived since the widget was drawn is simply skipped.
      if (habit && habit.deletedAt === null && !habit.archived) {
        const logs = await db.habitLogs
          .where('[habitId+date]')
          .equals([action.habitId, action.date])
          .filter((l) => l.deletedAt === null)
          .toArray()
        await setHabitDone(action.habitId, action.date, action.done, logs)
      }
    } else {
      await setGlasses(action.date, (await getGlasses(action.date)) + action.delta)
    }
    await db.meta.put({ key: APPLIED_KEY, value: [...applied, action.id].slice(-APPLIED_KEEP) })
    return true
  })
}

// ---- Controller -----------------------------------------------------------------------------------

export interface WidgetBridge {
  setSnapshot(options: { json: string; ack?: string[] }): Promise<void>
  getPendingActions(): Promise<{ actions: unknown[] }>
  addListener(
    event: 'widgetAction',
    listener: () => void,
  ): Promise<{ remove: () => Promise<void> | void }>
}

export interface WidgetSyncEnv {
  bridge: WidgetBridge
  /** Calls `cb` whenever the app comes back to the foreground; returns the unsubscribe. */
  onResume: (cb: () => void) => Promise<() => void>
  now?: () => Date
}

const DEBOUNCE_MS = 250

/** Milliseconds from `now` to just after the next local midnight. */
export function msUntilNextDay(now: Date): number {
  const next = new Date(now)
  next.setHours(24, 0, 2, 0)
  return next.getTime() - now.getTime()
}

/**
 * Starts keeping the widget current: runs `sync` now, whenever the data it shows changes, when the
 * app resumes, when the widget is tapped while the app is open, and after midnight. Returns a stop
 * function.
 */
export function startWidgetSync(env: WidgetSyncEnv): () => void {
  const { bridge } = env
  const now = env.now ?? (() => new Date())
  const today = (): DateKey => toKey(now())

  let stopped = false
  let chain: Promise<void> = Promise.resolve()
  let lastJson = ''
  let unacked: string[] = []
  let subscribedDate: DateKey | null = null
  let subscription: { unsubscribe: () => void } | null = null
  let debounce: ReturnType<typeof setTimeout> | undefined
  let midnight: ReturnType<typeof setTimeout> | undefined
  const cleanups: Array<() => void> = []

  async function run(force: boolean): Promise<void> {
    if (stopped) return
    const date = today()
    ensureSubscribed(date)

    const { actions } = await bridge.getPendingActions()
    const readable: WidgetAction[] = []
    for (const raw of actions) {
      const result = actionSchema.safeParse(raw)
      if (result.success) readable.push(result.data)
      else {
        // It can never be applied, so it is acked (dropped) rather than kept forever.
        const id = idOf(raw)
        if (id !== null) unacked.push(id)
      }
    }
    readable.sort((a, b) => a.ts - b.ts)
    for (const action of readable) {
      try {
        await applyAction(action)
        unacked.push(action.id)
      } catch {
        // Left in the queue: offered again on the next run.
      }
    }

    const json = JSON.stringify(await readSnapshot(date))
    if (!force && json === lastJson && unacked.length === 0) return
    await bridge.setSnapshot({ json, ack: unacked })
    lastJson = json
    unacked = []
  }

  /** Runs are one at a time, so a push never overtakes the apply before it. */
  function sync(force: boolean): void {
    chain = chain.then(() => run(force)).catch(() => {})
  }

  function scheduleSync(): void {
    clearTimeout(debounce)
    debounce = setTimeout(() => sync(false), DEBOUNCE_MS)
  }

  /** The live query is only a change signal; each run reads a fresh snapshot itself. */
  function ensureSubscribed(date: DateKey): void {
    if (subscribedDate === date) return
    subscription?.unsubscribe()
    subscribedDate = date
    subscription = liveQuery(() => readSnapshot(date)).subscribe({
      next: scheduleSync,
      error: () => {},
    })
  }

  function armMidnight(): void {
    midnight = setTimeout(() => {
      sync(true)
      armMidnight()
    }, msUntilNextDay(now()))
  }

  sync(true)
  armMidnight()
  void bridge
    .addListener('widgetAction', () => sync(false))
    .then((h) => (stopped ? void h.remove() : cleanups.push(() => void h.remove())))
    .catch(() => {})
  void env
    .onResume(() => sync(true))
    .then((off) => (stopped ? off() : cleanups.push(off)))
    .catch(() => {})

  return () => {
    stopped = true
    clearTimeout(debounce)
    clearTimeout(midnight)
    subscription?.unsubscribe()
    for (const off of cleanups) off()
  }
}

function idOf(raw: unknown): string | null {
  const id = (raw as { id?: unknown } | null)?.id
  return typeof id === 'string' && id.length > 0 ? id : null
}

// ---- Native wiring ----------------------------------------------------------------------------------

let bridgePromise: Promise<{ bridge: WidgetBridge }> | undefined

/**
 * The registered plugin; loaded on first use so the web bundle never pulls it in.
 *
 * It is wrapped in an object on purpose. A Capacitor plugin is a Proxy that answers every property,
 * `then` included, so resolving a promise with the bare plugin makes JavaScript call the native
 * method "WidgetBridge.then()", which throws "not implemented" and silently stops the widget sync.
 */
function loadBridge(): Promise<{ bridge: WidgetBridge }> {
  bridgePromise ??= import('@capacitor/core').then(({ registerPlugin }) => ({
    bridge: registerPlugin<WidgetBridge>('WidgetBridge'),
  }))
  return bridgePromise
}

/** Starts the real thing inside the Android app. On the web, or if the plugin is missing, does nothing. */
export async function startNativeWidgetSync(): Promise<() => void> {
  if (!isNative()) return () => {}
  try {
    const [{ bridge }, { App }] = await Promise.all([loadBridge(), import('@capacitor/app')])
    return startWidgetSync({
      bridge,
      onResume: async (cb) => {
        const h = await App.addListener('resume', cb)
        return () => void h.remove()
      },
    })
  } catch {
    return () => {} // a missing plugin must never break the app
  }
}

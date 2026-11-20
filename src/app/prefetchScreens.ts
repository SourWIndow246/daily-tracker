/**
 * Warms up lazily loaded screens so the first tap on a tab shows the screen at once instead of a
 * placeholder while its code loads and parses (most noticeable in the Android app on mid-range
 * phones). Each import is the same module the screen's React.lazy() asks for, so it is fetched and
 * evaluated only once.
 *
 * Light screens are warmed one at a time once the app has been idle for a while after start-up
 * (never on Data Saver). The heavy ones (charts, the journal editor) are fetched only when the
 * user shows intent: first hover, touch or focus on their nav tab (`prefetchRoute`).
 */
const SCREENS: (() => Promise<unknown>)[] = [
  () => import('@/features/today/TodayPage'),
  () => import('@/features/habits/HabitsPage'),
  () => import('@/features/settings/SettingsPage'),
  () => import('@/features/tasks/TasksPage'),
  () => import('@/features/money/MoneyPage'),
  () => import('@/features/habits/HabitForm'),
  () => import('@/features/habits/HabitStatsPage'),
  () => import('@/features/money/BudgetsPage'),
]

/** Chunk-heavy screens, loaded on intent only. Keyed by route path. */
const HEAVY: Record<string, (() => Promise<unknown>)[]> = {
  '/insights': [() => import('@/features/insights/InsightsPage')],
  '/weight': [() => import('@/features/weight/WeightPage')],
  '/journal': [() => import('@/features/journal/JournalPage')],
}

/** Wait at least this long after start-up before the first idle warm-up. */
const START_DELAY_MS = 3000

type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
}

function saveData(): boolean {
  return (
    (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true
  )
}

function whenIdle(cb: () => void, timeout = START_DELAY_MS): void {
  const w = window as IdleWindow
  if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(cb, { timeout })
  else setTimeout(cb, timeout)
}

export function prefetchScreens(loaders: readonly (() => Promise<unknown>)[] = SCREENS): void {
  if (saveData()) return
  let i = 0
  const next = (): void => {
    const load = loaders[i++]
    if (!load) return
    load()
      .catch(() => {}) // a failed warm-up just means that screen loads on first visit, as before
      .finally(() => whenIdle(next))
  }
  // Defer the first load, then wait for idle: a bare requestIdleCallback can fire immediately.
  setTimeout(() => whenIdle(next), START_DELAY_MS)
}

const warmed = new Set<string>()

/** Load a heavy screen's code once, when the user first points at, touches or focuses its tab. */
export function prefetchRoute(path: string, table: typeof HEAVY = HEAVY): void {
  const loaders = table[path]
  if (!loaders || warmed.has(path) || saveData()) return
  warmed.add(path)
  for (const load of loaders) load().catch(() => warmed.delete(path))
}

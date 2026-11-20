/**
 * Warms up every lazily loaded screen once the app is idle after start-up, one at a time, so the
 * first tap on a tab shows the screen at once instead of a placeholder while its code loads and
 * parses (most noticeable in the Android app on mid-range phones). The first screen stays fast:
 * nothing here runs until the browser is idle. Each import is the same module the screen's
 * React.lazy() asks for, so it is fetched and evaluated only once.
 */
const SCREENS: (() => Promise<unknown>)[] = [
  () => import('@/features/today/TodayPage'),
  () => import('@/features/habits/HabitsPage'),
  () => import('@/features/insights/InsightsPage'),
  () => import('@/features/settings/SettingsPage'),
  () => import('@/features/tasks/TasksPage'),
  () => import('@/features/money/MoneyPage'),
  () => import('@/features/journal/JournalPage'),
  () => import('@/features/habits/HabitForm'),
  () => import('@/features/habits/HabitStatsPage'),
  () => import('@/features/money/BudgetsPage'),
  () => import('@/features/health/charts'),
]

type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
}

function whenIdle(cb: () => void): void {
  const w = window as IdleWindow
  if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(cb, { timeout: 3000 })
  else setTimeout(cb, 1200)
}

export function prefetchScreens(loaders: readonly (() => Promise<unknown>)[] = SCREENS): void {
  let i = 0
  const next = (): void => {
    const load = loaders[i++]
    if (!load) return
    load()
      .catch(() => {}) // a failed warm-up just means that screen loads on first visit, as before
      .finally(() => whenIdle(next))
  }
  whenIdle(next)
}

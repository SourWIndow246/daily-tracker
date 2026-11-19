import { createElement, lazy, Suspense } from 'react'
import { ChartLine } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'
import { Skeleton } from '@/ui/Skeleton'

// Everything heavy (Recharts, the page) loads on demand so it stays out of the initial bundle.
const InsightsPage = lazy(() => import('./InsightsPage'))
const WeeklyReviewCard = lazy(() =>
  import('./WeeklyReviewCard').then((m) => ({ default: m.WeeklyReviewCard })),
)
const StreakLeaderboardCard = lazy(() =>
  import('./StreakLeaderboardCard').then((m) => ({ default: m.StreakLeaderboardCard })),
)
const BestDayOfWeekCard = lazy(() =>
  import('./BestDayOfWeekCard').then((m) => ({ default: m.BestDayOfWeekCard })),
)

export const module: FeatureModule = {
  id: 'insights',
  routes: [
    {
      path: '/insights',
      element: createElement(
        Suspense,
        { fallback: createElement(Skeleton, { className: 'h-64 w-full' }) },
        createElement(InsightsPage),
      ),
    },
  ],
  nav: { label: 'Insights', icon: ChartLine, path: '/insights', order: 3, mobileTab: true },
  insightCards: [
    { id: 'insights-weekly-review', order: 0, Component: WeeklyReviewCard },
    { id: 'insights-streaks', order: 1, Component: StreakLeaderboardCard },
    { id: 'insights-best-day', order: 2, Component: BestDayOfWeekCard },
  ],
}

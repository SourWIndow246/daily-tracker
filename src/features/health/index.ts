import { createElement, lazy, Suspense } from 'react'
import { Dumbbell, HeartPulse } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'
import { Skeleton } from '@/ui/Skeleton'
import { MoodTrendCard, SleepVsMoodCard, WorkoutWeekCard } from './InsightCards'
import { MoodWidget } from './MoodWidget'
import { SleepWidget } from './SleepWidget'
import { WaterWidget } from './WaterWidget'
import { WorkoutQuickAdd } from './WorkoutQuickAdd'

const HealthPage = lazy(() => import('./HealthPage'))

export const module: FeatureModule = {
  id: 'health',
  routes: [
    {
      path: '/health',
      element: createElement(
        Suspense,
        { fallback: createElement(Skeleton, { className: 'h-64 w-full' }) },
        createElement(HealthPage),
      ),
    },
  ],
  nav: { label: 'Health', icon: HeartPulse, path: '/health', order: 7, mobileTab: false },
  todayWidgets: [
    { id: 'health-mood', order: 20, size: 'md', Component: MoodWidget },
    { id: 'health-sleep', order: 30, size: 'sm', Component: SleepWidget },
    { id: 'health-water', order: 40, size: 'sm', Component: WaterWidget },
  ],
  quickAdd: [
    { id: 'health-workout', label: 'Log workout', icon: Dumbbell, Component: WorkoutQuickAdd },
  ],
  insightCards: [
    { id: 'health-mood-trend', order: 10, Component: MoodTrendCard },
    { id: 'health-sleep-mood', order: 20, Component: SleepVsMoodCard },
    { id: 'health-workout-week', order: 40, Component: WorkoutWeekCard },
  ],
}

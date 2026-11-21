import { createElement, lazy, Suspense } from 'react'
import type { FeatureModule } from '@/app/feature'
import { Skeleton } from '@/ui/Skeleton'
import { BadHabitsWidget } from './BadHabitsWidget'

const BadHabitsPage = lazy(() =>
  import('./BadHabitsPage').then((m) => ({ default: m.BadHabitsPage })),
)

// No nav entry of its own: the page is the third tab inside Habits (see HabitsTabs), and the Habits
// nav item stays highlighted because /habits/bad sits under /habits.
export const module: FeatureModule = {
  id: 'badHabits',
  routes: [
    {
      path: '/habits/bad',
      element: createElement(
        Suspense,
        { fallback: createElement(Skeleton, { className: 'h-64 w-full' }) },
        createElement(BadHabitsPage),
      ),
    },
  ],
  todayWidgets: [{ id: 'bad-habits', order: 12, size: 'md', Component: BadHabitsWidget }],
}

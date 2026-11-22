import { createElement, lazy, type LazyExoticComponent, type ComponentType } from 'react'
import { Repeat } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'
import { HabitsToday } from './HabitsToday'

const HabitsPage = lazy(() => import('./HabitsPage').then((m) => ({ default: m.HabitsPage })))
const WeeklyHabitsPage = lazy(() =>
  import('./WeeklyHabitsPage').then((m) => ({ default: m.WeeklyHabitsPage })),
)
const PausePage = lazy(() => import('./PausePage').then((m) => ({ default: m.PausePage })))
const HabitForm = lazy(() => import('./HabitForm').then((m) => ({ default: m.HabitForm })))
const HabitStatsPage = lazy(() =>
  import('./HabitStatsPage').then((m) => ({ default: m.HabitStatsPage })),
)

const el = (C: LazyExoticComponent<ComponentType>) => createElement(C)

export const module: FeatureModule = {
  id: 'habits',
  routes: [
    { path: '/habits', element: el(HabitsPage) },
    { path: '/habits/weekly', element: el(WeeklyHabitsPage) },
    { path: '/habits/pause', element: el(PausePage) },
    { path: '/habits/new', element: el(HabitForm) },
    { path: '/habits/:id', element: el(HabitForm) },
    { path: '/habits/:id/stats', element: el(HabitStatsPage) },
  ],
  nav: { label: 'Habits', icon: Repeat, path: '/habits', order: 2, mobileTab: true },
  todayWidgets: [{ id: 'habits', order: 10, size: 'lg', Component: HabitsToday }],
}

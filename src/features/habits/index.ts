import { createElement, lazy, type LazyExoticComponent, type ComponentType } from 'react'
import { Plus, Repeat } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'
import { HabitsToday } from './HabitsToday'

const HabitsPage = lazy(() => import('./HabitsPage').then((m) => ({ default: m.HabitsPage })))
const HabitForm = lazy(() => import('./HabitForm').then((m) => ({ default: m.HabitForm })))
const HabitStatsPage = lazy(() =>
  import('./HabitStatsPage').then((m) => ({ default: m.HabitStatsPage })),
)

const el = (C: LazyExoticComponent<ComponentType>) => createElement(C)

/** Quick add: jump to the new-habit form, then close the sheet. */
const NewHabitQuickAdd = lazy(() =>
  import('./NewHabitQuickAdd').then((m) => ({ default: m.NewHabitQuickAdd })),
)

export const module: FeatureModule = {
  id: 'habits',
  routes: [
    { path: '/habits', element: el(HabitsPage) },
    { path: '/habits/new', element: el(HabitForm) },
    { path: '/habits/:id', element: el(HabitForm) },
    { path: '/habits/:id/stats', element: el(HabitStatsPage) },
  ],
  nav: { label: 'Habits', icon: Repeat, path: '/habits', order: 2, mobileTab: true },
  todayWidgets: [{ id: 'habits', order: 10, size: 'lg', Component: HabitsToday }],
  quickAdd: [{ id: 'new-habit', label: 'New habit', icon: Plus, Component: NewHabitQuickAdd }],
}

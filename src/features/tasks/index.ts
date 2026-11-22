import { createElement, lazy } from 'react'
import { ListChecks, Timer } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'
import { startFocus } from '@/features/focus/focus.data'
import { QuickAddTask } from './QuickAddTask'
import { TasksToday } from './TasksToday'

const TasksPage = lazy(() => import('./TasksPage'))

export const module: FeatureModule = {
  id: 'tasks',
  routes: [{ path: '/tasks', element: createElement(TasksPage) }],
  nav: { label: 'Tasks', icon: ListChecks, path: '/tasks', order: 4 },
  todayWidgets: [{ id: 'tasks-today', order: 15, size: 'md', Component: TasksToday }],
  quickAdd: [
    { id: 'tasks-add', label: 'New task', icon: ListChecks, Component: QuickAddTask },
    {
      id: 'focus-start',
      label: 'Start focus',
      icon: Timer,
      run: async () => {
        await startFocus({})
      },
    },
  ],
}

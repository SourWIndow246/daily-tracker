import { createElement, lazy, Suspense } from 'react'
import { HeartPulse } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'
import { cycleTrackerOn } from '@/core/settings'
import { Skeleton } from '@/ui/Skeleton'
import { CycleQuickAdd } from './CycleQuickAdd'
import { CycleWidget } from './CycleWidget'

const CyclePage = lazy(() => import('./CyclePage'))

// The route always exists; the page itself shows a friendly "off" message when the tracker is off.
// Nav, the Today card and quick-add are hidden by `when`.
export const module: FeatureModule = {
  id: 'cycle',
  routes: [
    {
      path: '/cycle',
      element: createElement(
        Suspense,
        { fallback: createElement(Skeleton, { className: 'h-64 w-full' }) },
        createElement(CyclePage),
      ),
    },
  ],
  nav: { label: 'Cycle', icon: HeartPulse, path: '/cycle', order: 6.6, when: cycleTrackerOn },
  todayWidgets: [
    { id: 'cycle-today', order: 46, size: 'sm', Component: CycleWidget, when: cycleTrackerOn },
  ],
  quickAdd: [
    {
      id: 'cycle-log',
      label: 'Log period',
      icon: HeartPulse,
      Component: CycleQuickAdd,
      when: cycleTrackerOn,
    },
  ],
}

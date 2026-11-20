import { createElement, lazy, Suspense } from 'react'
import { Scale } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'
import { Skeleton } from '@/ui/Skeleton'
import { WeightQuickAdd } from './WeightQuickAdd'
import { WeightWidget } from './WeightWidget'

// The page pulls in the chart library and the importer, so it loads on demand.
const WeightPage = lazy(() => import('./WeightPage'))

export const module: FeatureModule = {
  id: 'weight',
  routes: [
    {
      path: '/weight',
      element: createElement(
        Suspense,
        { fallback: createElement(Skeleton, { className: 'h-64 w-full' }) },
        createElement(WeightPage),
      ),
    },
  ],
  nav: { label: 'Weight', icon: Scale, path: '/weight', order: 6.5 },
  todayWidgets: [{ id: 'weight-today', order: 45, size: 'sm', Component: WeightWidget }],
  quickAdd: [{ id: 'weight-log', label: 'Log weight', icon: Scale, Component: WeightQuickAdd }],
}

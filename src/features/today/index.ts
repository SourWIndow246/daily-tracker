import { createElement, lazy } from 'react'
import { Sun } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'

// Lazy so the registry <-> Today page import cycle only resolves after the registry exists.
const TodayPage = lazy(() => import('./TodayPage').then((m) => ({ default: m.TodayPage })))

export const module: FeatureModule = {
  id: 'today',
  routes: [{ path: '/', element: createElement(TodayPage) }],
  nav: { label: 'Today', icon: Sun, path: '/', order: 1, mobileTab: true },
}

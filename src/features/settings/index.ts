import { createElement, lazy } from 'react'
import { Settings as SettingsIcon } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'

const SettingsPage = lazy(() => import('./SettingsPage').then((m) => ({ default: m.SettingsPage })))

export const module: FeatureModule = {
  id: 'settings',
  routes: [{ path: '/settings', element: createElement(SettingsPage) }],
  nav: { label: 'Settings', icon: SettingsIcon, path: '/settings', order: 9 },
}

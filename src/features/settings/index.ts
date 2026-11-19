import { createElement } from 'react'
import { Settings as SettingsIcon } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'
import { Placeholder } from '@/app/Placeholder'

// Stub: the owning feature agent replaces this module's body.
export const module: FeatureModule = {
  id: 'settings',
  routes: [{ path: '/settings', element: createElement(Placeholder, { title: 'Settings' }) }],
  nav: { label: 'Settings', icon: SettingsIcon, path: '/settings', order: 9 },
}

import { createElement } from 'react'
import { Repeat } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'
import { Placeholder } from '@/app/Placeholder'

// Stub: the owning feature agent replaces this module's body.
export const module: FeatureModule = {
  id: 'habits',
  routes: [{ path: '/habits', element: createElement(Placeholder, { title: 'Habits' }) }],
  nav: { label: 'Habits', icon: Repeat, path: '/habits', order: 2, mobileTab: true },
}

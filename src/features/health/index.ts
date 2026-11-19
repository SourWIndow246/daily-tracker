import { createElement } from 'react'
import { HeartPulse } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'
import { Placeholder } from '@/app/Placeholder'

// Stub: the owning feature agent replaces this module's body.
export const module: FeatureModule = {
  id: 'health',
  routes: [{ path: '/health', element: createElement(Placeholder, { title: 'Health' }) }],
  nav: { label: 'Health', icon: HeartPulse, path: '/health', order: 7 },
}

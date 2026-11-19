import { createElement } from 'react'
import { Sun } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'
import { Placeholder } from '@/app/Placeholder'

// Stub: the owning feature agent replaces this module's body.
export const module: FeatureModule = {
  id: 'today',
  routes: [{ path: '/', element: createElement(Placeholder, { title: 'Today' }) }],
  nav: { label: 'Today', icon: Sun, path: '/', order: 1, mobileTab: true },
}

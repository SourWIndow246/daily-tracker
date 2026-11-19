import { createElement } from 'react'
import { ChartLine } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'
import { Placeholder } from '@/app/Placeholder'

// Stub: the owning feature agent replaces this module's body.
export const module: FeatureModule = {
  id: 'insights',
  routes: [{ path: '/insights', element: createElement(Placeholder, { title: 'Insights' }) }],
  nav: { label: 'Insights', icon: ChartLine, path: '/insights', order: 3, mobileTab: true },
}

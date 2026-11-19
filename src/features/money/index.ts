import { createElement } from 'react'
import { Wallet } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'
import { Placeholder } from '@/app/Placeholder'

// Stub: the owning feature agent replaces this module's body.
export const module: FeatureModule = {
  id: 'money',
  routes: [{ path: '/money', element: createElement(Placeholder, { title: 'Money' }) }],
  nav: { label: 'Money', icon: Wallet, path: '/money', order: 5 },
}

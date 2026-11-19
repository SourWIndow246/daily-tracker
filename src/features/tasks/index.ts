import { createElement } from 'react'
import { ListChecks } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'
import { Placeholder } from '@/app/Placeholder'

// Stub: the owning feature agent replaces this module's body.
export const module: FeatureModule = {
  id: 'tasks',
  routes: [{ path: '/tasks', element: createElement(Placeholder, { title: 'Tasks' }) }],
  nav: { label: 'Tasks', icon: ListChecks, path: '/tasks', order: 4 },
}

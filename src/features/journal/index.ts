import { createElement } from 'react'
import { NotebookPen } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'
import { Placeholder } from '@/app/Placeholder'

// Stub: the owning feature agent replaces this module's body.
export const module: FeatureModule = {
  id: 'journal',
  routes: [{ path: '/journal', element: createElement(Placeholder, { title: 'Journal' }) }],
  nav: { label: 'Journal', icon: NotebookPen, path: '/journal', order: 6, mobileTab: true },
}

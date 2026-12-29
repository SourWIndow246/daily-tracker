import { createElement, lazy } from 'react'
import { Search } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'

const SearchPage = lazy(() => import('./SearchPage'))

export const module: FeatureModule = {
  id: 'search',
  routes: [{ path: '/search', element: createElement(SearchPage) }],
  nav: { label: 'Search', icon: Search, path: '/search', order: 2.5 },
}

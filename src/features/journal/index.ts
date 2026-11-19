import { createElement, lazy } from 'react'
import { NotebookPen } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'
import { JournalToday } from './JournalToday'
import { QuickAddJournal } from './QuickAddJournal'

const JournalPage = lazy(() => import('./JournalPage'))

export const module: FeatureModule = {
  id: 'journal',
  routes: [{ path: '/journal', element: createElement(JournalPage) }],
  nav: { label: 'Journal', icon: NotebookPen, path: '/journal', order: 6, mobileTab: true },
  todayWidgets: [{ id: 'journal-today', order: 60, size: 'md', Component: JournalToday }],
  quickAdd: [
    { id: 'journal-note', label: 'Journal', icon: NotebookPen, Component: QuickAddJournal },
  ],
}

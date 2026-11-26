import { createElement, lazy } from 'react'
import { Banknote, Wallet } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'
import { QuickAddExpense } from './QuickAddExpense'
import { QuickAddIncome } from './QuickAddIncome'
import { SpendByCategoryCard } from './SpendByCategoryCard'
import { SpendToday } from './SpendToday'

const MoneyPage = lazy(() => import('./MoneyPage'))
const BudgetsPage = lazy(() => import('./BudgetsPage'))

export const module: FeatureModule = {
  id: 'money',
  routes: [
    { path: '/money', element: createElement(MoneyPage) },
    { path: '/money/budgets', element: createElement(BudgetsPage) },
  ],
  nav: { label: 'Money', icon: Wallet, path: '/money', order: 5 },
  todayWidgets: [{ id: 'money-spend-today', order: 50, size: 'sm', Component: SpendToday }],
  quickAdd: [
    { id: 'money-expense', label: 'Spent money', icon: Wallet, Component: QuickAddExpense },
    { id: 'money-income', label: 'Got money', icon: Banknote, Component: QuickAddIncome },
  ],
  insightCards: [{ id: 'money-spend-by-category', order: 50, Component: SpendByCategoryCard }],
}

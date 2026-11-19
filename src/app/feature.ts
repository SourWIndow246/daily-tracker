import type { FC, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { DateKey } from '@/core/types'

export interface FeatureModule {
  id: string
  routes: { path: string; element: ReactNode }[] // lazy elements allowed
  nav?: { label: string; icon: LucideIcon; path: string; order: number; mobileTab?: boolean }
  todayWidgets?: {
    id: string
    order: number
    size: 'sm' | 'md' | 'lg'
    Component: FC<{ date: DateKey }>
  }[]
  quickAdd?: {
    id: string
    label: string
    icon: LucideIcon
    Component: FC<{ date: DateKey; onDone: () => void }>
  }[]
  insightCards?: {
    id: string
    order: number
    Component: FC<{ range: { from: DateKey; to: DateKey } }>
  }[]
}

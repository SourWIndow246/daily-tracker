import { ChartLine, CircleUser, type LucideIcon } from 'lucide-react'

/**
 * Where a feature's nav entry shows up.
 * - `tab`: phone bottom bar (and the laptop sidebar)
 * - `me`: linked from the Me page (and the laptop sidebar)
 * - `sidebar-only`: laptop sidebar only
 * - `hidden`: not in any nav (reachable by link or redirect)
 */
export type NavPlacement = 'tab' | 'me' | 'sidebar-only' | 'hidden'

export interface NavOverride {
  placement: NavPlacement
  order: number
  label?: string
  /** Label in the laptop sidebar when it differs from the tab label (e.g. Me / Settings). */
  sidebarLabel?: string
  icon?: LucideIcon
  /** Extra paths that count as "inside" this tab, so it stays highlighted there. */
  alsoActiveOn?: readonly string[]
}

/**
 * Per-feature nav placement, applied on top of each module's own `nav` by the registry, so
 * feature folders never need to change when the navigation is reshuffled. Keys are feature ids.
 * Phone tabs read: Today, Habits, [+], Trends, Me (the centre "+" is not a route).
 */
export const NAV_OVERRIDES: Readonly<Record<string, NavOverride>> = {
  today: { placement: 'tab', order: 1 },
  habits: { placement: 'tab', order: 2 },
  search: { placement: 'me', order: 2.5 },
  tasks: { placement: 'me', order: 3 },
  money: { placement: 'me', order: 4 },
  journal: { placement: 'me', order: 5 },
  insights: {
    placement: 'tab',
    order: 6,
    label: 'Trends',
    icon: ChartLine,
    alsoActiveOn: ['/health'],
  },
  weight: { placement: 'me', order: 6.5 },
  cycle: { placement: 'me', order: 6.6 },
  meds: { placement: 'me', order: 6.7 },
  health: { placement: 'hidden', order: 7 },
  settings: {
    placement: 'tab',
    order: 9,
    label: 'Me',
    sidebarLabel: 'Settings',
    icon: CircleUser,
    alsoActiveOn: ['/search', '/tasks', '/money', '/journal', '/weight', '/meds'],
  },
}

/** Quick-add sheet order by item id. Ids not listed here go last, in registration order. */
export const QUICK_ADD_ORDER: readonly string[] = [
  'health-water',
  'water',
  'health-mood',
  'mood',
  'weight-log',
  'cycle-log',
  'money-expense',
  'money-income',
  'tasks-add',
  'journal-note',
  'journal',
  'health-workout',
  'health-nap',
]

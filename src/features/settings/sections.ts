import {
  Activity,
  Bell,
  CloudSun,
  Database,
  Info,
  Lock,
  Palette,
  RefreshCw,
  Target,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import type { CategoryColor } from '@/core/types'

export type SectionId =
  | 'profile'
  | 'appearance'
  | 'goals'
  | 'reminders'
  | 'healthConnect'
  | 'weather'
  | 'lock'
  | 'sync'
  | 'data'
  | 'about'

export interface SectionInfo {
  id: SectionId
  /** Row label on the overview, also the sub-page title. */
  label: string
  icon: LucideIcon
  /** Only listed (and reachable) in the Android app. */
  nativeOnly?: true
}

/** The Settings group on the Me overview, in order; each is a sub-page at /settings/<id>. */
export const SECTIONS: readonly SectionInfo[] = [
  { id: 'profile', label: 'Profile', icon: UserRound },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'goals', label: 'Goals and units', icon: Target },
  { id: 'reminders', label: 'Reminders', icon: Bell },
  { id: 'healthConnect', label: 'Health Connect', icon: Activity, nativeOnly: true },
  { id: 'weather', label: 'Weather', icon: CloudSun },
  { id: 'lock', label: 'App lock', icon: Lock },
  { id: 'sync', label: 'Sync and account', icon: RefreshCw },
  { id: 'data', label: 'Backup and data', icon: Database },
  { id: 'about', label: 'About', icon: Info },
]

export const sectionPath = (id: SectionId) => `/settings/${id}`

/** The sections this device can show: Health Connect exists only in the Android app. */
export const sectionsFor = (native: boolean): readonly SectionInfo[] =>
  SECTIONS.filter((s) => native || !s.nativeOnly)

export const findSection = (id: string | undefined, native = true) =>
  sectionsFor(native).find((s) => s.id === id)

/** Display names for the accent colours. */
export const COLOR_NAMES: Record<CategoryColor, string> = {
  teal: 'Teal',
  amber: 'Amber',
  rose: 'Rose',
  sky: 'Sky',
  lime: 'Lime',
  violet: 'Violet',
  slate: 'Slate',
  orange: 'Orange',
  emerald: 'Emerald',
  cyan: 'Cyan',
  indigo: 'Indigo',
  fuchsia: 'Fuchsia',
  pink: 'Pink',
  red: 'Red',
  yellow: 'Yellow',
  stone: 'Stone',
}

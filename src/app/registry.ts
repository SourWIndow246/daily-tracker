import type { FeatureModule } from './feature'
import { module as habits } from '@/features/habits'
import { module as health } from '@/features/health'
import { module as insights } from '@/features/insights'
import { module as journal } from '@/features/journal'
import { module as money } from '@/features/money'
import { module as settings } from '@/features/settings'
import { module as tasks } from '@/features/tasks'
import { module as today } from '@/features/today'

/** Every feature module. Feature agents never edit this list; they replace their own index.ts. */
export const features: readonly FeatureModule[] = [
  today,
  habits,
  insights,
  tasks,
  money,
  journal,
  health,
  settings,
]

/** Mobile tab bar holds at most this many feature tabs; "More" is the fifth slot. */
const MAX_MOBILE_TABS = 4

type NavEntry = NonNullable<FeatureModule['nav']>

export function buildRegistry(modules: readonly FeatureModule[]) {
  const ids = new Set<string>()
  const paths = new Set<string>()
  for (const m of modules) {
    if (ids.has(m.id)) throw new Error(`Duplicate feature id: ${m.id}`)
    ids.add(m.id)
    for (const r of m.routes) {
      if (paths.has(r.path)) throw new Error(`Duplicate route path: ${r.path}`)
      paths.add(r.path)
    }
  }
  const nav: NavEntry[] = modules
    .flatMap((m) => (m.nav ? [m.nav] : []))
    .sort((a, b) => a.order - b.order)
  const mobileTabs = nav.filter((n) => n.mobileTab).slice(0, MAX_MOBILE_TABS)
  return {
    routes: modules.flatMap((m) => m.routes),
    nav,
    mobileTabs,
    overflowNav: nav.filter((n) => !mobileTabs.includes(n)),
    todayWidgets: modules.flatMap((m) => m.todayWidgets ?? []).sort((a, b) => a.order - b.order),
    quickAdd: modules.flatMap((m) => m.quickAdd ?? []),
    insightCards: modules.flatMap((m) => m.insightCards ?? []).sort((a, b) => a.order - b.order),
  }
}

export const registry = buildRegistry(features)

import { useMemo } from 'react'
import { useSettings } from '@/core/settings'
import type { Settings } from '@/core/types'
import type { FeatureModule, ShownWhen } from './feature'
import { NAV_OVERRIDES, QUICK_ADD_ORDER, type NavOverride, type NavPlacement } from './navConfig'
import { module as badHabits } from '@/features/badHabits'
import { module as cycle } from '@/features/cycle'
import { module as habits } from '@/features/habits'
import { module as health } from '@/features/health'
import { module as insights } from '@/features/insights'
import { module as journal } from '@/features/journal'
import { module as meds } from '@/features/meds'
import { module as money } from '@/features/money'
import { module as search } from '@/features/search'
import { module as settings } from '@/features/settings'
import { module as steps } from '@/features/steps'
import { module as tasks } from '@/features/tasks'
import { module as today } from '@/features/today'
import { module as weight } from '@/features/weight'

/** Every feature module. Feature agents never edit this list; they replace their own index.ts. */
export const features: readonly FeatureModule[] = [
  today,
  habits,
  badHabits,
  insights,
  tasks,
  money,
  journal,
  health,
  weight,
  steps,
  cycle,
  meds,
  search,
  settings,
]

/** Phone tab bar holds at most this many feature tabs; the centre "+" is the fifth slot. */
const MAX_MOBILE_TABS = 4

type ModuleNav = NonNullable<FeatureModule['nav']>

/** A nav entry after navConfig overrides: what Layout and the Me page render. */
export interface NavEntry extends Omit<ModuleNav, 'mobileTab'> {
  id: string
  placement: NavPlacement
  /** Label for the laptop sidebar. */
  sidebarLabel: string
  alsoActiveOn: readonly string[]
  /** Hidden from the nav while this returns false for the person's settings. */
  when?: ShownWhen
}

function resolveNav(id: string, nav: ModuleNav, override: NavOverride | undefined): NavEntry {
  const label = override?.label ?? nav.label
  return {
    id,
    label,
    sidebarLabel: override?.sidebarLabel ?? label,
    icon: override?.icon ?? nav.icon,
    path: nav.path,
    order: override?.order ?? nav.order,
    // Modules with no override keep their own `mobileTab` flag.
    placement: override?.placement ?? (nav.mobileTab ? 'tab' : 'sidebar-only'),
    alsoActiveOn: override?.alsoActiveOn ?? [],
    ...(nav.when ? { when: nav.when } : {}),
  }
}

/** Items with a known position sort by it; unknown ids keep registration order at the end. */
export function orderByIds<T extends { id: string }>(
  items: readonly T[],
  order: readonly string[],
): T[] {
  const rank = (id: string) => {
    const at = order.indexOf(id)
    return at === -1 ? order.length : at
  }
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => rank(a.item.id) - rank(b.item.id) || a.index - b.index)
    .map((x) => x.item)
}

export function buildRegistry(
  modules: readonly FeatureModule[],
  overrides: Readonly<Record<string, NavOverride>> = NAV_OVERRIDES,
  quickAddOrder: readonly string[] = QUICK_ADD_ORDER,
) {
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
    .flatMap((m) => (m.nav ? [resolveNav(m.id, m.nav, overrides[m.id])] : []))
    .filter((n) => n.placement !== 'hidden')
    .sort((a, b) => a.order - b.order)
  const mobileTabs = nav.filter((n) => n.placement === 'tab').slice(0, MAX_MOBILE_TABS)
  return {
    routes: modules.flatMap((m) => m.routes),
    /** Everything shown in the laptop sidebar, in order. */
    nav,
    mobileTabs,
    /** Entries linked from the Me page. */
    meLinks: nav.filter((n) => n.placement === 'me'),
    overflowNav: nav.filter((n) => !mobileTabs.includes(n)),
    todayWidgets: modules.flatMap((m) => m.todayWidgets ?? []).sort((a, b) => a.order - b.order),
    quickAdd: orderByIds(
      modules.flatMap((m) => m.quickAdd ?? []),
      quickAddOrder,
    ),
    insightCards: modules.flatMap((m) => m.insightCards ?? []).sort((a, b) => a.order - b.order),
  }
}

export const registry = buildRegistry(features)

type Registry = typeof registry

const shown = <T extends { when?: ShownWhen }>(items: readonly T[], settings: Settings): T[] =>
  items.filter((i) => !i.when || i.when(settings))

/** The registry with items hidden by their `when` rule removed (e.g. the cycle tracker when it is off). */
export function filterRegistry(r: Registry, settings: Settings): Registry {
  const nav = shown(r.nav, settings)
  return {
    ...r,
    nav,
    mobileTabs: shown(r.mobileTabs, settings),
    meLinks: shown(r.meLinks, settings),
    overflowNav: shown(r.overflowNav, settings),
    todayWidgets: shown(r.todayWidgets, settings),
    quickAdd: shown(r.quickAdd, settings),
  }
}

/** What the shell, Today and the Me page should show for the current settings. */
export function useRegistry(): Registry {
  const settings = useSettings()
  return useMemo(() => filterRegistry(registry, settings), [settings])
}

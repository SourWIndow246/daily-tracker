import { Sun } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import type { FeatureModule } from './feature'
import { buildRegistry, registry } from './registry'

const Dummy = () => null
const mod = (id: string, over: Partial<FeatureModule> = {}): FeatureModule => ({
  id,
  routes: [{ path: `/${id}`, element: null }],
  ...over,
})

describe('buildRegistry', () => {
  it('sorts nav by order and splits mobile tabs from overflow', () => {
    const r = buildRegistry([
      mod('c', { nav: { label: 'C', icon: Sun, path: '/c', order: 3 } }),
      mod('a', { nav: { label: 'A', icon: Sun, path: '/a', order: 1, mobileTab: true } }),
      mod('b', { nav: { label: 'B', icon: Sun, path: '/b', order: 2, mobileTab: true } }),
      mod('none'),
    ])
    expect(r.nav.map((n) => n.label)).toEqual(['A', 'B', 'C'])
    expect(r.mobileTabs.map((n) => n.label)).toEqual(['A', 'B'])
    expect(r.overflowNav.map((n) => n.label)).toEqual(['C'])
    expect(r.routes.map((x) => x.path)).toEqual(['/c', '/a', '/b', '/none'])
  })
  it('caps mobile tabs at 4 so "More" fits as the fifth slot', () => {
    const many = ['a', 'b', 'c', 'd', 'e'].map((id, i) =>
      mod(id, { nav: { label: id, icon: Sun, path: `/${id}`, order: i, mobileTab: true } }),
    )
    const r = buildRegistry(many)
    expect(r.mobileTabs).toHaveLength(4)
    expect(r.overflowNav.map((n) => n.label)).toEqual(['e'])
  })
  it('flattens and orders widgets, quick-adds and insight cards', () => {
    const r = buildRegistry([
      mod('x', {
        todayWidgets: [{ id: 'w2', order: 20, size: 'md', Component: Dummy }],
        quickAdd: [{ id: 'q1', label: 'Expense', icon: Sun, Component: Dummy }],
        insightCards: [{ id: 'i2', order: 2, Component: Dummy }],
      }),
      mod('y', {
        todayWidgets: [{ id: 'w1', order: 10, size: 'sm', Component: Dummy }],
        insightCards: [{ id: 'i1', order: 1, Component: Dummy }],
      }),
    ])
    expect(r.todayWidgets.map((w) => w.id)).toEqual(['w1', 'w2'])
    expect(r.quickAdd.map((q) => q.id)).toEqual(['q1'])
    expect(r.insightCards.map((c) => c.id)).toEqual(['i1', 'i2'])
  })
  it('rejects duplicate feature ids and duplicate route paths', () => {
    expect(() => buildRegistry([mod('a'), mod('a')])).toThrow(/duplicate/i)
    expect(() =>
      buildRegistry([
        mod('a', { routes: [{ path: '/same', element: null }] }),
        mod('b', { routes: [{ path: '/same', element: null }] }),
      ]),
    ).toThrow(/duplicate/i)
  })
})

describe('nav overrides', () => {
  const nav = (path: string, order: number) => ({ label: path, icon: Sun, path, order })
  it('applies label, order and placement from the override map', () => {
    const r = buildRegistry(
      [
        mod('a', { nav: nav('/a', 1) }),
        mod('b', { nav: nav('/b', 2) }),
        mod('c', { nav: nav('/c', 3) }),
        mod('d', { nav: nav('/d', 4) }),
      ],
      {
        a: { placement: 'me', order: 9 },
        b: { placement: 'tab', order: 2, label: 'Bee', sidebarLabel: 'Bee side' },
        c: { placement: 'hidden', order: 3 },
        d: { placement: 'tab', order: 1 },
      },
    )
    expect(r.nav.map((n) => n.id)).toEqual(['d', 'b', 'a'])
    expect(r.mobileTabs.map((n) => n.label)).toEqual(['/d', 'Bee'])
    expect(r.nav.find((n) => n.id === 'b')?.sidebarLabel).toBe('Bee side')
    expect(r.meLinks.map((n) => n.id)).toEqual(['a'])
  })
  it('orders quick-add by id list, unknown ids last in registration order', () => {
    const q = (id: string) => ({ id, label: id, icon: Sun, Component: Dummy })
    const r = buildRegistry([mod('x', { quickAdd: [q('z'), q('b'), q('y'), q('a')] })], {}, [
      'a',
      'b',
    ])
    expect(r.quickAdd.map((i) => i.id)).toEqual(['a', 'b', 'z', 'y'])
  })
})

describe('registry (real stubs)', () => {
  it('registers every feature, with Tasks, Money, Journal and Weight off the tab bar', () => {
    expect(registry.nav.map((n) => [n.sidebarLabel, n.path])).toEqual([
      ['Today', '/'],
      ['Habits', '/habits'],
      ['Search', '/search'],
      ['Tasks', '/tasks'],
      ['Money', '/money'],
      ['Journal', '/journal'],
      ['Trends', '/insights'],
      ['Weight', '/weight'],
      ['Cycle', '/cycle'],
      ['Medicines', '/meds'],
      ['Settings', '/settings'],
    ])
    expect(registry.mobileTabs.map((n) => n.label)).toEqual(['Today', 'Habits', 'Trends', 'Me'])
    expect(registry.meLinks.map((n) => n.label)).toEqual([
      'Search',
      'Tasks',
      'Money',
      'Journal',
      'Weight',
      'Cycle',
      'Medicines',
    ])
  })
})

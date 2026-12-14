import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const capacitor = vi.hoisted(() => ({ registerPlugin: vi.fn() }))
vi.mock('@capacitor/core', () => capacitor)

import { db } from '@/core/db'
import { create } from '@/core/repo'
import type { Expense, FocusSession, Habit, MedLog, Medication, NewRow } from '@/core/types'
import { setSettings } from '@/core/settings'
import { getGlasses, setGlasses } from '@/features/health/water.actions'
import {
  applyAction,
  buildSnapshot,
  msUntilNextDay,
  readSnapshot,
  startNativeWidgetSync,
  startWidgetSync,
  type WidgetAction,
  type WidgetBridge,
  type WidgetSnapshot,
} from './widgetSync'

const habit = (over: Partial<NewRow<'habits'>> = {}): NewRow<'habits'> => ({
  name: 'Read',
  icon: 'BookOpen',
  color: 'teal',
  schedule: { kind: 'daily' },
  archived: false,
  order: 0,
  ...over,
})

const toggle = (id: string, habitId: string, date: string, done: boolean): WidgetAction => ({
  id,
  ts: 1,
  type: 'toggleHabit',
  habitId,
  date,
  done,
})
const water = (id: string, date: string, delta = 1): WidgetAction => ({
  id,
  ts: 1,
  type: 'addWater',
  date,
  delta,
})

/** A stand-in for the native plugin: a real queue that setSnapshot's ack really clears. */
function fakeBridge(initial: unknown[] = []) {
  let queue = [...initial]
  let onAction: (() => void) | undefined
  const bridge = {
    pushes: [] as { snapshot: WidgetSnapshot; ack: string[] }[],
    setSnapshot: vi.fn(async ({ json, ack }: { json: string; ack?: string[] }) => {
      queue = queue.filter((a) => !(ack ?? []).includes((a as { id: string }).id))
      bridge.pushes.push({ snapshot: JSON.parse(json) as WidgetSnapshot, ack: ack ?? [] })
    }),
    getPendingActions: vi.fn(async () => ({ actions: [...queue] })),
    addListener: vi.fn(async (_event: 'widgetAction', cb: () => void) => {
      onAction = cb
      return { remove: vi.fn() }
    }),
    /** A tap made while the app is open. */
    tap(action: unknown) {
      queue.push(action)
      onAction?.()
    },
    last: () => bridge.pushes[bridge.pushes.length - 1]?.snapshot,
    queued: () => queue.length,
  }
  return bridge satisfies WidgetBridge & Record<string, unknown>
}

function start(bridge: WidgetBridge, now: () => Date = () => new Date(2026, 10, 22, 9, 0)) {
  let resume: () => void = () => {}
  const stop = startWidgetSync({
    bridge,
    now,
    onResume: async (cb) => {
      resume = cb
      return () => {}
    },
  })
  return { stop, resume: () => resume() }
}

const NOV22 = '2026-11-22'
const NOV23 = '2026-11-23'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  capacitor.registerPlugin.mockReset()
})

describe('buildSnapshot', () => {
  const base = {
    id: 'x',
    userId: null,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    dirty: 0,
  } as const
  const h = (id: string, over: Partial<Habit> = {}): Habit => ({
    ...base,
    id,
    name: id,
    icon: 'BookOpen',
    color: 'teal',
    schedule: { kind: 'daily' },
    archived: false,
    order: 0,
    ...over,
  })
  const log = (habitId: string, date: string, done = true) => ({
    ...base,
    id: `${habitId}-${date}`,
    habitId,
    date,
    done,
  })

  it('lists due habits in order with their done state, never shortening a name', () => {
    const long = 'Practise the guitar scales and arpeggios for twenty minutes before dinner'
    const snap = buildSnapshot({
      date: NOV22,
      habits: [h('b', { order: 1, name: long }), h('a', { order: 0 })],
      logs: [log('b', NOV22)],
      glasses: 3,
      waterGoal: 8,
      weekStartsOn: 1,
    })
    expect(snap.habits).toEqual([
      { id: 'a', name: 'a', done: false },
      { id: 'b', name: long, done: true },
    ])
    expect(snap.water).toEqual({ glasses: 3, goal: 8 })
    expect(snap.date).toBe(NOV22)
  })

  it('applies the app due rules: no archived, no met weekly target, no deleted', () => {
    const weekly = h('w', { schedule: { kind: 'weekly', timesPerWeek: 2 } })
    const snap = buildSnapshot({
      date: NOV22, // a Sunday; the Monday-start week runs 16 to 22 Nov
      habits: [weekly, h('old', { archived: true }), h('gone', { deletedAt: 5 }), h('d')],
      logs: [log('w', '2026-11-17'), log('w', '2026-11-18')],
      glasses: 0,
      waterGoal: 8,
      weekStartsOn: 1,
    })
    expect(snap.habits.map((x) => x.id)).toEqual(['d'])
  })

  const baseInput = {
    date: NOV22,
    habits: [],
    logs: [],
    glasses: 0,
    waterGoal: 8,
    weekStartsOn: 1 as const,
  }
  const expense = (id: string, date: string, amount: number, over: Partial<Expense> = {}) =>
    ({ ...base, id, date, amount, category: 'Food', ...over }) as Expense
  const med = (id: string, times: string[], over: Partial<Medication> = {}) =>
    ({ ...base, id, name: id, times, archived: false, order: 0, ...over }) as Medication
  const medLog = (medicationId: string, date: string, slot: number, taken = true) =>
    ({ ...base, id: `${medicationId}-${date}-${slot}`, medicationId, date, slot, taken }) as MedLog
  const focus = (id: string, date: string, minutes: number, over: Partial<FocusSession> = {}) =>
    ({ ...base, id, date, startedAt: 0, minutes, taskId: null, ...over }) as FocusSession

  it('is version 2 and reads as nothing when the read-only inputs are left out', () => {
    expect(buildSnapshot(baseInput)).toEqual({
      v: 2,
      date: NOV22,
      habits: [],
      water: { glasses: 0, goal: 8 },
      spent: { minor: 0, text: '₹0' },
      meds: [],
      steps: { count: 0, goal: 0 },
      focus: { minutes: 0 },
    })
  })

  it('sums only live expenses of today and formats them as rupees', () => {
    const snap = buildSnapshot({
      ...baseInput,
      expenses: [
        expense('a', NOV22, 125_000),
        expense('b', NOV22, 250),
        expense('c', NOV23, 900_000),
        expense('d', NOV22, 700_000, { deletedAt: 3 }),
      ],
    })
    expect(snap.spent).toEqual({ minor: 125_250, text: '₹1,252.50' })
  })

  it('lists today doses earliest first with taken state, skipping archived, deleted and other days', () => {
    const snap = buildSnapshot({
      ...baseInput,
      medications: [
        med('iron', ['13:00'], { order: 1, dose: '65 mg' }),
        med('vit', ['08:00', '21:00'], { order: 0 }),
        med('old', ['10:00'], { archived: true }),
        med('gone', ['10:00'], { deletedAt: 4 }),
      ],
      medLogs: [
        medLog('vit', NOV22, 1), // the 21:00 dose
        medLog('iron', NOV23, 0), // another day
        { ...medLog('vit', NOV22, 0), deletedAt: 9 }, // deleted
        medLog('iron', NOV22, 0, false), // logged as not taken
      ],
    })
    expect(snap.meds).toEqual([
      { name: 'vit', time: '08:00', taken: false },
      { name: 'iron · 65 mg', time: '13:00', taken: false },
      { name: 'vit', time: '21:00', taken: true },
    ])
  })

  it('reports whole non-negative steps and the focus minutes of today only', () => {
    const snap = buildSnapshot({
      ...baseInput,
      steps: 6421.4,
      stepsGoal: 8000,
      focusSessions: [
        focus('a', NOV22, 25),
        focus('b', NOV22, 20),
        focus('c', NOV23, 60),
        focus('d', NOV22, 45, { deletedAt: 2 }),
      ],
    })
    expect(snap.steps).toEqual({ count: 6421, goal: 8000 })
    expect(snap.focus).toEqual({ minutes: 45 })
    expect(buildSnapshot({ ...baseInput, steps: -5 }).steps.count).toBe(0)
  })

  it('ignores not-done and soft-deleted logs when working out done', () => {
    const snap = buildSnapshot({
      date: NOV22,
      habits: [h('a'), h('b')],
      logs: [log('a', NOV22, false), { ...log('b', NOV22), deletedAt: 9 }],
      glasses: 0,
      waterGoal: 8,
      weekStartsOn: 1,
    })
    expect(snap.habits.every((x) => !x.done)).toBe(true)
  })
})

describe('readSnapshot', () => {
  it('reads habits, logs, water and the goal from the database', async () => {
    const a = await create('habits', habit({ name: 'Stretch' }))
    await create('habitLogs', { habitId: a.id, date: NOV22, done: true })
    await setGlasses(NOV22, 4)
    await setSettings({ waterGoal: 10 })
    expect(await readSnapshot(NOV22)).toEqual({
      v: 2,
      date: NOV22,
      habits: [{ id: a.id, name: 'Stretch', done: true }],
      water: { glasses: 4, goal: 10 },
      spent: { minor: 0, text: '₹0' },
      meds: [],
      steps: { count: 0, goal: 10_000 },
      focus: { minutes: 0 },
    })
  })

  it('reads today spent, doses, steps and focus, ignoring other days and deleted rows', async () => {
    await create('expenses', { date: NOV22, amount: 12_550, category: 'Food' })
    await create('expenses', { date: NOV22, amount: 5_000, category: 'Travel' })
    await create('expenses', { date: NOV23, amount: 99_900, category: 'Food' })
    const gone = await create('expenses', { date: NOV22, amount: 77_700, category: 'Food' })
    await db.expenses.update(gone.id, { deletedAt: 5 })

    const vit = await create('medications', {
      name: 'Vitamin D',
      dose: '1000 IU',
      times: ['09:00', '21:00'],
      archived: false,
      order: 0,
    })
    await db.medications.update(vit.id, { createdAt: 1 }) // added long before the day under test
    await create('medLogs', { medicationId: vit.id, date: NOV22, slot: 0, taken: true })
    await create('medLogs', { medicationId: vit.id, date: NOV23, slot: 1, taken: true })

    await create('stepLogs', { date: NOV22, steps: 6421, source: 'manual' })
    await create('focusSessions', { date: NOV22, startedAt: 1, minutes: 25, taskId: null })
    await create('focusSessions', { date: NOV22, startedAt: 2, minutes: 15, taskId: null })
    await create('focusSessions', { date: NOV23, startedAt: 3, minutes: 50, taskId: null })

    const snap = await readSnapshot(NOV22)
    expect(snap.spent).toEqual({ minor: 17_550, text: '₹175.50' })
    expect(snap.meds).toEqual([
      { name: 'Vitamin D · 1000 IU', time: '09:00', taken: true },
      { name: 'Vitamin D · 1000 IU', time: '21:00', taken: false },
    ])
    expect(snap.steps).toEqual({ count: 6421, goal: 10_000 })
    expect(snap.focus).toEqual({ minutes: 40 })
  })

  it('changes when only a read-only table changes (so the widget is redrawn)', async () => {
    const before = JSON.stringify(await readSnapshot(NOV22))
    await create('expenses', { date: NOV22, amount: 100, category: 'Food' })
    expect(JSON.stringify(await readSnapshot(NOV22))).not.toBe(before)
  })
})

describe('applyAction', () => {
  it('sets a habit done, then not done, through the normal logs (one row)', async () => {
    const a = await create('habits', habit())
    await applyAction(toggle('t1', a.id, NOV22, true))
    await applyAction(toggle('t2', a.id, NOV22, false))
    const logs = await db.habitLogs.toArray()
    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject({ habitId: a.id, date: NOV22, done: false, dirty: 1 })
  })

  it('adds water once however many times the same action is delivered', async () => {
    expect(await applyAction(water('w1', NOV22))).toBe(true)
    expect(await applyAction(water('w1', NOV22))).toBe(false)
    expect(await applyAction(water('w1', NOV22))).toBe(false)
    expect(await getGlasses(NOV22)).toBe(1)
    await applyAction(water('w2', NOV22, 2))
    expect(await getGlasses(NOV22)).toBe(3)
  })

  it('applies to the action date, not today', async () => {
    await applyAction(water('w1', '2026-11-20'))
    expect(await getGlasses('2026-11-20')).toBe(1)
    expect(await getGlasses(NOV22)).toBe(0)
  })

  it('skips a habit deleted or archived since, but still records the action', async () => {
    const gone = await create('habits', habit({ archived: true }))
    await applyAction(toggle('t1', gone.id, NOV22, true))
    await applyAction(toggle('t2', 'no-such-habit', NOV22, true))
    expect(await db.habitLogs.count()).toBe(0)
    expect(await applyAction(toggle('t1', gone.id, NOV22, true))).toBe(false)
  })
})

describe('startWidgetSync', () => {
  let stop: (() => void) | undefined
  // Habits get createdAt from the real clock, and a habit created after the widget's day is not
  // due on it. Pin Date (only Date, so waitFor's timers stay real) to the morning of that day.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 22, 8, 0))
  })
  afterEach(() => {
    stop?.()
    vi.useRealTimers()
  })

  it('pushes today on start', async () => {
    const a = await create('habits', habit())
    const bridge = fakeBridge()
    ;({ stop } = start(bridge))
    await vi.waitFor(() => expect(bridge.last()?.habits[0]?.id).toBe(a.id))
    expect(bridge.last()?.date).toBe(NOV22)
  })

  it('pushes version 2 with the read-only figures', async () => {
    await create('expenses', { date: NOV22, amount: 4_000, category: 'Food' })
    await create('focusSessions', { date: NOV22, startedAt: 1, minutes: 30, taskId: null })
    const bridge = fakeBridge()
    ;({ stop } = start(bridge))
    await vi.waitFor(() => expect(bridge.last()?.spent.minor).toBe(4_000))
    expect(bridge.last()?.v).toBe(2)
    expect(bridge.last()?.focus.minutes).toBe(30)
  })

  it('pushes again when a read-only table changes in the app', async () => {
    const bridge = fakeBridge()
    ;({ stop } = start(bridge))
    await vi.waitFor(() => expect(bridge.setSnapshot).toHaveBeenCalled())
    await create('expenses', { date: NOV22, amount: 2_500, category: 'Food' })
    await vi.waitFor(() => expect(bridge.last()?.spent.minor).toBe(2_500))
    await create('stepLogs', { date: NOV22, steps: 900, source: 'manual' })
    await vi.waitFor(() => expect(bridge.last()?.steps.count).toBe(900))
  })

  it('applies queued taps, then pushes a snapshot that includes them and acks them', async () => {
    const a = await create('habits', habit())
    const bridge = fakeBridge([toggle('t1', a.id, NOV22, true), water('w1', NOV22, 1)])
    ;({ stop } = start(bridge))
    await vi.waitFor(() => expect(bridge.queued()).toBe(0))
    const push = bridge.pushes.find((p) => p.ack.length > 0)
    expect(push?.ack.sort()).toEqual(['t1', 'w1'])
    expect(push?.snapshot.habits[0]?.done).toBe(true)
    expect(push?.snapshot.water.glasses).toBe(1)
  })

  it('does not add a second glass when the ack was lost and the action comes back', async () => {
    const bridge = fakeBridge([water('w1', NOV22)])
    // First run: applies the glass but the native side "crashes" before storing the ack.
    bridge.setSnapshot.mockRejectedValueOnce(new Error('native gone'))
    ;({ stop } = start(bridge))
    await vi.waitFor(() => expect(bridge.setSnapshot).toHaveBeenCalledTimes(1))
    expect(await getGlasses(NOV22)).toBe(1)
    expect(bridge.queued()).toBe(1)
    // The app is reopened: the same action is offered again.
    stop()
    ;({ stop } = start(bridge))
    await vi.waitFor(() => expect(bridge.queued()).toBe(0))
    expect(await getGlasses(NOV22)).toBe(1)
  })

  it('picks up a tap made while the app is open', async () => {
    const bridge = fakeBridge()
    ;({ stop } = start(bridge))
    await vi.waitFor(() => expect(bridge.setSnapshot).toHaveBeenCalled())
    bridge.tap(water('w9', NOV22))
    await vi.waitFor(() => expect(bridge.last()?.water.glasses).toBe(1))
    expect(bridge.queued()).toBe(0)
  })

  it('pushes again when the data changes in the app', async () => {
    const bridge = fakeBridge()
    ;({ stop } = start(bridge))
    await vi.waitFor(() => expect(bridge.setSnapshot).toHaveBeenCalled())
    await setGlasses(NOV22, 5)
    await vi.waitFor(() => expect(bridge.last()?.water.glasses).toBe(5))
  })

  it('drops an action it cannot read instead of keeping it forever', async () => {
    const bridge = fakeBridge([{ id: 'bad', type: 'launchRockets' }])
    ;({ stop } = start(bridge))
    await vi.waitFor(() => expect(bridge.queued()).toBe(0))
  })

  it('moves to the new day on resume once midnight has passed', async () => {
    const a = await create('habits', habit())
    await create('habitLogs', { habitId: a.id, date: NOV22, done: true })
    await setGlasses(NOV22, 6)
    let clock = new Date(2026, 10, 22, 23, 59)
    const bridge = fakeBridge()
    let resume: () => void = () => {}
    stop = startWidgetSync({
      bridge,
      now: () => clock,
      onResume: async (cb) => {
        resume = cb
        return () => {}
      },
    })
    await vi.waitFor(() => expect(bridge.last()?.water.glasses).toBe(6))
    expect(bridge.last()?.habits[0]?.done).toBe(true)

    clock = new Date(2026, 10, 23, 0, 3)
    resume()
    await vi.waitFor(() => expect(bridge.last()?.date).toBe(NOV23))
    expect(bridge.last()?.water.glasses).toBe(0)
    expect(bridge.last()?.habits).toEqual([{ id: a.id, name: 'Read', done: false }])
  })

  it('stops pushing after stop()', async () => {
    const bridge = fakeBridge()
    const run = start(bridge)
    await vi.waitFor(() => expect(bridge.setSnapshot).toHaveBeenCalled())
    run.stop()
    const calls = bridge.setSnapshot.mock.calls.length
    await setGlasses(NOV22, 2)
    await new Promise((r) => setTimeout(r, 400))
    expect(bridge.setSnapshot.mock.calls.length).toBe(calls)
  })
})

describe('msUntilNextDay', () => {
  it('is the time to just after the next local midnight', () => {
    expect(msUntilNextDay(new Date(2026, 10, 22, 23, 59, 0))).toBe(62_000)
    expect(msUntilNextDay(new Date(2026, 10, 22, 0, 0, 0))).toBe(24 * 3600_000 + 2_000)
  })
})

describe('on the web', () => {
  it('does nothing and never touches the plugin', async () => {
    const stop = await startNativeWidgetSync()
    expect(capacitor.registerPlugin).not.toHaveBeenCalled()
    expect(stop()).toBeUndefined()
  })
})

describe('in the Android app', () => {
  afterEach(() => {
    delete (window as { Capacitor?: unknown }).Capacitor
  })

  it('pushes a snapshot even though the plugin answers every property, then included', async () => {
    ;(window as { Capacitor?: unknown }).Capacitor = { isNativePlatform: () => true }
    const fake = fakeBridge()
    // Like Capacitor's registerPlugin: a Proxy where any unknown name (such as `then`) is a native
    // method that throws "not implemented". Resolving a promise with it must not call `then`.
    const proxy = new Proxy(fake, {
      get(target, prop) {
        if (prop in target) return target[prop as keyof typeof target]
        return () => {
          throw new Error(`"WidgetBridge.${String(prop)}()" is not implemented on android`)
        }
      },
    })
    capacitor.registerPlugin.mockReturnValue(proxy)

    const stop = await startNativeWidgetSync()
    await vi.waitFor(() => expect(fake.setSnapshot).toHaveBeenCalled())
    stop()
  })
})

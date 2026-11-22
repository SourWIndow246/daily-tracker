import { describe, expect, it } from 'vitest'
import { DEFAULT_REMINDERS } from './reminders'
import type {
  PlanHabit,
  PlanHabitLog,
  PlanInputs,
  PlanMedication,
  PlanMedLog,
} from './reminders.inputs'
import {
  HORIZON_DAYS,
  MAX_PENDING,
  PLANNED_ID_LIST,
  ROUTE_MEDS,
  budget,
  habitId,
  isPlannedId,
  medId,
  medTitle,
  planReminders,
  toNotifications,
  type PlannedReminder,
} from './reminders.plan'
import type { Reminder } from './types'

// Friday 20 November 2026, 08:00 local. (2026-11-20 is a Friday: getDay() = 5.)
const NOW = new Date(2026, 10, 20, 8, 0)
const TODAY = '2026-11-20'
const TOMORROW = '2026-11-21'
const CREATED = new Date(2026, 0, 1).getTime()

const reminders = (on: number[], patch: Partial<Record<number, Partial<Reminder>>> = {}) =>
  DEFAULT_REMINDERS.map((r) => ({ ...r, enabled: on.includes(r.id), ...patch[r.id] }))

const habit = (id: string, over: Partial<PlanHabit> = {}): PlanHabit => ({
  id,
  name: id,
  archived: false,
  order: 0,
  createdAt: CREATED,
  schedule: { kind: 'daily' },
  reminderTime: '07:00',
  ...over,
})
const med = (id: string, times: string[], over: Partial<PlanMedication> = {}): PlanMedication => ({
  id,
  name: id,
  times,
  archived: false,
  order: 0,
  ...over,
})
const hlog = (habitId: string, date: string, over: Partial<PlanHabitLog> = {}): PlanHabitLog => ({
  habitId,
  date,
  done: true,
  ...over,
})
const mlog = (medicationId: string, date: string, slot: number): PlanMedLog => ({
  medicationId,
  date,
  slot,
  taken: true,
})

const inputs = (over: Partial<PlanInputs> = {}): PlanInputs => ({
  now: NOW,
  reminders: reminders([]),
  medicineReminders: true,
  skipIfLogged: true,
  waterGoal: 8,
  weekStartsOn: 1,
  habits: [],
  habitLogs: [],
  medications: [],
  medLogs: [],
  pauses: [],
  moodDates: [],
  sleepDates: [],
  waterGlasses: {},
  ...over,
})

const plan = (over: Partial<PlanInputs> = {}, opts?: Parameters<typeof planReminders>[1]) =>
  planReminders(inputs(over), opts)
const titles = (over: Partial<PlanInputs>, day = 0) =>
  plan(over)
    .items.filter((i) => i.day === day)
    .map((i) => i.title)
const hhmm = (d: Date) =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

describe('what gets planned', () => {
  it('plans nothing when nothing is on', () => {
    expect(plan().items).toEqual([])
  })

  it('plans today (remaining) plus the next two days as one-shot times', () => {
    const p = plan({ reminders: reminders([1, 2]) })
    expect(p.items.map((i) => `${i.day} ${hhmm(i.at)} ${i.title}`)).toEqual([
      '0 09:00 Morning check-in',
      '0 21:00 Evening log',
      '1 09:00 Morning check-in',
      '1 21:00 Evening log',
      '2 09:00 Morning check-in',
      '2 21:00 Evening log',
    ])
    expect(p.fullDays).toBe(HORIZON_DAYS)
  })

  it('leaves out times that have passed or are about to fire', () => {
    const late = plan({ reminders: reminders([1, 2]), now: new Date(2026, 10, 20, 21, 0, 0) })
    expect(late.items.filter((i) => i.day === 0)).toEqual([])
    const justBefore = plan({
      reminders: reminders([1]),
      now: new Date(2026, 10, 20, 8, 59, 58),
    })
    expect(justBefore.items.some((i) => i.day === 0)).toBe(false)
    const ok = plan({ reminders: reminders([1]), now: new Date(2026, 10, 20, 8, 59, 50) })
    expect(ok.items.some((i) => i.day === 0)).toBe(true)
  })

  it('rolls over at midnight: planning from tomorrow starts from tomorrow', () => {
    const p = plan({ reminders: reminders([1]), now: new Date(2026, 10, 21, 0, 0, 5) })
    expect(p.items.map((i) => i.day)).toEqual([0, 1, 2])
    expect(p.items[0]?.at).toEqual(new Date(2026, 10, 21, 9, 0))
  })

  it('skips malformed times and keeps the user labels', () => {
    const p = plan({
      reminders: reminders([1, 2], { 1: { time: 'nope' }, 2: { label: 'Log it', body: 'b' } }),
    })
    expect(p.items.every((i) => i.title === 'Log it' && i.body === 'b')).toBe(true)
  })

  it('plans water slots from the window and caps nothing below the budget', () => {
    const p = plan({ reminders: reminders([3]) }, { horizonDays: 1 })
    expect(p.items.map((i) => hhmm(i.at))).toEqual([
      '09:00',
      '10:30',
      '12:00',
      '13:30',
      '15:00',
      '16:30',
      '18:00',
      '19:30',
      '21:00',
    ])
    expect(p.items.every((i) => i.kind === 'water')).toBe(true)
  })
})

describe('habit reminders', () => {
  it('fires at the habit time with the name whole in the text', () => {
    const name = 'Meditate for twenty minutes before the morning rush starts'
    const p = plan({ habits: [habit('h1', { name })] })
    expect(p.items[0]).toMatchObject({ kind: 'habit', title: `Time for ${name}`, route: '/' })
    expect(hhmm(p.items[0]?.at as Date)).toBe('07:00')
    // 07:00 today is behind us at 08:00, so the first one is tomorrow's.
    expect(p.items[0]?.day).toBe(1)
  })

  it('ignores habits without a time, archived habits, and habits not made yet', () => {
    const p = plan({
      habits: [
        habit('none', { reminderTime: undefined }),
        habit('old', { archived: true }),
        habit('future', { createdAt: new Date(2026, 10, 22).getTime() }),
      ],
    })
    expect(p.items.map((i) => `${i.day}:${i.title}`)).toEqual(['2:Time for future'])
  })

  it('is skipped when the habit is done or skipped today, but not tomorrow', () => {
    const habits = [habit('a', { reminderTime: '23:00' }), habit('b', { reminderTime: '23:00' })]
    const p = plan({
      habits,
      habitLogs: [hlog('a', TODAY), hlog('b', TODAY, { done: false, skipped: true })],
    })
    expect(p.items.filter((i) => i.day === 0)).toEqual([])
    expect(p.items.filter((i) => i.day === 1)).toHaveLength(2)
  })

  it('still reminds about a logged habit when "skip if logged" is off', () => {
    const p = plan({
      skipIfLogged: false,
      habits: [habit('a', { reminderTime: '23:00' })],
      habitLogs: [hlog('a', TODAY)],
    })
    expect(p.items.filter((i) => i.day === 0)).toHaveLength(1)
  })

  it('is not skipped by an un-done log', () => {
    const p = plan({
      habits: [habit('a', { reminderTime: '23:00' })],
      habitLogs: [hlog('a', TODAY, { done: false })],
    })
    expect(p.items.filter((i) => i.day === 0)).toHaveLength(1)
  })

  it('skips a weekly habit that already met its target this week', () => {
    // Week of Mon 16 Nov: done Mon and Wed, target 2. Friday and Saturday are off; next Monday is due again.
    const weekly = habit('w', {
      reminderTime: '23:00',
      schedule: { kind: 'weekly', timesPerWeek: 2 },
    })
    const logs = [hlog('w', '2026-11-16'), hlog('w', '2026-11-18')]
    const p = plan({ habits: [weekly], habitLogs: logs }, { horizonDays: 3 })
    expect(p.items).toEqual([])
    const notMet = plan({ habits: [weekly], habitLogs: logs.slice(0, 1) }, { horizonDays: 2 })
    expect(notMet.items.map((i) => i.day)).toEqual([0, 1])
  })

  it('counts the week from the week start setting', () => {
    const weekly = habit('w', {
      reminderTime: '23:00',
      schedule: { kind: 'weekly', timesPerWeek: 2 },
    })
    // Sunday 15 and Monday 16 are in the week that starts Sunday, so the target is met on Friday;
    // with weeks starting Monday, only Monday counts.
    const logs = [hlog('w', '2026-11-15'), hlog('w', '2026-11-16')]
    expect(
      plan({ habits: [weekly], habitLogs: logs, weekStartsOn: 0 }, { horizonDays: 1 }).items,
    ).toEqual([])
    expect(
      plan({ habits: [weekly], habitLogs: logs, weekStartsOn: 1 }, { horizonDays: 1 }).items,
    ).toHaveLength(1)
  })

  it('a new week reminds again', () => {
    const weekly = habit('w', {
      reminderTime: '23:00',
      schedule: { kind: 'weekly', timesPerWeek: 1 },
    })
    // Sunday 22 still belongs to the week (Mon 16 to Sun 22) that was met on Wednesday; Mon 23 and Tue 24 do not.
    const p = plan(
      { habits: [weekly], habitLogs: [hlog('w', '2026-11-18')], now: new Date(2026, 10, 22, 8, 0) },
      { horizonDays: 3 },
    )
    expect(p.items.map((i) => i.day)).toEqual([1, 2])
  })

  it('skips rest days (weekday list, 0 = Sunday)', () => {
    // 20 Nov is a Friday (5); rest on Friday and Sunday (0 -> the 22nd).
    const p = plan({ habits: [habit('r', { reminderTime: '23:00', restDays: [5, 0] })] })
    expect(p.items.map((i) => i.day)).toEqual([1])
  })

  it('skips days inside a pause, open-ended or closed', () => {
    const habits = [habit('p', { reminderTime: '23:00' })]
    const open = plan({ habits, pauses: [{ from: TOMORROW, until: null }] })
    expect(open.items.map((i) => i.day)).toEqual([0])
    const closed = plan({ habits, pauses: [{ from: TODAY, until: TOMORROW }] })
    expect(closed.items.map((i) => i.day)).toEqual([2])
    const before = plan({ habits, pauses: [{ from: '2026-11-01', until: '2026-11-19' }] })
    expect(before.items.map((i) => i.day)).toEqual([0, 1, 2])
  })

  it('rest days and pauses hold even with "skip if logged" off', () => {
    const p = plan({
      skipIfLogged: false,
      habits: [habit('r', { reminderTime: '23:00', restDays: [5] })],
      pauses: [{ from: TOMORROW, until: TOMORROW }],
    })
    expect(p.items.map((i) => i.day)).toEqual([2])
  })

  it('a pause does not silence medicine', () => {
    const p = plan({
      medications: [med('m', ['23:00'])],
      pauses: [{ from: TODAY, until: null }],
    })
    expect(p.items.filter((i) => i.kind === 'med')).toHaveLength(3)
  })
})

describe('medicine reminders', () => {
  const vit = med('d3', ['08:30', '20:00'], { name: 'Vitamin D', dose: '1000 IU' })

  it('plans one per dose time with "name · dose" and the meds route', () => {
    const p = plan({ medications: [vit] }, { horizonDays: 1 })
    expect(p.items.map((i) => [hhmm(i.at), i.title, i.route])).toEqual([
      ['08:30', 'Vitamin D · 1000 IU', ROUTE_MEDS],
      ['20:00', 'Vitamin D · 1000 IU', ROUTE_MEDS],
    ])
    expect(medTitle({ name: 'Iron' })).toBe('Iron')
    expect(medTitle({ name: 'Iron', dose: '  ' })).toBe('Iron')
  })

  it('skips archived medicines and honours the master switch', () => {
    expect(plan({ medications: [{ ...vit, archived: true }] }).items).toEqual([])
    expect(plan({ medications: [vit], medicineReminders: false }).items).toEqual([])
  })

  it('skips only the dose slot that was taken today', () => {
    const p = plan({ medications: [vit], medLogs: [mlog('d3', TODAY, 1)] }, { horizonDays: 2 })
    expect(p.items.map((i) => `${i.day} ${hhmm(i.at)}`)).toEqual(['0 08:30', '1 08:30', '1 20:00'])
  })

  it('a taken log for another day or medicine does not skip', () => {
    const p = plan(
      { medications: [vit], medLogs: [mlog('d3', '2026-11-19', 0), mlog('other', TODAY, 0)] },
      { horizonDays: 1 },
    )
    expect(p.items).toHaveLength(2)
  })

  it('"skip if logged" off keeps a taken dose', () => {
    const p = plan(
      { medications: [vit], medLogs: [mlog('d3', TODAY, 0)], skipIfLogged: false },
      { horizonDays: 1 },
    )
    expect(p.items).toHaveLength(2)
  })

  it('does not truncate a long name', () => {
    const name = 'Calcium with magnesium and zinc, chewable'
    const p = plan({ medications: [med('c', ['23:00'], { name, dose: '2 tablets' })] })
    expect(p.items[0]?.title).toBe(`${name} · 2 tablets`)
  })
})

describe('skip if logged: check-ins and water', () => {
  const on = reminders([1, 2, 3])

  it('morning check-in is skipped once mood or sleep is logged today', () => {
    expect(titles({ reminders: on })).toContain('Morning check-in')
    expect(titles({ reminders: on, moodDates: [TODAY] })).not.toContain('Morning check-in')
    expect(titles({ reminders: on, sleepDates: [TODAY] })).not.toContain('Morning check-in')
    // Yesterday's log does not count; tomorrow's morning is still planned.
    expect(titles({ reminders: on, moodDates: ['2026-11-19'] })).toContain('Morning check-in')
    expect(titles({ reminders: on, moodDates: [TODAY] }, 1)).toContain('Morning check-in')
  })

  it('evening log needs mood and every due habit logged to be skipped', () => {
    const habits = [
      habit('a', { reminderTime: undefined }),
      habit('b', { reminderTime: undefined }),
    ]
    const all = [hlog('a', TODAY), hlog('b', TODAY, { done: false, skipped: true })]
    const evening = (o: Partial<PlanInputs>) =>
      titles({ reminders: on, ...o }).includes('Evening log')
    expect(evening({ habits, habitLogs: all })).toBe(true) // no mood yet
    expect(evening({ habits, moodDates: [TODAY] })).toBe(true) // habits not logged
    expect(evening({ habits, moodDates: [TODAY], habitLogs: all.slice(0, 1) })).toBe(true)
    expect(evening({ habits, moodDates: [TODAY], habitLogs: all })).toBe(false)
    expect(evening({ moodDates: [TODAY] })).toBe(false) // no habits at all: mood alone
  })

  it('evening log ignores habits that are not due today', () => {
    const habits = [
      habit('rest', { restDays: [5], reminderTime: undefined }),
      habit('gone', { archived: true, reminderTime: undefined }),
      habit('wk', {
        schedule: { kind: 'weekly', timesPerWeek: 1 },
        reminderTime: undefined,
      }),
    ]
    const logs = [hlog('wk', '2026-11-17')]
    const t = titles({ reminders: on, habits, habitLogs: logs, moodDates: [TODAY] })
    expect(t).not.toContain('Evening log')
    const paused = titles({
      reminders: on,
      habits: [habit('p', { reminderTime: undefined })],
      pauses: [{ from: TODAY, until: null }],
      moodDates: [TODAY],
    })
    expect(paused).not.toContain('Evening log')
  })

  it('"skip if logged" off never skips check-ins', () => {
    expect(
      titles({ reminders: on, moodDates: [TODAY], sleepDates: [TODAY], skipIfLogged: false }),
    ).toEqual(expect.arrayContaining(['Morning check-in', 'Evening log']))
  })

  it('water stops for today once the goal is met, not before, and resumes tomorrow', () => {
    const water = (glasses: number, day = 0) =>
      plan({ reminders: reminders([3]), waterGlasses: { [TODAY]: glasses } }).items.filter(
        (i) => i.day === day,
      ).length
    expect(water(7)).toBeGreaterThan(0)
    expect(water(8)).toBe(0)
    expect(water(12)).toBe(0)
    expect(water(8, 1)).toBeGreaterThan(0)
    const off = plan({
      reminders: reminders([3]),
      waterGlasses: { [TODAY]: 8 },
      skipIfLogged: false,
    })
    expect(off.items.some((i) => i.day === 0)).toBe(true)
  })
})

describe('notification ids', () => {
  const big = (): Partial<PlanInputs> => ({
    reminders: reminders([1, 2, 3]),
    habits: Array.from({ length: 5 }, (_, i) =>
      habit(`h${i}`, { order: i, reminderTime: '22:00' }),
    ),
    medications: [med('m1', ['09:00', '14:00']), med('m2', ['10:00'], { order: 1 })],
  })

  it('are unique within a plan and inside the owned ranges', () => {
    const ids = plan(big()).items.map((i) => i.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.every(isPlannedId)).toBe(true)
  })

  it('are stable: the same data gives the same ids, and logging one thing does not shift the others', () => {
    const a = plan(big()).items
    const b = plan(big()).items
    expect(a.map((i) => i.id)).toEqual(b.map((i) => i.id))
    const logged = plan({ ...big(), habitLogs: [hlog('h1', TODAY)] }).items
    const byKey = (items: PlannedReminder[]) => new Map(items.map((i) => [i.id, i.title]))
    // Freed budget may let water in; every habit, dose and check-in keeps its id.
    const essentials = logged.filter((i) => i.kind !== 'water')
    for (const i of essentials) expect(byKey(a).get(i.id)).toBe(i.title)
  })

  it('follow the documented ranges: habits 1000-1499, meds 2000-2499, water 400-549, check-ins 100-149', () => {
    const items = plan(big()).items
    for (const i of items) {
      const range = {
        habit: [1000, 1499],
        med: [2000, 2499],
        water: [400, 549],
        checkin: [100, 149],
      }[i.kind]
      expect(i.id).toBeGreaterThanOrEqual(range[0] ?? 0)
      expect(i.id).toBeLessThanOrEqual(range[1] ?? 0)
    }
    expect(habitId(0, 0)).toBe(1000)
    expect(habitId(2, 5)).toBe(1205)
    expect(medId(1, 3)).toBe(2103)
  })

  it('never use the legacy ids (1-3, 300-339), so cancelling theirs and ours never clash', () => {
    expect(PLANNED_ID_LIST.some((id) => id <= 3 || (id >= 300 && id <= 339))).toBe(false)
    expect(isPlannedId(1)).toBe(false)
    expect(isPlannedId(300)).toBe(false)
    expect(isPlannedId(1500)).toBe(false)
    expect(isPlannedId(2500)).toBe(false)
    expect(isPlannedId(99)).toBe(false)
    expect(new Set(PLANNED_ID_LIST).size).toBe(PLANNED_ID_LIST.length)
  })

  it('give each day its own block', () => {
    const items = plan(big()).items
    const idsOf = (day: number) => new Set(items.filter((i) => i.day === day).map((i) => i.id))
    expect([...idsOf(0)].some((id) => idsOf(1).has(id))).toBe(false)
  })
})

describe('the budget', () => {
  const item = (
    kind: PlannedReminder['kind'],
    day: number,
    hour: number,
    id: number,
  ): PlannedReminder => ({
    id,
    kind,
    day,
    at: new Date(2026, 10, 20 + day, hour, 0),
    title: `${kind}${id}`,
    body: '',
    route: '/',
  })

  it('never holds more than the cap, whatever is asked for', () => {
    const many = {
      reminders: reminders([1, 2, 3], { 3: { time: '00:00', until: '23:59', everyMinutes: 30 } }),
      habits: Array.from({ length: 30 }, (_, i) =>
        habit(`h${i}`, { order: i, reminderTime: '23:00' }),
      ),
      medications: [med('m', ['08:30', '12:00', '20:00'])],
    }
    const p = plan({ ...many, now: new Date(2026, 10, 20, 0, 0) })
    expect(p.items.length).toBe(MAX_PENDING)
    expect(p.dropped).toBeGreaterThan(0)
    expect(toNotifications(p)).toHaveLength(MAX_PENDING)
  })

  it('keeps medicine before habits before check-ins before water on the same day', () => {
    const items = [
      item('water', 0, 9, 1),
      item('checkin', 0, 9, 2),
      item('habit', 0, 9, 3),
      item('med', 0, 9, 4),
    ]
    expect(budget(items, 2).kept.map((i) => i.kind)).toEqual(['med', 'habit'])
    expect(budget(items, 3).dropped.map((i) => i.kind)).toEqual(['water'])
  })

  it('keeps earlier times first within a kind', () => {
    const items = [item('habit', 0, 20, 1), item('habit', 0, 7, 2), item('habit', 0, 12, 3)]
    expect(budget(items, 2).kept.map((i) => i.id)).toEqual([2, 3])
  })

  it("gives today before tomorrow, but tomorrow's medicine before today's water", () => {
    const items = [
      item('water', 0, 10, 1),
      item('med', 1, 8, 2),
      item('habit', 1, 8, 3),
      item('checkin', 0, 21, 4),
      item('water', 1, 10, 5),
    ]
    expect(
      budget(items, 4)
        .kept.map((i) => i.id)
        .sort(),
    ).toEqual([1, 2, 3, 4])
    expect(
      budget(items, 3)
        .kept.map((i) => i.id)
        .sort(),
    ).toEqual([2, 3, 4])
  })

  it('squeezed by habits: today is kept whole, later days lose, and fullDays says so', () => {
    const habits = Array.from({ length: 30 }, (_, i) =>
      habit(`h${i}`, { order: i, reminderTime: '09:00' }),
    )
    const p = plan({ habits, reminders: reminders([1, 2]) })
    // 30 habits a day: today 30 + check-ins 2 = 32, tomorrow gets the 16 that are left.
    expect(p.items).toHaveLength(MAX_PENDING)
    expect(p.items.filter((i) => i.day === 0)).toHaveLength(32)
    expect(p.items.filter((i) => i.day === 1)).toHaveLength(16)
    expect(p.items.filter((i) => i.day === 2)).toHaveLength(0)
    expect(p.fullDays).toBe(1)
  })

  it('water is cut to make room for essentials on later days, never the other way round', () => {
    const p = plan({
      now: new Date(2026, 10, 20, 0, 0),
      reminders: reminders([3], { 3: { time: '00:00', until: '23:00', everyMinutes: 60 } }),
      medications: [med('m', ['08:00', '12:00', '16:00', '20:00'])],
    })
    expect(p.items.length).toBe(MAX_PENDING)
    // All 12 doses over three days survive.
    expect(p.items.filter((i) => i.kind === 'med')).toHaveLength(12)
    expect(p.fullDays).toBe(HORIZON_DAYS)
  })

  it('a lighter load leaves all days whole and fullDays at the horizon', () => {
    const p = plan({
      reminders: reminders([1, 2, 3]),
      habits: [habit('a'), habit('b')],
      medications: [med('m', ['08:30', '20:00'])],
    })
    expect(p.items.length).toBeLessThanOrEqual(MAX_PENDING)
    expect(p.fullDays).toBe(HORIZON_DAYS)
  })

  it('orders the result by time', () => {
    const p = plan({
      reminders: reminders([1, 2, 3]),
      habits: [habit('a', { reminderTime: '15:00' })],
      medications: [med('m', ['08:30', '20:00'])],
    })
    const ts = p.items.map((i) => i.at.getTime())
    expect(ts).toEqual([...ts].sort((a, b) => a - b))
  })
})

describe('notification payloads', () => {
  it('are one-shot (at, not on), idle-safe, on the reminders channel, with a tap route', () => {
    const p = plan({ medications: [med('d3', ['23:00'], { name: 'Vitamin D', dose: '1000 IU' })] })
    const [first] = toNotifications(p)
    expect(first).toEqual({
      id: 2000,
      title: 'Vitamin D · 1000 IU',
      body: 'Time for your dose',
      channelId: 'reminders',
      smallIcon: 'ic_stat_reminder',
      schedule: { at: new Date(2026, 10, 20, 23, 0), allowWhileIdle: true },
      extra: { route: ROUTE_MEDS, kind: 'med' },
    })
  })
})

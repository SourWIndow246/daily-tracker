/**
 * Decides which notifications the phone should hold, as a pure function of the data.
 *
 * Repeating alarms cannot skip a day, so reminders are concrete one-shot notifications for a rolling
 * window (today's remaining times plus the next days), rebuilt whenever the data changes. Android
 * caps pending alarms per app (about 50), so the window is budgeted: medicine, then habits, then the
 * check-ins, then water, with later days only getting what room is left. Nothing here touches the
 * database, the clock (beyond `inputs.now`) or Capacitor.
 */
import { addDays, fromKey, toKey, weekRange } from './dates'
import type { PlanHabit, PlanInputs, PlanMedication } from './reminders.inputs'
import {
  REMINDER_CHANNEL_ID,
  REMINDER_SMALL_ICON,
  WATER_ID,
  parseTime,
  waterSlots,
} from './reminders'
import type { DateKey, Reminder } from './types'

/** Hard cap on notifications held at once (Android allows about 50 pending alarms per app). */
export const MAX_PENDING = 48
/** Days planned ahead, today included. Three keeps reminders alive through two days without opening the app. */
export const HORIZON_DAYS = 3
/** A time this close to now (or earlier) is not scheduled: it would fire at once, or already has. */
const LEAD_MS = 5000

export const ROUTE_TODAY = '/'
/** Where a dose reminder lands: Today, scrolled to the medicine card (hash read by that card). */
export const ROUTE_MEDS = '/#meds'

// ---- Notification ids -----------------------------------------------------------------------
// Ids 1 to 3 and 300 to 339 belong to the old repeating reminders (cancelled once, see REMINDER_IDS in
// reminders.ts). Each new range holds one block per day offset, so a day's ids never collide.
export const MAX_DAY_OFFSETS = 5
export const CHECKIN_ID_BASE = 100 // + day * 10 + (0 morning, 1 evening)
export const WATER_DAY_ID_BASE = 400 // + day * 30 + slot (slot < 24)
export const HABIT_ID_BASE = 1000 // + day * 100 + habit index (0 to 99) -> 1000..1499
export const MED_ID_BASE = 2000 // + day * 100 + dose index (0 to 99) -> 2000..2499
const HABIT_SLOTS = 100
const MED_SLOTS = 100

export const checkinId = (day: number, n: 0 | 1) => CHECKIN_ID_BASE + day * 10 + n
export const waterId = (day: number, slot: number) => WATER_DAY_ID_BASE + day * 30 + slot
export const habitId = (day: number, index: number) => HABIT_ID_BASE + day * HABIT_SLOTS + index
export const medId = (day: number, index: number) => MED_ID_BASE + day * MED_SLOTS + index

/** Whether a notification id is one the planner schedules (so it may cancel it). */
export function isPlannedId(id: number): boolean {
  return (
    (id >= CHECKIN_ID_BASE && id < CHECKIN_ID_BASE + MAX_DAY_OFFSETS * 10) ||
    (id >= WATER_DAY_ID_BASE && id < WATER_DAY_ID_BASE + MAX_DAY_OFFSETS * 30) ||
    (id >= HABIT_ID_BASE && id < HABIT_ID_BASE + MAX_DAY_OFFSETS * HABIT_SLOTS) ||
    (id >= MED_ID_BASE && id < MED_ID_BASE + MAX_DAY_OFFSETS * MED_SLOTS)
  )
}

/** Every id the planner can ever use, for a blunt cancel when the plugin cannot list pending ones. */
export const PLANNED_ID_LIST: readonly number[] = (() => {
  const out: number[] = []
  for (let day = 0; day < MAX_DAY_OFFSETS; day++) {
    out.push(checkinId(day, 0), checkinId(day, 1))
    for (let s = 0; s < 24; s++) out.push(waterId(day, s))
    for (let i = 0; i < HABIT_SLOTS; i++) out.push(habitId(day, i))
    for (let i = 0; i < MED_SLOTS; i++) out.push(medId(day, i))
  }
  return out
})()

// ---- Output -------------------------------------------------------------------------------

export type ReminderKind = 'med' | 'habit' | 'checkin' | 'water'

export interface PlannedReminder {
  id: number
  kind: ReminderKind
  /** When it fires (local time). */
  at: Date
  /** 0 = today, 1 = tomorrow, ... */
  day: number
  title: string
  body: string
  /** Where a tap lands. */
  route: string
}

export interface ReminderPlan {
  /** What to schedule, earliest first. At most MAX_PENDING. */
  items: PlannedReminder[]
  /** Candidates left out for lack of room. */
  dropped: number
  /**
   * Leading days (today first) whose habit, medicine and check-in reminders all fit. Below
   * HORIZON_DAYS the budget cut the window short, so opening the app daily matters.
   */
  fullDays: number
}

// ---- Skip rules ---------------------------------------------------------------------------

const hasDate = (dates: readonly DateKey[], date: DateKey) => dates.includes(date)

function paused(inp: PlanInputs, date: DateKey): boolean {
  return inp.pauses.some((p) => date >= p.from && (p.until === null || date <= p.until))
}

function weeklyMet(inp: PlanInputs, h: PlanHabit, date: DateKey): boolean {
  if (h.schedule.kind !== 'weekly') return false
  const { from, to } = weekRange(date, inp.weekStartsOn)
  const done = new Set(
    inp.habitLogs
      .filter((l) => l.habitId === h.id && l.done && l.date >= from && l.date <= to)
      .map((l) => l.date),
  )
  return done.size >= h.schedule.timesPerWeek
}

/** Never due: archived, not made yet, a rest day, or the person is paused. Holds with "skip if logged" off too. */
function offDuty(inp: PlanInputs, h: PlanHabit, date: DateKey): boolean {
  if (h.archived) return true
  if (date < toKey(new Date(h.createdAt))) return true
  if (h.restDays?.includes(fromKey(date).getDay())) return true
  return paused(inp, date)
}

function habitLogged(inp: PlanInputs, h: PlanHabit, date: DateKey): boolean {
  return inp.habitLogs.some((l) => l.habitId === h.id && l.date === date && (l.done || l.skipped))
}

const timeOn = (date: DateKey, hour: number, minute: number): Date => {
  const d = fromKey(date)
  d.setHours(hour, minute, 0, 0)
  return d
}

// ---- Candidates ---------------------------------------------------------------------------

function reminderItem(
  r: Reminder,
  day: number,
  date: DateKey,
  t: { hour: number; minute: number },
  id: number,
  kind: ReminderKind,
): PlannedReminder {
  return {
    id,
    kind,
    day,
    at: timeOn(date, t.hour, t.minute),
    title: r.label,
    body: r.body,
    route: ROUTE_TODAY,
  }
}

function checkins(inp: PlanInputs, day: number, date: DateKey): PlannedReminder[] {
  const out: PlannedReminder[] = []
  const dueHabits = inp.habits.filter((h) => !offDuty(inp, h, date) && !weeklyMet(inp, h, date))
  const moodLogged = hasDate(inp.moodDates, date)
  for (const r of inp.reminders) {
    if (!r.enabled || r.id === WATER_ID) continue
    const t = parseTime(r.time)
    if (!t) continue
    if (inp.skipIfLogged) {
      if (r.id === 1 && (moodLogged || hasDate(inp.sleepDates, date))) continue
      if (r.id === 2 && moodLogged && dueHabits.every((h) => habitLogged(inp, h, date))) continue
    }
    out.push(reminderItem(r, day, date, t, checkinId(day, r.id === 1 ? 0 : 1), 'checkin'))
  }
  return out
}

function water(inp: PlanInputs, day: number, date: DateKey): PlannedReminder[] {
  const r = inp.reminders.find((x) => x.id === WATER_ID)
  if (!r?.enabled) return []
  if (inp.skipIfLogged && (inp.waterGlasses[date] ?? 0) >= inp.waterGoal) return []
  return waterSlots(r).map((t, i) => reminderItem(r, day, date, t, waterId(day, i), 'water'))
}

function habits(inp: PlanInputs, day: number, date: DateKey): PlannedReminder[] {
  const withTime = inp.habits
    .filter((h) => h.reminderTime !== undefined)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .slice(0, HABIT_SLOTS)
  const out: PlannedReminder[] = []
  withTime.forEach((h, index) => {
    const t = h.reminderTime ? parseTime(h.reminderTime) : null
    if (!t || offDuty(inp, h, date)) return
    if (inp.skipIfLogged && (weeklyMet(inp, h, date) || habitLogged(inp, h, date))) return
    out.push({
      id: habitId(day, index),
      kind: 'habit',
      day,
      at: timeOn(date, t.hour, t.minute),
      title: `Time for ${h.name}`,
      body: 'Tap to open today',
      route: ROUTE_TODAY,
    })
  })
  return out
}

/** "Vitamin D · 1000 IU", or the bare name when there is no dose. */
export const medTitle = (m: Pick<PlanMedication, 'name' | 'dose'>) =>
  m.dose?.trim() ? `${m.name} · ${m.dose.trim()}` : m.name

function meds(inp: PlanInputs, day: number, date: DateKey): PlannedReminder[] {
  if (!inp.medicineReminders) return []
  const out: PlannedReminder[] = []
  let index = 0
  const live = inp.medications
    .filter((m) => !m.archived)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  for (const m of live) {
    m.times.forEach((time, slot) => {
      const i = index++
      const t = parseTime(time)
      if (!t || i >= MED_SLOTS) return
      const taken = inp.medLogs.some(
        (l) => l.medicationId === m.id && l.date === date && l.slot === slot && l.taken,
      )
      if (inp.skipIfLogged && taken) return
      out.push({
        id: medId(day, i),
        kind: 'med',
        day,
        at: timeOn(date, t.hour, t.minute),
        title: medTitle(m),
        body: 'Time for your dose',
        route: ROUTE_MEDS,
      })
    })
  }
  return out
}

// ---- Budget -------------------------------------------------------------------------------

const KIND_RANK: Record<ReminderKind, number> = { med: 0, habit: 1, checkin: 2, water: 3 }

/**
 * Keep the `cap` most important candidates. Order of importance: today's medicine, habits and
 * check-ins; then tomorrow's of those together with today's water; then the day after's together
 * with tomorrow's water; and so on. Within a level: medicine, habits, check-ins, water, then earliest first.
 */
export function budget(
  items: readonly PlannedReminder[],
  cap = MAX_PENDING,
): { kept: PlannedReminder[]; dropped: PlannedReminder[] } {
  const level = (i: PlannedReminder) => i.day + (i.kind === 'water' ? 1 : 0)
  const ranked = [...items].sort(
    (a, b) =>
      level(a) - level(b) ||
      KIND_RANK[a.kind] - KIND_RANK[b.kind] ||
      a.at.getTime() - b.at.getTime() ||
      a.id - b.id,
  )
  return { kept: ranked.slice(0, cap), dropped: ranked.slice(cap) }
}

/** Build the plan: today's remaining reminders plus the next days, skip rules applied, budgeted. */
export function planReminders(
  inp: PlanInputs,
  opts: { horizonDays?: number; cap?: number } = {},
): ReminderPlan {
  const horizon = Math.min(opts.horizonDays ?? HORIZON_DAYS, MAX_DAY_OFFSETS)
  const today = toKey(inp.now)
  const earliest = inp.now.getTime() + LEAD_MS
  const all: PlannedReminder[] = []
  for (let day = 0; day < horizon; day++) {
    const date = addDays(today, day)
    all.push(...meds(inp, day, date), ...habits(inp, day, date), ...checkins(inp, day, date))
    all.push(...water(inp, day, date))
  }
  const upcoming = all.filter((i) => i.at.getTime() >= earliest)
  const { kept, dropped } = budget(upcoming, opts.cap ?? MAX_PENDING)
  const items = kept.sort((a, b) => a.at.getTime() - b.at.getTime() || a.id - b.id)
  let fullDays = 0
  while (fullDays < horizon && !dropped.some((d) => d.day === fullDays && d.kind !== 'water')) {
    fullDays++
  }
  return { items, dropped: dropped.length, fullDays }
}

// ---- Payloads -----------------------------------------------------------------------------

/** One entry of `LocalNotifications.schedule({ notifications })`. */
export interface PlannedNotification {
  id: number
  title: string
  body: string
  channelId: string
  smallIcon: string
  schedule: { at: Date; allowWhileIdle: true }
  /** Where a tap should land. */
  extra: { route: string; kind: ReminderKind }
}

export function toNotifications(plan: ReminderPlan): PlannedNotification[] {
  return plan.items.map((i) => ({
    id: i.id,
    title: i.title,
    body: i.body,
    channelId: REMINDER_CHANNEL_ID,
    smallIcon: REMINDER_SMALL_ICON,
    schedule: { at: i.at, allowWhileIdle: true },
    extra: { route: i.route, kind: i.kind },
  }))
}

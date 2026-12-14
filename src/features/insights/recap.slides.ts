import { fromKey } from '@/core/dates'
import { formatMoney } from '@/core/settings'
import { plural } from '@/ui/plural'
import type { Recap } from './recap.logic'

/** One full-screen slide of the recap. Only months with data for it get one. */
export interface RecapSlide {
  id: string
  kicker: string
  /** The big number, counted up on screen. */
  value: number
  /** Formats the counted number each frame. */
  format: (n: number) => string
  /** A sentence shown big instead of a number (the "what affects what" slide). */
  statement?: string
  /** What the number is, in a few words. */
  caption: string
  /** One supporting line. */
  detail?: string
  /** Minor units under the month's budgets (money slide only). Shown as a stamp once the count ends. */
  underBudget?: number
  /** CSS colour variable for the accent of the slide. */
  tone: string
}

const MOOD_WORDS = ['Rough', 'Low', 'Okay', 'Good', 'Great']
const dayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })

export const formatHours = (h: number): string => {
  const mins = Math.round(h * 60)
  return `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, '0')} min`
}
const whole = (n: number): string => String(Math.round(n))

export function recapSlides(r: Recap): RecapSlide[] {
  const s: RecapSlide[] = [
    {
      id: 'days',
      kicker: `Your ${r.name}`,
      value: r.daysLogged,
      format: whole,
      caption: r.daysLogged === 1 ? 'day logged' : 'days logged',
      detail: `Out of ${r.daysInMonth}. Every one counts.`,
      tone: '--cat-teal',
    },
  ]
  if (r.habits) {
    const { bestStreak, mostDone } = r.habits
    s.push({
      id: 'habits',
      kicker: 'Habits',
      value: bestStreak.days,
      format: whole,
      caption: bestStreak.days === 1 ? 'day, your best streak' : 'days in a row, your best streak',
      detail: `${bestStreak.name} went the longest. You did ${mostDone.name} most often: ${plural(mostDone.times, 'time')}.`,
      tone: '--cat-emerald',
    })
  }
  if (r.mood) {
    const best = r.mood.bestDay
    s.push({
      id: 'mood',
      kicker: 'Mood',
      value: r.mood.average,
      format: (n) => n.toFixed(1),
      caption: 'average mood, out of 5',
      detail: `Your best day was ${dayFmt.format(fromKey(best.date))}: ${MOOD_WORDS[best.mood - 1] ?? 'Good'}.`,
      tone: '--cat-amber',
    })
  }
  if (r.sleep) {
    s.push({
      id: 'sleep',
      kicker: 'Sleep',
      value: r.sleep.averageHours,
      format: formatHours,
      caption: 'average night',
      detail: `Across ${plural(r.sleep.nights, 'night')} you logged.`,
      tone: '--cat-indigo',
    })
  }
  if (r.water) {
    s.push({
      id: 'water',
      kicker: 'Water',
      value: r.water.goalDays,
      format: whole,
      caption: r.water.goalDays === 1 ? 'day at your water goal' : 'days at your water goal',
      detail: `Out of ${plural(r.water.loggedDays, 'day')} you logged water.`,
      tone: '--cat-sky',
    })
  }
  if (r.workouts) {
    s.push({
      id: 'workouts',
      kicker: 'Movement',
      value: r.workouts.minutes,
      format: whole,
      caption: 'minutes of workouts',
      detail: `${plural(r.workouts.count, 'workout')} this month.`,
      tone: '--cat-orange',
    })
  }
  if (r.money) {
    s.push({
      id: 'money',
      kicker: 'Money',
      value: r.money.total,
      format: (n) => formatMoney(Math.round(n / 100) * 100),
      caption: 'spent',
      detail: `Most of it went to ${r.money.topCategory.name}: ${formatMoney(r.money.topCategory.amount)}.`,
      ...(r.money.underBudget !== undefined ? { underBudget: r.money.underBudget } : {}),
      tone: '--cat-rose',
    })
  }
  if (r.journal) {
    s.push({
      id: 'journal',
      kicker: 'Journal',
      value: r.journal.entries,
      format: whole,
      caption: r.journal.entries === 1 ? 'journal entry' : 'journal entries',
      detail: `${plural(r.journal.words, 'word')} in all.`,
      tone: '--cat-violet',
    })
  }
  if (r.clean) {
    s.push({
      id: 'clean',
      kicker: 'Bad habits',
      value: r.clean.days,
      format: whole,
      caption: r.clean.days === 1 ? 'clean day' : 'clean days',
      detail: 'Days you stayed clean of something you are quitting.',
      tone: '--cat-lime',
    })
  }
  if (r.finding) {
    s.push({
      id: 'finding',
      kicker: 'What affects what',
      value: 0,
      format: whole,
      statement: r.finding.sentence,
      caption: 'A pattern in your own days, not a cause.',
      detail: `${r.finding.yes.label}: ${r.finding.yes.text}. ${r.finding.no.label}: ${r.finding.no.text}.`,
      tone: '--cat-teal',
    })
  }
  return s
}

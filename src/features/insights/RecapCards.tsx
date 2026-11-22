import { useMemo, type MouseEvent } from 'react'
import { useNavigate } from 'react-router'
import { ChevronRight, Sparkles } from 'lucide-react'
import { todayKey } from '@/core/dates'
import { useRowsInRange } from '@/core/repo'
import { Card } from '@/ui/Card'
import { monthBounds, monthName, monthOf, previousMonth, type MonthKey } from './recap.logic'

/** Days in the month with any mood, sleep, water, habit, journal or workout log. A light check, not the full recap. */
function useLoggedDays(month: MonthKey): number | undefined {
  const { from, to } = monthBounds(month)
  const mood = useRowsInRange('moodLogs', from, to)
  const sleep = useRowsInRange('sleepLogs', from, to)
  const water = useRowsInRange('waterLogs', from, to)
  const habits = useRowsInRange('habitLogs', from, to)
  const journal = useRowsInRange('journal', from, to)
  const workouts = useRowsInRange('workouts', from, to)
  return useMemo(() => {
    if (!mood || !sleep || !water || !habits || !journal || !workouts) return undefined
    const days = new Set<string>()
    for (const r of [...mood, ...sleep, ...water, ...journal, ...workouts]) days.add(r.date)
    for (const h of habits) if (h.done) days.add(h.date)
    return days.size
  }, [mood, sleep, water, habits, journal, workouts])
}

/** Recaps with fewer logged days than this are not worth a card. */
const MIN_DAYS = 3

function useOpenRecap(month: MonthKey) {
  const navigate = useNavigate()
  return (e: MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    // The recap grows from the card that was tapped.
    void navigate(`/recap?m=${month}`, {
      state: { origin: { x: r.left + r.width / 2, y: r.top + r.height / 2 } },
    })
  }
}

function RecapButton({ month, line }: { month: MonthKey; line: string }) {
  const open = useOpenRecap(month)
  return (
    <button
      type="button"
      onClick={open}
      className="flex min-h-12 w-full items-center gap-3 text-left"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-accent/10 text-accent">
        <Sparkles aria-hidden="true" className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg font-semibold">Your {monthName(month)}</span>
        <span className="block text-sm text-ink-muted">{line}</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink-muted" />
    </button>
  )
}

/** Trends: the recap of this month, or of last month while this one is new. Nothing when there is no data. */
export function RecapEntryCard() {
  const today = todayKey()
  const current = monthOf(today)
  const prev = previousMonth(today)
  const nowDays = useLoggedDays(current)
  const prevDays = useLoggedDays(prev)
  if (nowDays === undefined || prevDays === undefined) return null
  const month = nowDays >= MIN_DAYS ? current : prevDays >= MIN_DAYS ? prev : null
  if (!month) return null
  const days = month === current ? nowDays : prevDays
  return (
    <Card compact>
      <RecapButton month={month} line={`${days} days logged. See how it went.`} />
    </Card>
  )
}

/** Today: during the first 7 days of a month, a quiet offer of last month's recap. */
export function RecapTodayCard() {
  const prev = previousMonth(todayKey())
  const days = useLoggedDays(prev)
  if (days === undefined || days < MIN_DAYS) return null
  return (
    <Card compact>
      <RecapButton month={prev} line={`Last month in a few slides. ${days} days logged.`} />
    </Card>
  )
}

import { useRef, type PointerEvent } from 'react'
import { registry } from '@/app/registry'
import { useSelectedDate } from '@/app/selectedDate'
import { addDays, fromKey, todayKey } from '@/core/dates'
import { useForDate } from '@/core/repo'
import { useSettings } from '@/core/settings'
import { useDueHabits } from '@/features/habits/habits.due'
import { CountUp } from '@/ui/CountUp'
import { ProgressRing } from '@/ui/ProgressRing'
import { DateSwitcher } from './DateSwitcher'
import { TodayGrid } from './TodayGrid'
import { WelcomeCard } from './WelcomeCard'
import { dayProgress, greetingFor, swipeDirection } from './today.logic'

export function TodayPage() {
  const { date, setDate, isToday } = useSelectedDate()
  const settings = useSettings()
  const habitData = useDueHabits(date)
  const mood = useForDate('moodLogs', date)
  const sleep = useForDate('sleepLogs', date)
  const water = useForDate('waterLogs', date)
  const start = useRef<{ x: number; y: number } | null>(null)

  const due = habitData?.due ?? []
  const progress = dayProgress({
    habitsDue: due.length,
    habitsDone: due.filter((d) => d.done).length,
    mood: !!mood,
    sleep: !!sleep,
    water: !!water && water.glasses >= settings.waterGoal,
  })
  const firstRun = habitData !== undefined && habitData.habits.length === 0
  // The welcome card already offers "Add your first habit", so drop the habits widget's twin.
  const widgets = firstRun
    ? registry.todayWidgets.filter((w) => w.id !== 'habits')
    : registry.todayWidgets

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'touch') start.current = { x: e.clientX, y: e.clientY }
  }
  const onPointerUp = (e: PointerEvent) => {
    const s = start.current
    start.current = null
    if (!s) return
    const dir = swipeDirection(e.clientX - s.x, e.clientY - s.y)
    if (dir === 'right') setDate(addDays(date, -1))
    if (dir === 'left' && date < todayKey()) setDate(addDays(date, 1))
  }

  return (
    <div
      className="touch-pan-y"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        start.current = null
      }}
    >
      <header className="mb-5 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl leading-tight">
            {greetingFor(new Date().getHours(), settings.name)}
          </h1>
          <p className="text-ink-muted">
            {fromKey(date).toLocaleDateString(undefined, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
            {!isToday && ' (past day)'}
          </p>
        </div>
        <ProgressRing value={progress.ratio} label="Day complete" size={84} strokeWidth={7} halo>
          <CountUp
            value={Math.round(progress.ratio * 100)}
            format={(n) => `${Math.round(n)}%`}
            className="font-display text-lg font-semibold"
          />
        </ProgressRing>
      </header>
      <div className="mb-5">
        <DateSwitcher />
      </div>
      {firstRun && <WelcomeCard hasName={settings.name.trim() !== ''} />}
      <TodayGrid widgets={widgets} date={date} />
    </div>
  )
}

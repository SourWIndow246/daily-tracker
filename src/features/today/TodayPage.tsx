import { useEffect, useRef, type PointerEvent } from 'react'
import { animate, useReducedMotion } from 'motion/react'
import { registry } from '@/app/registry'
import { useSelectedDate } from '@/app/selectedDate'
import { addDays, fromKey, todayKey } from '@/core/dates'
import { useForDate } from '@/core/repo'
import { useSettingsStatus } from '@/core/settings'
import { useDueHabits } from '@/features/habits/habits.due'
import { CAN_ANIMATE, EASE_OUT } from '@/ui/motionTokens'
import { FirstRun } from './FirstRun'
import { HabitTeachRow } from './HabitTeachRow'
import { TodayGrid } from './TodayGrid'
import { TodayHeader } from './TodayHeader'
import { checkinSummary, dayProgress, swipeDirection } from './today.logic'

export function TodayPage() {
  const { date, setDate, isToday } = useSelectedDate()
  const { settings, ready } = useSettingsStatus()
  const habitData = useDueHabits(date)
  const mood = useForDate('moodLogs', date)
  const sleep = useForDate('sleepLogs', date)
  const water = useForDate('waterLogs', date)
  const journal = useForDate('journal', date)
  const start = useRef<{ x: number; y: number } | null>(null)
  const content = useRef<HTMLDivElement>(null)
  const prevDate = useRef(date)
  const reduce = useReducedMotion()

  // Slide the day's content in the direction of travel.
  useEffect(() => {
    const dir = date > prevDate.current ? 1 : -1
    const changed = date !== prevDate.current
    prevDate.current = date
    if (!changed || !CAN_ANIMATE || reduce || !content.current) return
    void animate(
      content.current,
      { x: [dir * 20, 0], opacity: [0.35, 1] },
      { duration: 0.22, ease: EASE_OUT },
    )
  }, [date, reduce])

  const due = habitData?.due ?? []
  const waterDone = !!water && water.glasses >= settings.waterGoal
  const progress = dayProgress({
    habitsDue: due.length,
    habitsDone: due.filter((d) => d.done).length,
    mood: !!mood,
    sleep: !!sleep,
    water: waterDone,
    journal: !!journal,
  })
  const noHabits = habitData !== undefined && habitData.habits.length === 0
  // Anyone who already has a habit or a name is not new, whatever the flag says.
  const firstRun = ready && noHabits && !settings.onboarded && settings.name.trim() === ''
  // Widgets can opt out for some people (the cycle card is only shown when the tracker is on).
  const widgets = registry.todayWidgets.filter(
    (w) => (!noHabits || w.id !== 'habits') && (!w.when || w.when(settings)),
  )

  const checkinDone = !!mood && !!sleep && waterDone
  const checkinEmpty = mood === null && sleep === null && water === null
  const summaries = checkinDone
    ? {
        checkin: checkinSummary({
          mood: mood.mood,
          sleepHours: sleep.hours,
          glasses: water.glasses,
          waterGoal: settings.waterGoal,
        }),
      }
    : undefined

  const onPointerDown = (e: PointerEvent) => {
    // Drags that start on a gesture surface of their own (the sky island scrubs) are not day swipes.
    if ((e.target as Element).closest?.('[data-swipe-ignore]')) return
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

  if (firstRun) return <FirstRun initialName={settings.name} onDone={() => undefined} />

  return (
    <div
      className="touch-pan-y"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        start.current = null
      }}
    >
      <TodayHeader
        name={settings.name}
        isToday={isToday}
        dateLabel={fromKey(date).toLocaleDateString(undefined, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        })}
        progress={progress}
      />
      <div ref={content}>
        <TodayGrid
          widgets={widgets}
          date={date}
          summaries={summaries}
          notes={checkinEmpty ? { checkin: 'Takes 5 seconds' } : undefined}
          leading={noHabits ? { do: <HabitTeachRow /> } : undefined}
        />
      </div>
    </div>
  )
}

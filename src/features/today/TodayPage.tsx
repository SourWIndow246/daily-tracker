import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from 'motion/react'
import { registry } from '@/app/registry'
import { useSelectedDate } from '@/app/selectedDate'
import { addDays, fromKey, todayKey } from '@/core/dates'
import { useForDateStatus } from '@/core/repo'
import { useSettingsStatus } from '@/core/settings'
import { useDueHabits } from '@/features/habits/habits.due'
import { cn } from '@/ui/cn'
import { CAN_ANIMATE, EASE_OUT, spring } from '@/ui/motionTokens'
import { SlidersHorizontal } from 'lucide-react'
import { PauseBanner } from '@/features/habits/PauseBanner'
import { resumePause, usePauseRows } from '@/features/habits/pauses.data'
import { EditTodaySheet } from './EditToday'
import { FirstRun } from './FirstRun'
import { toFlower } from './flower'
import { HabitTeachRow } from './HabitTeachRow'
import { SyncNotice } from './SyncNotice'
import { TodayGrid } from './TodayGrid'
import { TodayHeader } from './TodayHeader'
import {
  dayProgress,
  followSwipe,
  swipeDirection,
  visibleCards,
  widgetOfPart,
  type DayPartId,
} from './today.logic'

const PART_IDS: readonly DayPartId[] = ['habits', 'mood', 'sleep', 'water', 'journal']

export function TodayPage() {
  const { date, setDate, isToday } = useSelectedDate()
  const { settings, ready } = useSettingsStatus()
  const habitData = useDueHabits(date)
  const pauseRows = usePauseRows()
  const { row: mood, fresh: moodFresh } = useForDateStatus('moodLogs', date)
  const { row: sleep, fresh: sleepFresh } = useForDateStatus('sleepLogs', date)
  const { row: water, fresh: waterFresh } = useForDateStatus('waterLogs', date)
  const { row: journal, fresh: journalFresh } = useForDateStatus('journal', date)
  // Until all four rows are this day's own, the progress is partly the previous day's.
  const settled = moodFresh && sleepFresh && waterFresh && journalFresh
  const start = useRef<{ x: number; y: number } | null>(null)
  const x = useMotionValue(0)
  const opacity = useMotionValue(1)
  const prevDate = useRef(date)
  const reduce = useReducedMotion()
  const [editing, setEditing] = useState(false)
  const page = useRef<HTMLDivElement>(null)

  // Slide the day's content in the direction of travel.
  useEffect(() => {
    const dir = date > prevDate.current ? 1 : -1
    const changed = date !== prevDate.current
    prevDate.current = date
    if (!changed || !CAN_ANIMATE || reduce) return
    // Mid-swipe the old day has already moved out with the finger; the new one comes in opposite it.
    x.set(dir * (x.get() === 0 ? 20 : 48))
    opacity.set(0.35)
    const slide = animate(x, 0, { duration: 0.24, ease: EASE_OUT })
    const fade = animate(opacity, 1, { duration: 0.24, ease: EASE_OUT })
    return () => {
      slide.stop()
      fade.stop()
    }
  }, [date, reduce, x, opacity])

  const due = habitData?.due ?? []
  const waterDone = !!water && water.glasses >= settings.waterGoal
  const noHabits = habitData !== undefined && habitData.habits.length === 0
  // Anyone who already has a habit or a name is not new, whatever the flag says.
  const firstRun = ready && noHabits && !settings.onboarded && settings.name.trim() === ''
  // Until it is known whether the welcome is needed, keep Today out of sight rather than flash it.
  const deciding = !ready || (!settings.onboarded && habitData === undefined)
  // Cards can opt out for some people (the cycle card is only shown when the tracker is on)...
  const eligible = registry.todayWidgets.filter((w) => !w.when || w.when(settings))
  // ...and everyone can hide and reorder them (Edit Today).
  const widgets = visibleCards(eligible, settings.todayCards)
  // A hidden card's area no longer counts toward the day.
  const skip = PART_IDS.filter((p) => !widgets.some((w) => w.id === widgetOfPart(p)))
  const progress = dayProgress({
    // Resting habits are neutral: not due, not counted.
    habitsDue: due.filter((d) => !d.rest).length,
    habitsDone: due.filter((d) => !d.rest && d.done).length,
    mood: !!mood,
    sleep: !!sleep,
    water: waterDone,
    journal: !!journal,
    skip,
  })

  const onPointerDown = (e: PointerEvent) => {
    // Drags that start on a gesture surface of their own (the sky island scrubs) are not day swipes.
    if ((e.target as Element).closest?.('[data-swipe-ignore]')) return
    if (e.pointerType === 'touch') start.current = { x: e.clientX, y: e.clientY }
  }
  // The day moves with the finger once the drag is clearly sideways.
  const onPointerMove = (e: PointerEvent) => {
    const s = start.current
    if (!s || !CAN_ANIMATE || reduce) return
    const dx = followSwipe(e.clientX - s.x, e.clientY - s.y, date < todayKey())
    if (dx === null && x.get() === 0) return
    const to = dx ?? 0
    x.set(to)
    opacity.set(1 - Math.min(0.5, Math.abs(to) / 320))
  }
  const settleBack = () => {
    if (x.get() === 0) return
    void animate(x, 0, spring.snappy)
    void animate(opacity, 1, { duration: 0.16 })
  }
  const onPointerUp = (e: PointerEvent) => {
    const s = start.current
    start.current = null
    if (!s) return
    const dir = swipeDirection(e.clientX - s.x, e.clientY - s.y)
    if (dir === 'right') setDate(addDays(date, -1))
    else if (dir === 'left' && date < todayKey()) setDate(addDays(date, 1))
    else settleBack()
  }

  // When onboarding ends, move focus to Today; the welcome overlay (and its focused heading) is on its way out.
  const wasFirstRun = useRef(false)
  useEffect(() => {
    if (wasFirstRun.current && !firstRun) page.current?.focus({ preventScroll: true })
    wasFirstRun.current = firstRun
  }, [firstRun])

  return (
    <div
      ref={page}
      tabIndex={-1}
      inert={firstRun || deciding}
      aria-hidden={firstRun || deciding || undefined}
      className={cn('touch-pan-y outline-none', deciding && 'opacity-0')}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        start.current = null
        settleBack()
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
        flowers={due.filter((d) => !d.rest).map(toFlower)}
        settled={settled}
      />
      <SyncNotice />
      <motion.div style={{ x, opacity }}>
        <PauseBanner
          pause={habitData?.paused ?? null}
          canResume={isToday}
          onResume={() => {
            const p = pauseRows?.find((r) => r.id === habitData?.paused?.id)
            if (p) void resumePause(p, todayKey())
          }}
        />
        <TodayGrid
          widgets={widgets}
          date={date}
          replace={noHabits ? { habits: <HabitTeachRow /> } : undefined}
        />
        <div className="mt-2 flex justify-center">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-medium text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <SlidersHorizontal aria-hidden="true" className="size-4" />
            Edit Today
          </button>
        </div>
      </motion.div>
      <EditTodaySheet
        open={editing}
        onOpenChange={setEditing}
        widgets={eligible}
        cards={settings.todayCards}
      />
      {/* Portalled to <body>; Today is already rendered underneath so the overlay can fade away over it. */}
      <AnimatePresence>
        {firstRun && (
          <FirstRun key="first-run" initialName={settings.name} onDone={() => undefined} />
        )}
      </AnimatePresence>
    </div>
  )
}

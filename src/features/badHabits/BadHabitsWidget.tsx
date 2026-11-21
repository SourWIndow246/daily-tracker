import { todayKey } from '@/core/dates'
import * as haptics from '@/core/haptics'
import type { DateKey } from '@/core/types'
import { HabitCheck } from '@/features/habits/HabitCheck'
import { Card } from '@/ui/Card'
import { SectionHeader } from '@/ui/SectionHeader'
import { useBadHabitLogs, useBadHabits, useSetClean } from './badHabits.data'
import { canLogDate, cleanDates, dayPhrase } from './badHabits.logic'

/** Today card: "2 of 3 clean today" with a quick toggle per habit. Renders nothing without bad habits. */
export function BadHabitsWidget({ date }: { date: DateKey }) {
  const habits = useBadHabits()
  const logs = useBadHabitLogs()
  const setClean = useSetClean(logs)
  if (!habits || !logs) return null
  const active = habits.filter((h) => !h.archived)
  if (active.length === 0) return null

  const today = todayKey()
  const when = dayPhrase(date, today)
  const loggable = canLogDate(date, today)
  const rows = active.map((h) => ({ habit: h, clean: cleanDates(logs, h.id).has(date) }))
  const cleanCount = rows.filter((r) => r.clean).length
  const dayWord = date === today ? 'today' : 'that day'

  return (
    <Card compact>
      <SectionHeader
        title="Bad habits"
        to="/habits/bad"
        subtitle={
          <span aria-live="polite" className="tabular">
            {`${cleanCount} of ${rows.length} clean ${dayWord}`}
          </span>
        }
      />
      <ul className="mt-1 flex flex-col">
        {rows.map(({ habit, clean }) => (
          <li key={habit.id}>
            <button
              type="button"
              aria-pressed={clean}
              aria-label={`Stayed clean ${when}: ${habit.name}`}
              disabled={!loggable}
              onClick={() => {
                if (clean) haptics.tap()
                else haptics.success()
                void setClean(habit.id, date, !clean)
              }}
              className="press flex min-h-12 w-full items-center gap-3 rounded-md px-1 text-left disabled:opacity-50"
            >
              <HabitCheck done={clean} color="emerald" />
              <span className="min-w-0 flex-1 font-medium break-words">{habit.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}

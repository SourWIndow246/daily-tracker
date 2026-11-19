import { ChevronLeft, ChevronRight } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useSelectedDate } from '@/app/selectedDate'
import { addDays, fromKey, rangeKeys, todayKey, weekRange } from '@/core/dates'
import { select } from '@/core/haptics'
import { useSettings } from '@/core/settings'
import type { DateKey } from '@/core/types'
import { cn } from '@/ui/cn'
import { IconButton } from '@/ui/IconButton'
import { spring } from '@/ui/motionTokens'

const weekdayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short' })
const fullFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

/**
 * One-line week strip: today marked, tap a day to jump, future days disabled. Arrows move a
 * week at a time. Swiping the page still changes the day (see TodayPage).
 */
export function DateStrip() {
  const { date, setDate } = useSelectedDate()
  const { weekStartsOn } = useSettings()
  const reduce = useReducedMotion()
  const today = todayKey()
  const { from, to } = weekRange(date, weekStartsOn)
  const days = rangeKeys(from, to)

  const go = (k: DateKey) => {
    if (k > today || k === date) return
    select()
    setDate(k)
  }
  const shiftWeek = (n: number) => {
    const target = addDays(date, 7 * n)
    setDate(target > today ? today : target)
  }

  return (
    <div role="group" aria-label="Choose day" className="flex items-center gap-1">
      <IconButton icon={ChevronLeft} label="Previous week" onClick={() => shiftWeek(-1)} />
      <div className="grid min-w-0 flex-1 grid-cols-7 gap-1">
        {days.map((k) => {
          const d = fromKey(k)
          const selected = k === date
          return (
            <button
              key={k}
              type="button"
              disabled={k > today}
              aria-label={fullFmt.format(d)}
              aria-current={k === today ? 'date' : undefined}
              aria-pressed={selected}
              onClick={() => go(k)}
              className={cn(
                'relative isolate flex min-h-11 flex-col items-center justify-center rounded-lg text-center',
                'transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40',
                selected ? 'text-accent-ink' : 'text-ink hover:bg-surface-2',
              )}
            >
              {selected && (
                <motion.span
                  layoutId="date-strip-pill"
                  aria-hidden="true"
                  className="shadow-1 absolute inset-0 -z-10 rounded-lg bg-accent"
                  transition={reduce ? { duration: 0 } : spring.snappy}
                />
              )}
              <span className={cn('text-[11px] leading-none', !selected && 'text-ink-muted')}>
                {weekdayFmt.format(d)}
              </span>
              <span className="tabular mt-1 text-sm leading-none font-semibold">{d.getDate()}</span>
              {k === today && !selected && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 size-1 rounded-full bg-accent"
                />
              )}
            </button>
          )
        })}
      </div>
      <IconButton
        icon={ChevronRight}
        label="Next week"
        disabled={to >= today}
        onClick={() => shiftWeek(1)}
      />
    </div>
  )
}

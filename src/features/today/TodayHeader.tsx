import { useState } from 'react'
import { CountUp } from '@/ui/CountUp'
import { ProgressRing } from '@/ui/ProgressRing'
import { useSelectedDate } from '@/app/selectedDate'
import { DateIsland } from './DateIsland'
import { DateStrip } from './DateStrip'
import { DayChecklist } from './DayChecklist'
import { greetingFor, progressLine, type dayProgress } from './today.logic'
import { useMinuteClock } from './useMinuteClock'

export interface TodayHeaderProps {
  name: string
  isToday: boolean
  dateLabel: string
  progress: ReturnType<typeof dayProgress>
}

/**
 * Date island hero (the selected day over a time-of-day landscape), then the greeting with a
 * tappable segmented day ring that explains itself, and the scrollable day strip.
 */
export function TodayHeader({ name, isToday, dateLabel, progress }: TodayHeaderProps) {
  const [open, setOpen] = useState(false)
  const { date } = useSelectedDate()
  const { now, hidden } = useMinuteClock()
  const line = progressLine(progress)
  const percent = Math.round(progress.ratio * 100)
  return (
    <header className="mb-4 flex flex-col gap-3 lg:mb-6 lg:gap-5">
      <DateIsland date={date} isToday={isToday} now={now} hidden={hidden} />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        <div className="flex min-w-0 items-center justify-between gap-4 lg:justify-start">
          <div className="min-w-0 lg:order-2">
            <h1 className="text-2xl leading-tight lg:text-3xl">
              {greetingFor(now.getHours(), name)}
            </h1>
            <p className="text-ink-muted" aria-live="polite">
              {isToday ? line : `${dateLabel} (past day)`}
            </p>
          </div>
          <button
            type="button"
            aria-label={`${line}. Show checklist`}
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
            className="shrink-0 rounded-full transition-transform duration-150 active:scale-95 motion-reduce:active:scale-100 lg:order-1"
          >
            <ProgressRing
              decorative
              value={progress.ratio}
              label="Day complete"
              size={68}
              strokeWidth={7}
              halo
              segments={progress.parts}
            >
              <CountUp
                value={percent}
                format={(n) => `${Math.round(n)}%`}
                className="font-display text-sm font-semibold"
              />
            </ProgressRing>
          </button>
        </div>
        <div className="lg:w-[26rem]">
          <DateStrip />
        </div>
      </div>
      <DayChecklist open={open} onOpenChange={setOpen} parts={progress.parts} summary={line} />
    </header>
  )
}

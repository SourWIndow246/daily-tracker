import { useRef, useState } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { useNavigate } from 'react-router'
import { useSettingsStatus } from '@/core/settings'
import { Burst } from '@/ui/Burst'
import { CAN_ANIMATE } from '@/ui/motionTokens'
import { CountUp } from '@/ui/CountUp'
import { ProgressRing } from '@/ui/ProgressRing'
import { useSelectedDate } from '@/app/selectedDate'
import { DateIsland } from './DateIsland'
import { DateStrip } from './DateStrip'
import { DayChecklist } from './DayChecklist'
import type { Flower } from './flower'
import { greetingFor, progressLine, type dayProgress } from './today.logic'
import { useMinuteClock } from './useMinuteClock'
import { useDayCompleteMoment } from './useDayCompleteMoment'
import { useWeather, useWeatherPrompt } from './weather/useWeather'

gsap.registerPlugin(useGSAP)

/** Burst dot colours: the ring's accent and the success green. */
const BURST_COLORS = ['var(--accent)', 'var(--success)'] as const

export interface TodayHeaderProps {
  name: string
  isToday: boolean
  dateLabel: string
  progress: ReturnType<typeof dayProgress>
  /** The day's habits, as flowers on the near hill. */
  flowers?: readonly Flower[]
  /** False while some of the progress still comes from the previously selected day. */
  settled?: boolean
}

/**
 * The sky: the selected day, the greeting and a tappable segmented day ring that explains itself,
 * over a time-of-day landscape. Under it, the scrollable day strip.
 */
export function TodayHeader({
  name,
  isToday,
  dateLabel,
  progress,
  flowers = [],
  settled = true,
}: TodayHeaderProps) {
  const [open, setOpen] = useState(false)
  const { date } = useSelectedDate()
  const { now, hidden } = useMinuteClock()
  const navigate = useNavigate()
  const { settings, ready } = useSettingsStatus()
  const weather = useWeather(settings.weatherLocation)
  const prompt = useWeatherPrompt()
  const showPrompt = ready && settings.weatherLocation === null && !prompt.dismissed
  const line = progressLine(progress)
  const percent = Math.round(progress.ratio * 100)
  // Peak-end: a one-off pulse of the ring the moment today's last item is done.
  const celebrate = useDayCompleteMoment(isToday, progress.ratio, progress.total, date, settled)
  const root = useRef<HTMLElement>(null)

  // Day-complete celebration: ring pop, a shine across it, then the greeting parts rise in.
  useGSAP(
    () => {
      if (!celebrate || !CAN_ANIMATE) return undefined
      const mm = gsap.matchMedia()
      // Reduced motion: no movement at all (the toast and haptic still fire).
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const tl = gsap.timeline({ defaults: { ease: 'power2.out' } })
        tl.to('[data-day-ring]', { scale: 1.1, duration: 0.2, ease: 'back.out(2)' })
          .to('[data-day-ring]', { scale: 1, duration: 0.25 })
          .fromTo(
            '[data-day-shine]',
            { xPercent: -120, skewX: -12, opacity: 0 },
            { xPercent: 120, skewX: -12, duration: 0.5, keyframes: { opacity: [0, 0.7, 0] } },
            0.2,
          )
          .fromTo(
            '[data-day-text]',
            { y: 4, opacity: 0.4 },
            { y: 0, opacity: 1, duration: 0.25, stagger: 0.05 },
            0.45,
          )
      })
      return () => mm.revert()
    },
    { scope: root, dependencies: [celebrate] },
  )
  return (
    <header ref={root} className="mb-4 flex flex-col gap-3 lg:mb-5">
      <DateIsland
        date={date}
        isToday={isToday}
        now={now}
        hidden={hidden}
        weather={weather}
        weatherPlace={settings.weatherLocation?.name ?? ''}
        weatherPrompt={
          showPrompt
            ? { onOpen: () => void navigate('/settings#weather'), onDismiss: prompt.dismiss }
            : null
        }
        flowers={flowers}
      >
        <div className="flex min-w-0 items-center gap-4">
          <button
            type="button"
            aria-label={`${line}. Show checklist`}
            aria-haspopup="dialog"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setOpen(true)}
            className="shrink-0 rounded-full transition-transform duration-150 focus-visible:outline-current active:scale-95 motion-reduce:active:scale-100"
          >
            <span data-day-ring className="relative block rounded-full">
              <ProgressRing
                decorative
                value={progress.ratio}
                label="Day complete"
                size={76}
                strokeWidth={7}
                onSky
                segments={progress.parts}
              >
                <CountUp
                  value={percent}
                  format={(n) => `${Math.round(n)}%`}
                  className="font-display text-base font-semibold"
                />
              </ProgressRing>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-full"
              >
                <span
                  data-day-shine
                  className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/60 to-transparent opacity-0"
                />
              </span>
              {celebrate && <Burst colors={BURST_COLORS} radius={[40, 52]} delay={0.12} />}
            </span>
          </button>
          <div className="min-w-0">
            <h1
              data-day-text
              className="text-2xl leading-tight [overflow-wrap:anywhere] lg:text-3xl"
            >
              {greetingFor(now.getHours(), name)}
            </h1>
            <p data-day-text aria-live="polite" className="text-balance">
              {isToday ? line : `${dateLabel} (past day)`}
            </p>
          </div>
        </div>
      </DateIsland>
      <DateStrip />
      <DayChecklist open={open} onOpenChange={setOpen} parts={progress.parts} summary={line} />
    </header>
  )
}

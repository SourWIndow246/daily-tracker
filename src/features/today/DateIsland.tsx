import type { CSSProperties } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { DateKey } from '@/core/types'
import { CAN_ANIMATE, DURATION, EASE_EXPO, RISE } from '@/ui/motionTokens'
import { dateParts } from './dateParts'
import { SkyScene } from './SkyScene'
import { PHASE_LABEL, paletteAt } from './sky'

export interface DateIslandProps {
  /** The day being viewed. */
  date: DateKey
  isToday: boolean
  /** Device time: drives the scene, whatever day is selected. */
  now: Date
  /** Pauses the ambient motion while the tab is hidden. */
  hidden?: boolean
}

/**
 * Wide hero card: the selected day in a large serif over a landscape that follows the device clock
 * (dawn, day, dusk, night, blended smoothly between). The text sits on a dark scrim whose colour
 * tracks the sky, so it stays above WCAG AA in every scene.
 */
export function DateIsland({ date, isToday, now, hidden = false }: DateIslandProps) {
  const reduce = useReducedMotion()
  const p = paletteAt(now)
  const parts = dateParts(date)
  const animated = CAN_ANIMATE && !reduce

  const textBlock = (
    <>
      <div className="flex items-center gap-2">
        <p
          className="text-xs font-semibold tracking-[0.16em] uppercase lg:text-sm"
          style={{ color: p.textMuted }}
        >
          {parts.weekday}
        </p>
        {!isToday && (
          <span
            className="rounded-full px-2 py-0.5 text-[0.6875rem] leading-4 font-medium"
            style={{ color: p.text, backgroundColor: 'rgb(255 255 255 / 0.16)' }}
          >
            Past day
          </span>
        )}
      </div>
      <div>
        <p
          className="font-display text-[clamp(1.75rem,9vw,2.5rem)] whitespace-nowrap leading-[1.02] font-medium tracking-tight sm:text-5xl lg:text-[4.25rem]"
          style={{ color: p.text }}
        >
          {parts.monthDay}
        </p>
        <p
          className="mt-1 text-sm font-medium tabular-nums lg:mt-2 lg:text-lg"
          style={{ color: p.textMuted }}
        >
          {parts.year}
        </p>
      </div>
    </>
  )

  return (
    <motion.section
      aria-label="Selected day"
      data-testid="date-island"
      data-phase={p.phase}
      data-reduce-motion={reduce ? 'true' : 'false'}
      data-paused={hidden ? 'true' : 'false'}
      initial={animated ? { opacity: 0, y: RISE } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: EASE_EXPO }}
      className="shadow-2 relative isolate h-[10.5rem] overflow-hidden rounded-[20px] border border-line sm:h-48 lg:h-60"
      style={{ backgroundImage: `linear-gradient(180deg, ${p.skyTop}, ${p.skyBottom})` }}
    >
      <SkyScene
        palette={p}
        date={now}
        className="pointer-events-none absolute right-0 bottom-0 h-full w-auto max-w-none"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,var(--s)_0%,var(--s)_56%,var(--s0)_96%)] lg:bg-[linear-gradient(90deg,var(--s)_0%,var(--s)_50%,var(--s0)_92%)]"
        style={{ '--s': p.scrim, '--s0': `${p.scrim}00` } as CSSProperties}
      />
      <div aria-hidden="true" className="date-island-dim pointer-events-none absolute inset-0" />
      <span className="sr-only">{`${PHASE_LABEL[p.phase]} scene`}</span>
      <div className="relative flex h-full max-w-[75%] flex-col justify-between p-4 sm:p-5 lg:max-w-[70%] lg:p-8">
        {animated ? (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={date}
              className="flex h-full flex-col justify-between"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.12, ease: 'easeOut' } }}
              exit={{ opacity: 0, transition: { duration: DURATION.instant * 0.8 } }}
            >
              {textBlock}
            </motion.div>
          </AnimatePresence>
        ) : (
          <div className="flex h-full flex-col justify-between">{textBlock}</div>
        )}
      </div>
    </motion.section>
  )
}

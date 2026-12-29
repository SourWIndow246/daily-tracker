import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { AnimatePresence, animate, motion, useReducedMotion } from 'motion/react'
import { tap } from '@/core/haptics'
import type { DateKey } from '@/core/types'
import { CAN_ANIMATE, DURATION, EASE_EXPO, RISE } from '@/ui/motionTokens'
import { dateParts } from './dateParts'
import { SkyScene } from './SkyScene'
import {
  PHASE_LABEL,
  celestialPosition,
  dateAtMinute,
  fireflyOpacity,
  minutesOf,
  paletteAt,
} from './sky'
import { formatMinute, minuteFromDrag, parallaxFromOffset, wrapMinute } from './skyScrub'
import { useIslandAmbient } from './useIslandAmbient'
import { applyWeather } from './weather/skyWeather'
import { WeatherChip, WeatherPromptChip } from './weather/WeatherChip'
import type { WeatherNow } from './weather/weather.logic'
import { useSkyScrub } from './useSkyScrub'

/** Horizontal travel (px) before a press becomes a scrub; under this it is a tap. */
const SCRUB_SLOP = 6
/** Distance the landscape slides when the day changes. */
const DAY_SLIDE = 10

interface Gesture {
  x: number
  y: number
  originX: number
  startMinute: number
  width: number
  mode: 'pending' | 'scrub' | 'ignore'
}

export interface DateIslandProps {
  /** The day being viewed. */
  date: DateKey
  isToday: boolean
  /** Device time: drives the scene, whatever day is selected. */
  now: Date
  /** Pauses the ambient motion while the tab is hidden. */
  hidden?: boolean
  /** Current conditions for the saved location; the scene and a small chip follow them. */
  weather?: WeatherNow | null
  /** The saved place's name, shown under the temperature. */
  weatherPlace?: string
  /** Set while no location is saved: shows a quiet "Show weather" chip. */
  weatherPrompt?: { onOpen: () => void; onDismiss: () => void } | null
}

/**
 * Wide hero card: the selected day in a large serif over a landscape that follows the device clock
 * (dawn, day, dusk, night, blended smoothly between). The text sits on a dark scrim whose colour
 * tracks the sky, so it stays above WCAG AA in every scene.
 */
export function DateIsland({
  date,
  isToday,
  now,
  hidden = false,
  weather = null,
  weatherPlace = '',
  weatherPrompt = null,
}: DateIslandProps) {
  const reduce = useReducedMotion()
  const uid = useId()
  const animated = CAN_ANIMATE && !reduce
  const nowMinute = minutesOf(now)
  const scrub = useSkyScrub(nowMinute, animated)
  const shownMinute = scrub.preview ?? nowMinute
  const shownDate = scrub.preview === null ? now : dateAtMinute(scrub.preview)
  const kind = weather?.kind ?? 'clear'
  const p = applyWeather(paletteAt(shownDate), kind)
  const body = celestialPosition(shownDate).body
  const ambient = useIslandAmbient(
    animated && !hidden && !scrub.held,
    p.starOpacity > 0.9,
    p.phase === 'day' && p.mix === 0 && (kind === 'clear' || kind === 'partly-cloudy'),
  )
  const [tapN, setTapN] = useState(0)
  const [announce, setAnnounce] = useState('')
  const root = useRef<HTMLElement>(null)
  const scene = useRef<HTMLDivElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const prevDate = useRef(date)
  const parts = dateParts(date)

  const setParallax = (v: number) => {
    if (animated) root.current?.style.setProperty('--island-px', v.toFixed(3))
  }
  const announceTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const queueAnnounce = (minute: number) => {
    clearTimeout(announceTimer.current)
    announceTimer.current = setTimeout(() => {
      const label = PHASE_LABEL[paletteAt(dateAtMinute(minute)).phase].toLowerCase()
      setAnnounce(`${formatMinute(minute)}, ${label}`)
    }, 450)
  }
  useEffect(() => () => clearTimeout(announceTimer.current), [])

  // A soft slide of the landscape in the direction of travel when the day changes (past = from left).
  useEffect(() => {
    const changed = date !== prevDate.current
    const dir = date > prevDate.current ? 1 : -1
    prevDate.current = date
    if (!changed || !animated || !scene.current) return
    void animate(scene.current, { x: [dir * DAY_SLIDE, 0] }, { duration: 0.2, ease: EASE_EXPO })
  }, [date, animated])

  const delight = () => {
    tap()
    setTapN((n) => n + 1)
    if (body === 'moon' && p.starOpacity > 0.5 && animated) ambient.shoot()
  }

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    // The page treats a horizontal swipe as a day change; a drag that starts here is ours.
    e.stopPropagation()
    gesture.current = {
      x: e.clientX,
      y: e.clientY,
      originX: e.clientX,
      startMinute: 0,
      width: e.currentTarget.getBoundingClientRect().width,
      mode: 'pending',
    }
  }
  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const g = gesture.current
    if (!g) {
      if (e.pointerType === 'mouse') {
        const r = e.currentTarget.getBoundingClientRect()
        setParallax(parallaxFromOffset(e.clientX - r.left - r.width / 2, r.width))
      }
      return
    }
    const dx = e.clientX - g.x
    const dy = e.clientY - g.y
    if (g.mode === 'pending') {
      if (Math.abs(dx) > SCRUB_SLOP && Math.abs(dx) > Math.abs(dy)) {
        g.mode = 'scrub'
        g.originX = e.clientX
        g.startMinute = scrub.grab()
        e.currentTarget.setPointerCapture?.(e.pointerId)
      } else if (Math.abs(dy) > 10) {
        g.mode = 'ignore'
      }
      return
    }
    if (g.mode !== 'scrub') return
    const offset = e.clientX - g.originX
    const m = minuteFromDrag(g.startMinute, offset, g.width)
    scrub.scrubTo(m)
    queueAnnounce(m)
    setParallax(parallaxFromOffset(offset, g.width))
  }
  const endGesture = (e: PointerEvent<HTMLElement>, cancelled: boolean) => {
    e.stopPropagation()
    const g = gesture.current
    gesture.current = null
    if (!g) return
    if (g.mode === 'scrub') {
      scrub.release()
      setParallax(0)
    } else if (g.mode === 'pending' && !cancelled) {
      delight()
    }
  }
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      scrub.step(e.key === 'ArrowRight' ? 1 : -1)
    } else if (e.key === 'Escape') {
      scrub.release()
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      delight()
    }
  }
  const sliderText = formatMinute(shownMinute)

  const textBlock = (
    <>
      <div className="flex items-center gap-2">
        <p
          className="text-sm font-medium tracking-normal lg:text-base"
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
          id={`${uid}-date`}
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
      ref={root}
      aria-labelledby={`${uid}-date`}
      data-testid="date-island"
      data-swipe-ignore=""
      data-scrubbing={scrub.held ? 'true' : 'false'}
      data-phase={p.phase}
      data-weather={kind}
      data-reduce-motion={reduce ? 'true' : 'false'}
      data-paused={hidden ? 'true' : 'false'}
      initial={animated ? { opacity: 0, y: RISE } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: EASE_EXPO }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endGesture(e, false)}
      onPointerCancel={(e) => endGesture(e, true)}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse' && !gesture.current) setParallax(0)
      }}
      className="shadow-2 relative isolate h-[10.5rem] touch-pan-y overflow-hidden rounded-[20px] border border-line select-none sm:h-48 lg:h-60"
      style={{ backgroundImage: `linear-gradient(180deg, ${p.skyTop}, ${p.skyBottom})` }}
    >
      <div ref={scene} aria-hidden="true" className="pointer-events-none absolute inset-0">
        <SkyScene
          palette={p}
          date={shownDate}
          effects={{
            tapN,
            shootN: ambient.shootN,
            birdN: ambient.birdN,
            birdOn: ambient.birdOn,
            fireflies:
              animated && (kind === 'clear' || kind === 'partly-cloudy')
                ? fireflyOpacity(shownMinute)
                : 0,
            weather: kind,
            still: !animated,
          }}
          className="absolute right-0 bottom-0 h-full w-auto max-w-none"
        />
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,var(--s)_0%,var(--s)_56%,var(--s0)_96%)] lg:bg-[linear-gradient(90deg,var(--s)_0%,var(--s)_50%,var(--s0)_92%)]"
        style={{ '--s': p.scrim, '--s0': `${p.scrim}00` } as CSSProperties}
      />
      <div
        aria-hidden="true"
        className="date-island-dim pointer-events-none absolute inset-0"
        style={{ '--night': paletteAt(shownDate).starOpacity } as CSSProperties}
      />
      <span className="sr-only" aria-live="polite">
        {announce}
      </span>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Sky preview, drag or use arrow keys to see other times of day"
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={1439}
        aria-valuenow={Math.floor(wrapMinute(shownMinute))}
        aria-valuetext={sliderText}
        onKeyDown={onKeyDown}
        onBlur={() => scrub.release()}
        className="pointer-events-none absolute inset-0 rounded-[20px] outline-none focus-visible:ring-2 focus-visible:ring-white/90 focus-visible:ring-inset"
      />
      <div
        aria-hidden="true"
        data-visible={scrub.held ? 'true' : 'false'}
        data-testid="island-time"
        className="pointer-events-none absolute top-3 right-3 translate-y-1 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums opacity-0 transition-[opacity,translate] duration-[90ms] ease-[cubic-bezier(0.4,0,1,1)] data-[visible=true]:translate-y-0 data-[visible=true]:opacity-100 data-[visible=true]:duration-[140ms] data-[visible=true]:ease-out lg:top-4 lg:right-4 lg:text-sm motion-reduce:transition-none"
        style={{ backgroundColor: `${p.scrim}e6`, color: p.text }}
      >
        {sliderText}
      </div>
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
      {weather && (
        <WeatherChip weather={weather} place={weatherPlace} palette={p} hidden={scrub.held} />
      )}
      {!weather && weatherPrompt && (
        <WeatherPromptChip
          palette={p}
          hidden={scrub.held}
          onOpen={weatherPrompt.onOpen}
          onDismiss={weatherPrompt.onDismiss}
        />
      )}
    </motion.section>
  )
}

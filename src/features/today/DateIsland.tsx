import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { AnimatePresence, animate, motion, useReducedMotion } from 'motion/react'
import { tap } from '@/core/haptics'
import type { DateKey } from '@/core/types'
import { CAN_ANIMATE, DURATION, EASE_EXPO, RISE } from '@/ui/motionTokens'
import { dateParts } from './dateParts'
import type { Flower } from './flower'
import { Flowers } from './Flowers'
import { SkyScene } from './SkyScene'
import {
  PHASE_LABEL,
  celestialPosition,
  dateAtMinute,
  fireflyOpacity,
  minutesOf,
  paletteAt,
  wordsOn,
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
  /** One for each habit of the day, along the near hill. */
  flowers?: readonly Flower[]
  /** Shown under the date, in the sky. */
  children?: ReactNode
}

/**
 * The top of Today: the selected day in a large serif over a wide landscape that follows the device
 * clock (dawn, day, dusk, night, blended smoothly between), with a flower for each habit. The words
 * are dark by day and white at night, over a soft wash, so they stay above WCAG AA in every scene.
 */
export function DateIsland({
  date,
  isToday,
  now,
  hidden = false,
  weather = null,
  weatherPlace = '',
  weatherPrompt = null,
  flowers = [],
  children,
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
  const light = wordsOn(p, false)
  const dark = wordsOn(p, true)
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
      <div className="flex min-h-10 items-start gap-2 lg:min-h-0 lg:items-center">
        <p className="text-sm font-medium lg:text-lg">{parts.weekday}</p>
        {!isToday && (
          <span className="rounded-full border border-current px-2 py-0.5 text-xs leading-4 font-medium">
            Past day
          </span>
        )}
      </div>
      <p
        id={`${uid}-date`}
        className="font-display text-[clamp(2rem,11vw,3rem)] leading-[1.05] font-medium tracking-tight whitespace-nowrap sm:text-6xl lg:text-[5.5rem]"
      >
        <span>{parts.monthDay}</span>{' '}
        <span className="font-sans text-base font-medium tracking-normal tabular-nums lg:text-2xl">
          {parts.year}
        </span>
      </p>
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
      className="on-sky shadow-2 relative isolate flex min-h-[18rem] touch-pan-y flex-col overflow-hidden rounded-[28px] select-none lg:min-h-[23rem]"
      style={
        {
          backgroundImage: `linear-gradient(180deg, ${p.skyTop}, ${p.skyBottom})`,
          '--words-light': light.words,
          '--wash-light': light.wash,
          '--words-dark': dark.words,
          '--wash-dark': dark.wash,
        } as CSSProperties
      }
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
          wide
          className="absolute inset-0 size-full"
        />
      </div>
      <div
        aria-hidden="true"
        className="date-island-dim pointer-events-none absolute inset-0"
        style={{ '--night': paletteAt(shownDate).starOpacity } as CSSProperties}
      />
      <div aria-hidden="true" className="sky-wash pointer-events-none absolute inset-0" />
      <Flowers flowers={flowers} />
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
        className="pointer-events-none absolute inset-0 rounded-[28px] outline-none focus-visible:ring-2 focus-visible:ring-white/90 focus-visible:ring-inset"
      />
      <div
        aria-hidden="true"
        data-visible={scrub.held ? 'true' : 'false'}
        data-testid="island-time"
        className="pointer-events-none absolute top-3 right-3 translate-y-1 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums opacity-0 transition-[opacity,translate] duration-[90ms] ease-[cubic-bezier(0.4,0,1,1)] data-[visible=true]:translate-y-0 data-[visible=true]:opacity-100 data-[visible=true]:duration-[140ms] data-[visible=true]:ease-out lg:top-4 lg:right-4 lg:text-sm motion-reduce:transition-none"
        style={{ backgroundColor: 'var(--wash)', color: 'var(--words)' }}
      >
        {sliderText}
      </div>
      <div className="sky-words relative flex flex-col gap-4 p-5 sm:p-6 lg:gap-6 lg:p-9">
        {animated ? (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={date}
              className="flex flex-col gap-1"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.12, ease: 'easeOut' } }}
              exit={{ opacity: 0, transition: { duration: DURATION.instant * 0.8 } }}
            >
              {textBlock}
            </motion.div>
          </AnimatePresence>
        ) : (
          <div className="flex flex-col gap-1">{textBlock}</div>
        )}
        {children}
      </div>
      {weather && <WeatherChip weather={weather} place={weatherPlace} hidden={scrub.held} />}
      {!weather && weatherPrompt && (
        <WeatherPromptChip
          hidden={scrub.held}
          onOpen={weatherPrompt.onOpen}
          onDismiss={weatherPrompt.onDismiss}
        />
      )}
    </motion.section>
  )
}

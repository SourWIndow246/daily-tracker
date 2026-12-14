import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type PanInfo,
  type Variants,
} from 'motion/react'
import { ChevronLeft, ChevronRight, Download, Share2, X } from 'lucide-react'
import { addDays, todayKey } from '@/core/dates'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/core/db'
import { useRowsInRange } from '@/core/repo'
import { formatMoney, useSettings } from '@/core/settings'
import { Button } from '@/ui/Button'
import { CountUp } from '@/ui/CountUp'
import { CAN_ANIMATE, EASE_EXPO, spring } from '@/ui/motionTokens'
import { useToast } from '@/ui/Toast'
import { insightsFor } from './affects.logic'
import { buildRecap, isMonthKey, monthBounds, monthOf, type Recap } from './recap.logic'
import { recapSlides, type RecapSlide } from './recap.slides'
import { recapTiles, renderRecapPng, shareRecap, titleFor } from './recapImage'
import { useAffectsData } from './useAffectsData'

/** Slow in, quick out: used for anything leaving or going back. */
const EASE_LEAVE = [0.7, 0, 0.84, 0] as const
const DRAG_DISTANCE = 60
const DRAG_VELOCITY = 400

const container: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05, delayChildren: 0.06 } },
}
const rise: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE_EXPO } },
}
const fade: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.15 } },
}

/** Lands once the money count (0.7s) has finished, like a rubber stamp. Reduced motion: a plain fade. */
function UnderBudgetStamp({
  amount,
  tone,
  reduce,
}: {
  amount: number
  tone: string
  reduce: boolean
}) {
  const still = reduce || !CAN_ANIMATE
  return (
    <motion.p
      className="inline-block max-w-full -rotate-[4deg] rounded-md border-2 px-3 py-1 text-base font-semibold"
      style={{ borderColor: `var(${tone})`, color: `var(${tone})` }}
      initial={CAN_ANIMATE ? { opacity: 0, scale: still ? 1 : 0.9 } : false}
      animate={{ opacity: 1, scale: 1 }}
      transition={still ? { duration: 0.15, delay: 0.75 } : { ...spring.bouncy, delay: 0.75 }}
    >
      Under budget by {formatMoney(amount)}
    </motion.p>
  )
}

function NumberSlide({ slide, reduce }: { slide: RecapSlide; reduce: boolean }) {
  const item = reduce ? fade : rise
  return (
    <motion.div
      variants={container}
      initial="hidden"
      animate="show"
      className="flex flex-col items-start gap-3"
    >
      <motion.p
        variants={item}
        className="text-sm font-medium"
        style={{ color: `var(${slide.tone})` }}
      >
        {slide.kicker}
      </motion.p>
      {slide.statement ? (
        <motion.h2 variants={item} className="font-display text-3xl font-semibold leading-tight">
          {slide.statement}
        </motion.h2>
      ) : (
        <motion.div variants={item} className="flex flex-col gap-2">
          <span
            className="font-display text-7xl font-semibold leading-none tabular-nums sm:text-8xl"
            style={{ color: `var(${slide.tone})` }}
          >
            <CountUp animateMount value={slide.value} format={slide.format} />
          </span>
          {/* The underline fills in alongside the count. */}
          <motion.span
            aria-hidden="true"
            className="block h-1 w-24 origin-left rounded-sm"
            style={{ background: `var(${slide.tone})` }}
            initial={{ scaleX: reduce || !CAN_ANIMATE ? 1 : 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.7, ease: EASE_EXPO, delay: 0.1 }}
          />
        </motion.div>
      )}
      <motion.p variants={item} className="text-xl">
        {slide.caption}
      </motion.p>
      {slide.underBudget !== undefined && (
        <UnderBudgetStamp amount={slide.underBudget} tone={slide.tone} reduce={reduce} />
      )}
      {slide.detail && (
        <motion.p variants={item} className="text-base text-ink-muted">
          {slide.detail}
        </motion.p>
      )}
    </motion.div>
  )
}

function SummarySlide({ recap, name, reduce }: { recap: Recap; name: string; reduce: boolean }) {
  const { toast } = useToast()
  const [busy, setBusy] = useState<'share' | 'save' | null>(null)
  const tiles = recapTiles(recap)
  const item = reduce ? fade : rise
  const run = async (saveOnly: boolean) => {
    setBusy(saveOnly ? 'save' : 'share')
    try {
      const blob = await renderRecapPng(recap, name)
      const out = await shareRecap(
        blob,
        `daily-${recap.month}.png`,
        titleFor(recap, name),
        saveOnly,
      )
      if (out === 'saved') toast({ message: 'Image saved', tone: 'success' })
    } catch {
      toast({ message: 'Could not make the image', tone: 'error' })
    } finally {
      setBusy(null)
    }
  }
  return (
    <motion.div
      variants={container}
      initial="hidden"
      animate="show"
      className="flex flex-col items-start gap-4"
    >
      <motion.p variants={item} className="text-sm font-medium text-accent">
        That was your {recap.name}
      </motion.p>
      <motion.h2 variants={item} className="font-display text-3xl font-semibold leading-tight">
        {titleFor(recap, name)}
      </motion.h2>
      <motion.dl variants={item} className="m-0 grid w-full grid-cols-2 gap-2">
        <div className="col-span-2 rounded-md bg-surface-2 p-3">
          <dt className="text-sm text-ink-muted">Days logged</dt>
          <dd className="m-0 font-display text-3xl font-semibold tabular-nums text-accent">
            {recap.daysLogged}
            <span className="text-base font-normal text-ink-muted"> of {recap.daysInMonth}</span>
          </dd>
        </div>
        {tiles.slice(0, 6).map((t) => (
          <div key={t.label} className="min-w-0 rounded-md bg-surface-2 p-3">
            <dt className="text-sm text-ink-muted">{t.label}</dt>
            <dd className="m-0 font-display text-xl font-semibold tabular-nums">{t.value}</dd>
          </div>
        ))}
      </motion.dl>
      <motion.div variants={item} className="flex w-full flex-col gap-2">
        <Button
          block
          loading={busy === 'share'}
          onClick={() => void run(false)}
          className="min-h-12"
        >
          <Share2 aria-hidden="true" className="size-4" />
          Share image
        </Button>
        <Button
          variant="ghost"
          block
          loading={busy === 'save'}
          onClick={() => void run(true)}
          className="min-h-12"
        >
          <Download aria-hidden="true" className="size-4" />
          Save image
        </Button>
        <p className="text-center text-sm text-ink-muted">
          The image has totals only. No journal words, nothing private.
        </p>
      </motion.div>
    </motion.div>
  )
}

/** The "Your month" recap: a few full-screen slides, then a summary you can share. */
export default function MonthRecap() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const reduce = useReducedMotion() ?? false
  const settings = useSettings()
  const raw = params.get('m')
  const month = isMonthKey(raw) ? raw : monthOf(todayKey())
  const bounds = useMemo(() => monthBounds(month), [month])
  const from = addDays(bounds.from, -89)
  const data = useAffectsData(from, bounds.to)
  const journal = useRowsInRange('journal', bounds.from, bounds.to)
  // Deleted budgets included: one removed after the month ended still counted during it.
  const budgets = useLiveQuery(() => db.budgets.toArray(), [])

  const recap = useMemo(() => {
    if (!data || !journal || !budgets) return undefined
    const { findings } = insightsFor(from, bounds.to, data, settings)
    return buildRecap(month, data, journal, settings, findings[0] ?? null, budgets)
  }, [data, journal, budgets, from, bounds.to, month, settings])
  const slides = useMemo(() => (recap ? recapSlides(recap) : []), [recap])
  const count = slides.length + 1 // the summary is the last slide

  const [index, setIndex] = useState(0)
  const [dir, setDir] = useState<1 | -1>(1)
  const [closing, setClosing] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const dragged = useRef(false)
  const last = count - 1

  const go = useCallback(
    (to: number) => {
      setIndex((cur) => {
        const next = Math.max(0, Math.min(last, to))
        if (next !== cur) setDir(next > cur ? 1 : -1)
        return next
      })
    },
    [last],
  )
  const step = useCallback(
    (d: 1 | -1) => {
      setIndex((cur) => {
        const next = Math.max(0, Math.min(last, cur + d))
        if (next !== cur) setDir(d)
        return next
      })
    },
    [last],
  )

  const close = useCallback(() => {
    const leave = () => {
      if (location.key !== 'default') void navigate(-1)
      else void navigate('/insights', { replace: true })
    }
    if (!CAN_ANIMATE) return leave()
    setClosing(true)
    window.setTimeout(leave, reduce ? 100 : 140)
  }, [location.key, navigate, reduce])

  useEffect(() => {
    root.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowLeft') step(-1)
      else if (e.key === 'Escape') close()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [step, close])

  const origin = (location.state as { origin?: { x: number; y: number } } | null)?.origin
  const name = settings.name.trim()

  const onDragEnd = (_: unknown, info: PanInfo) => {
    dragged.current = true
    window.setTimeout(() => (dragged.current = false), 120)
    if (info.offset.x < -DRAG_DISTANCE || info.velocity.x < -DRAG_VELOCITY) step(1)
    else if (info.offset.x > DRAG_DISTANCE || info.velocity.x > DRAG_VELOCITY) step(-1)
  }
  const tap = (d: 1 | -1) => {
    if (!dragged.current) step(d)
  }

  const enter = reduce ? 0.15 : dir > 0 ? 0.35 : 0.22
  const slideVariants: Variants = {
    enter: (d: number) => ({ opacity: 0, x: reduce ? 0 : d * 48 }),
    center: { opacity: 1, x: 0, transition: { duration: enter, ease: EASE_EXPO } },
    exit: (d: number) => ({
      opacity: 0,
      x: reduce ? 0 : d * -32,
      transition: { duration: 0.14, ease: EASE_LEAVE },
    }),
  }

  const current = slides[index]
  const label = `Your ${recap?.name ?? 'month'}`

  return createPortal(
    <motion.div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      className="fixed inset-0 z-[60] flex flex-col bg-bg text-ink outline-none"
      style={{ transformOrigin: origin ? `${origin.x}px ${origin.y}px` : '50% 60%' }}
      initial={CAN_ANIMATE ? { opacity: 0, scale: reduce ? 1 : 0.92 } : false}
      animate={
        closing
          ? {
              opacity: 0,
              scale: reduce ? 1 : 0.97,
              transition: { duration: 0.14, ease: EASE_LEAVE },
            }
          : { opacity: 1, scale: 1, transition: { duration: reduce ? 0.15 : 0.4, ease: EASE_EXPO } }
      }
    >
      <div className="pt-safe flex items-center gap-1 px-2">
        <div role="group" aria-label="Slides" className="flex min-w-0 flex-1">
          {Array.from({ length: count }, (_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Go to slide ${i + 1} of ${count}`}
              aria-current={i === index ? 'step' : undefined}
              onClick={() => go(i)}
              className="flex h-12 min-w-6 flex-1 items-center px-0.5"
            >
              <span className="relative block h-1 w-full overflow-hidden rounded-sm bg-line">
                <motion.span
                  className="absolute inset-0 origin-left bg-accent"
                  initial={false}
                  animate={{ scaleX: i <= index ? 1 : 0 }}
                  transition={{ duration: reduce ? 0.1 : 0.25, ease: EASE_EXPO }}
                />
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label="Close recap"
          onClick={close}
          className="inline-flex size-12 shrink-0 items-center justify-center rounded-md text-ink hover:bg-surface-2"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>

      <motion.div
        className="relative flex min-h-0 flex-1 flex-col"
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        // Free to follow a finger towards a slide that exists; rubber-bands past the first and last.
        dragElastic={{ left: index === last ? 0.25 : 1, right: index === 0 ? 0.25 : 1 }}
        dragSnapToOrigin
        dragTransition={{ bounceStiffness: 400, bounceDamping: 32 }}
        onDragEnd={onDragEnd}
      >
        {/* Tap the left third to go back, the rest to go forward. Buttons below do the same for keyboards. */}
        <div
          role="presentation"
          className="absolute inset-y-0 left-0 w-1/3"
          onClick={() => tap(-1)}
        />
        <div
          role="presentation"
          className="absolute inset-y-0 right-0 w-2/3"
          onClick={() => tap(1)}
        />
        <div
          className="pointer-events-none relative flex flex-1 items-center overflow-hidden px-6"
          aria-live="polite"
        >
          {recap === undefined ? (
            <p className="text-ink-muted">Putting your month together</p>
          ) : (
            <AnimatePresence initial={false} mode="popLayout" custom={dir}>
              <motion.div
                key={current ? current.id : 'summary'}
                custom={dir}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className={current ? 'w-full' : 'pointer-events-auto w-full'}
              >
                {current ? (
                  <NumberSlide slide={current} reduce={reduce} />
                ) : (
                  <SummarySlide recap={recap} name={name} reduce={reduce} />
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </motion.div>

      <div className="pb-safe flex items-center justify-between gap-2 px-3 pb-3">
        <Button
          variant="ghost"
          className="min-h-12 min-w-12"
          disabled={index === 0}
          onClick={() => step(-1)}
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
          Back
        </Button>
        <p className="tabular text-sm text-ink-muted">
          {index + 1} of {count}
        </p>
        <Button
          variant="ghost"
          className="min-h-12 min-w-12"
          disabled={index === last}
          onClick={() => step(1)}
        >
          Next
          <ChevronRight aria-hidden="true" className="size-5" />
        </Button>
      </div>
    </motion.div>,
    document.body,
  )
}

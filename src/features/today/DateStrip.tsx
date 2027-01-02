import { ChevronLeft, ChevronRight } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSelectedDate } from '@/app/selectedDate'
import { addDays, fromKey, rangeKeys, todayKey } from '@/core/dates'
import { select } from '@/core/haptics'
import type { DateKey } from '@/core/types'
import { cn } from '@/ui/cn'
import { IconButton } from '@/ui/IconButton'
import { spring } from '@/ui/motionTokens'

const weekdayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short' })
const monthFmt = new Intl.DateTimeFormat('en-GB', { month: 'long' })

/** How far back the strip goes, and how many (disabled) days after today it shows. */
const DAYS_BACK = 90
const DAYS_AHEAD = 10
const DRAG_THRESHOLD = 5

/**
 * Horizontally scrollable day strip: swipe on a phone; drag, arrows or shift+wheel on a laptop.
 * The selected day is centred, today is marked, and a "Today" button appears once you are off it.
 * Only horizontal movement is captured (touch-action: pan-x), so the page still scrolls vertically.
 */
export const DateStrip = memo(function DateStrip() {
  const { date, setDate } = useSelectedDate()
  const reduce = useReducedMotion()
  const today = todayKey()
  // Labels are formatted once per day, not on every render (the strip has ~94 buttons).
  const days = useMemo(
    () =>
      rangeKeys(addDays(today, -DAYS_BACK), addDays(today, DAYS_AHEAD)).map((k) => {
        const d = fromKey(k)
        const weekday = weekdayFmt.format(d)
        const day = d.getDate()
        // Starts with the text on the button, so voice control finds it by what is on screen.
        return { k, label: `${weekday} ${day} ${monthFmt.format(d)}`, weekday, day }
      }),
    [today],
  )
  /** Set when the day changed from the keyboard, so focus follows the selection. */
  const keyMoved = useRef(false)

  const scroller = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null)
  const [away, setAway] = useState(false)

  const centre = useCallback(
    (k: DateKey, smooth: boolean) => {
      const box = scroller.current
      const el = box?.querySelector<HTMLElement>(`[data-day="${k}"]`)
      if (!box || !el) return
      const left = el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2
      if (smooth && !reduce && typeof box.scrollTo === 'function') {
        box.scrollTo({ left, behavior: 'smooth' })
      } else {
        box.scrollLeft = left
      }
    },
    [reduce],
  )

  const measure = useCallback(() => {
    const box = scroller.current
    const el = box?.querySelector<HTMLElement>(`[data-day="${todayKey()}"]`)
    if (!box || !el || box.clientWidth === 0) return
    const mid = el.offsetLeft + el.offsetWidth / 2
    setAway(mid < box.scrollLeft || mid > box.scrollLeft + box.clientWidth)
  }, [])

  // Centre the selected day on first paint (instantly) and whenever it changes (smoothly).
  const first = useRef(true)
  useLayoutEffect(() => {
    centre(date, !first.current)
    first.current = false
    measure()
    if (keyMoved.current) {
      keyMoved.current = false
      scroller.current?.querySelector<HTMLElement>(`[data-day="${date}"]`)?.focus()
    }
  }, [date, centre, measure])

  useEffect(() => {
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [measure])

  const go = (k: DateKey) => {
    if (k > today || k === date) return
    select()
    setDate(k)
  }
  const page = (dir: -1 | 1) => {
    const box = scroller.current
    if (!box) return
    const by = Math.max(box.clientWidth * 0.8, 48) * dir
    if (typeof box.scrollBy === 'function') {
      box.scrollBy({ left: by, behavior: reduce ? 'auto' : 'smooth' })
    } else {
      box.scrollLeft += by
    }
  }
  const jumpToday = () => {
    if (date === today) centre(today, true)
    else {
      select()
      setDate(today)
    }
  }

  // Roving focus: the strip is one Tab stop (the selected day); arrows move between days.
  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, PageUp: -7, PageDown: 7 }
    let next: DateKey | null = null
    if (e.key in step) next = addDays(date, step[e.key] ?? 0)
    else if (e.key === 'Home') next = days[0]?.k ?? null
    else if (e.key === 'End') next = today
    if (!next) return
    e.preventDefault()
    const earliest = days[0]?.k
    if (earliest && next < earliest) next = earliest
    if (next > today) next = today
    if (next === date) return
    keyMoved.current = true
    go(next)
  }

  // Mouse drag-to-scroll. Touch scrolls natively, and its pointer events must not reach the page's
  // day-swipe handler, or a swipe along the strip would also change the day.
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') {
      e.stopPropagation()
      return
    }
    if (e.pointerType !== 'mouse' || e.button !== 0 || !scroller.current) return
    drag.current = { x: e.clientX, left: scroller.current.scrollLeft, moved: false }
  }
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    const box = scroller.current
    if (!d || !box) return
    const dx = e.clientX - d.x
    if (!d.moved && Math.abs(dx) < DRAG_THRESHOLD) return
    if (!d.moved) {
      d.moved = true
      box.style.scrollSnapType = 'none'
      box.setPointerCapture(e.pointerId)
    }
    box.scrollLeft = d.left - dx
  }
  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') e.stopPropagation()
    const d = drag.current
    drag.current = null
    const box = scroller.current
    if (d?.moved && box) {
      box.style.scrollSnapType = ''
      // The click that follows a drag release must not select a day.
      const swallow = (ev: Event) => ev.stopPropagation()
      box.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => box.removeEventListener('click', swallow, { capture: true }), 0)
    }
  }

  return (
    <div role="group" aria-label="Choose day" className="flex items-center gap-1">
      <IconButton
        icon={ChevronLeft}
        label="Earlier days"
        onClick={() => page(-1)}
        className="max-sm:hidden"
      />
      <div
        ref={scroller}
        onScroll={measure}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className={cn(
          'relative flex min-w-0 flex-1 snap-x snap-proximity gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          // Spacers (not padding) let the first and last day scroll to the middle; padding would
          // set a minimum width and push the arrows past the edge on desktop.
          "before:w-[calc(50%-1.75rem)] before:shrink-0 before:content-[''] after:w-[calc(50%-1.75rem)] after:shrink-0 after:content-['']",
          'touch-pan-x [mask-image:linear-gradient(to_right,transparent,#000_1.25rem,#000_calc(100%-1.25rem),transparent)]',
          'lg:cursor-grab',
        )}
      >
        {days.map(({ k, label, weekday, day }) => {
          const selected = k === date
          return (
            <button
              key={k}
              type="button"
              data-day={k}
              disabled={k > today}
              aria-label={label}
              tabIndex={selected ? 0 : -1}
              onKeyDown={onKeyDown}
              aria-current={k === today ? 'date' : undefined}
              aria-pressed={selected}
              onClick={() => go(k)}
              className={cn(
                'relative isolate flex min-h-11 w-12 shrink-0 snap-center flex-col items-center justify-center rounded-lg text-center',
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
              <span className={cn('text-xs leading-none', !selected && 'text-ink-muted')}>
                {weekday}
              </span>{' '}
              <span className="tabular mt-1 text-sm leading-none font-semibold">{day}</span>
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
      {(date !== today || away) && (
        <button
          type="button"
          onClick={jumpToday}
          className="press min-h-11 shrink-0 rounded-md px-2 text-sm font-medium text-accent hover:bg-surface-2"
        >
          Today
        </button>
      )}
      <IconButton
        icon={ChevronRight}
        label="Later days"
        onClick={() => page(1)}
        className="max-sm:hidden"
      />
    </div>
  )
})

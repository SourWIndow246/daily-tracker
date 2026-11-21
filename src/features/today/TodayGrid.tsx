import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { FeatureModule } from '@/app/feature'
import type { DateKey } from '@/core/types'
import { cn } from '@/ui/cn'
import { Stagger, StaggerItem } from '@/ui/Reveal'
import { cardAnchor } from './today.logic'

export type TodayWidget = NonNullable<FeatureModule['todayWidgets']>[number]

export interface TodayGridProps {
  widgets: readonly TodayWidget[]
  date: DateKey
  /** Shown in place of a widget's own card (e.g. the "add a habit" teaching row for Habits). */
  replace?: Partial<Record<string, ReactNode>>
}

/** The grid counts as settled once its content has stopped changing for this long... */
const QUIET_MS = 100
/** ...or after this long at most, so a chatty widget can never keep it hidden. */
const MAX_WAIT_MS = 350

/**
 * Each widget fills in when its own database query resolves, a few frames apart, and every fill-in
 * pushes the bands below it down (a layout shift). The grid keeps its place but stays transparent
 * until the content has gone quiet, so it appears once, already at its final size.
 */
function useSettled(ref: React.RefObject<HTMLElement | null>): boolean {
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let quiet: number | undefined
    const done = () => setSettled(true)
    const observer = new MutationObserver(() => {
      window.clearTimeout(quiet)
      quiet = window.setTimeout(done, QUIET_MS)
    })
    observer.observe(el, { childList: true, subtree: true, characterData: true })
    quiet = window.setTimeout(done, QUIET_MS)
    const max = window.setTimeout(done, MAX_WAIT_MS)
    return () => {
      observer.disconnect()
      window.clearTimeout(quiet)
      window.clearTimeout(max)
    }
  }, [ref])
  return settled
}

/**
 * Today's cards as one calm list, in the order the person chose. Phone: one column. Laptop: two
 * balanced columns that still read top to bottom, left then right. Every card carries an anchor
 * (`card-<id>`) so the day checklist and shortcuts can scroll to it.
 */
export function TodayGrid({ widgets, date, replace }: TodayGridProps) {
  const ref = useRef<HTMLDivElement>(null)
  const settled = useSettled(ref)
  return (
    <div ref={ref} className={cn('transition-opacity duration-150', !settled && 'opacity-0')}>
      <Stagger as="ul" className="gap-x-6 lg:columns-2">
        {widgets.map(({ id, Component }) => (
          <StaggerItem
            as="li"
            key={id}
            id={cardAnchor(id)}
            className="mb-3 min-w-0 scroll-mt-4 break-inside-avoid empty:hidden"
          >
            {replace?.[id] ?? <Component date={date} />}
          </StaggerItem>
        ))}
      </Stagger>
    </div>
  )
}

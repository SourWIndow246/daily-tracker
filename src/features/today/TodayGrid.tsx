import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { FeatureModule } from '@/app/feature'
import type { DateKey } from '@/core/types'
import { cn } from '@/ui/cn'
import { Stagger, StaggerItem } from '@/ui/Reveal'
import { BandSection } from './BandSection'
import { BANDS, bandOf, type Band } from './today.logic'

export type TodayWidget = NonNullable<FeatureModule['todayWidgets']>[number]

export interface TodayGridProps {
  widgets: readonly TodayWidget[]
  date: DateKey
  /** One-line summary per finished band; that band folds to it. */
  summaries?: Partial<Record<Band, string>>
  /** Muted hint beside a band's title. */
  notes?: Partial<Record<Band, string>>
  /** Shown above a band's widgets (e.g. the "add a habit" teaching row). */
  leading?: Partial<Record<Band, ReactNode>>
}

// Phone: Check-in, Do, Capture stacked. Laptop: Check-in then Capture on the left, Do on the right,
// so the check-in sits above the fold.
const BAND_CLASS: Record<Band, string> = {
  checkin: 'lg:col-start-1 lg:row-start-1',
  do: 'lg:col-start-2 lg:row-span-2 lg:row-start-1',
  capture: 'lg:col-start-1 lg:row-start-2',
}
const LIST_CLASS: Record<Band, string> = {
  checkin: 'grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-1',
  do: 'grid grid-cols-1 gap-3',
  capture: 'grid grid-cols-1 gap-3 md:grid-cols-2',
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

/** Today widgets grouped into three labelled bands. Widgets keep their registry order. */
export function TodayGrid({ widgets, date, summaries, notes, leading }: TodayGridProps) {
  const ref = useRef<HTMLDivElement>(null)
  const settled = useSettled(ref)
  return (
    <div
      ref={ref}
      className={cn(
        'grid grid-cols-1 gap-x-6 gap-y-5 lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:items-start',
        'transition-opacity duration-150',
        !settled && 'opacity-0',
      )}
    >
      {BANDS.map(({ id, title }) => {
        const inBand = widgets.filter((w) => bandOf(w.id) === id)
        const lead = leading?.[id]
        if (inBand.length === 0 && !lead) return null
        return (
          <BandSection
            key={id}
            id={`band-${id}`}
            title={title}
            date={date}
            note={notes?.[id]}
            summary={summaries?.[id]}
            className={BAND_CLASS[id]}
          >
            {lead}
            <Stagger as="ul" className={cn(LIST_CLASS[id], lead ? 'mt-3' : undefined)}>
              {inBand.map(({ id: wid, size, Component }) => (
                <StaggerItem
                  as="li"
                  key={wid}
                  className={cn(
                    'min-w-0 *:h-full empty:hidden',
                    id === 'checkin' && size !== 'sm' && 'md:col-span-2 lg:col-span-1',
                  )}
                >
                  <Component date={date} />
                </StaggerItem>
              ))}
            </Stagger>
          </BandSection>
        )
      })}
    </div>
  )
}

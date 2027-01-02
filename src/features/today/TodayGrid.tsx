import { useRef, type ReactNode } from 'react'
import type { FeatureModule } from '@/app/feature'
import type { DateKey } from '@/core/types'
import { cn } from '@/ui/cn'
import { Stagger, StaggerItem } from '@/ui/Reveal'
import { useSettled } from '@/ui/useSettled'
import { cardAnchor } from './today.logic'

export type TodayWidget = NonNullable<FeatureModule['todayWidgets']>[number]

export interface TodayGridProps {
  widgets: readonly TodayWidget[]
  date: DateKey
  /** Shown in place of a widget's own card (e.g. the "add a habit" teaching row for Habits). */
  replace?: Partial<Record<string, ReactNode>>
}

/**
 * Today's cards as one calm list, in the order the person chose. Phone: one column. Laptop: two
 * or three balanced columns that still read top to bottom, left then right. Every card carries an anchor
 * (`card-<id>`) so the day checklist and shortcuts can scroll to it.
 */
export function TodayGrid({ widgets, date, replace }: TodayGridProps) {
  const ref = useRef<HTMLDivElement>(null)
  const settled = useSettled(ref)
  return (
    <div ref={ref} className={cn('transition-opacity duration-150', !settled && 'opacity-0')}>
      <Stagger as="ul" className="gap-x-4 lg:columns-2 min-[86rem]:columns-3">
        {widgets.map(({ id, Component }) => (
          <StaggerItem
            as="li"
            key={id}
            id={cardAnchor(id)}
            className="mb-3 min-w-0 lg:mb-4 scroll-mt-4 break-inside-avoid empty:hidden"
          >
            {replace?.[id] ?? <Component date={date} />}
          </StaggerItem>
        ))}
      </Stagger>
    </div>
  )
}

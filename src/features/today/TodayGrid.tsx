import type { FeatureModule } from '@/app/feature'
import type { DateKey } from '@/core/types'
import { cn } from '@/ui/cn'
import { Stagger, StaggerItem } from '@/ui/Reveal'

export type TodayWidget = NonNullable<FeatureModule['todayWidgets']>[number]

/** 1 column on phones, 2 at md, 3-column bento at lg where `lg` widgets span two columns. */
export function TodayGrid({ widgets, date }: { widgets: readonly TodayWidget[]; date: DateKey }) {
  return (
    <Stagger as="ul" className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      {widgets.map(({ id, size, Component }) => (
        <StaggerItem
          as="li"
          key={id}
          className={cn('min-w-0', size === 'lg' && 'md:col-span-2 lg:col-span-2')}
        >
          <Component date={date} />
        </StaggerItem>
      ))}
    </Stagger>
  )
}

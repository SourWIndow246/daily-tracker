import { Suspense } from 'react'
import { ErrorBoundary } from '@/app/ErrorBoundary'
import type { FeatureModule } from '@/app/feature'
import { Stagger, StaggerItem } from '@/ui/Reveal'
import { Skeleton } from '@/ui/Skeleton'

type InsightCard = NonNullable<FeatureModule['insightCards']>[number]

interface Props {
  cards: readonly InsightCard[]
  range: { from: string; to: string }
}

/** Renders the cards every feature registered, in `order`. One broken card never takes the page down. */
export function InsightCardsGrid({ cards, range }: Props) {
  const sorted = [...cards].sort((a, b) => a.order - b.order)
  return (
    <Stagger
      as="ul"
      gap={0.06}
      className="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 lg:grid-cols-3"
    >
      {sorted.map(({ id, Component }) => (
        <StaggerItem as="li" key={id} className="min-w-0">
          <ErrorBoundary>
            <Suspense fallback={<Skeleton className="h-40 w-full" />}>
              <Component range={range} />
            </Suspense>
          </ErrorBoundary>
        </StaggerItem>
      ))}
    </Stagger>
  )
}

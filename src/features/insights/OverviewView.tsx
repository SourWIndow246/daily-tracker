import { useMemo, useRef } from 'react'
import { registry } from '@/app/registry'
import { addDays, todayKey, weekRange } from '@/core/dates'
import { useSettings } from '@/core/settings'
import { cn } from '@/ui/cn'
import { Skeleton } from '@/ui/Skeleton'
import { useSettled } from '@/ui/useSettled'
import { Stagger, StaggerItem } from '@/ui/Reveal'
import { RecapEntryCard } from './RecapCards'
import { WhatAffectsWhatCard } from './WhatAffectsWhatCard'
import { HeadlineStats } from './HeadlineStats'
import { pausedDaysIn } from '@/features/habits/habits.rest'
import { InsightCardsGrid } from './InsightCardsGrid'
import { MAX_HEATMAP_WEEKS } from './heatmapRange'
import { YearHeatmap } from './YearHeatmap'
import { partsMap, periodStats, previousRange, scoreMap, type DateRange } from './insights.logic'
import { useInsightsData } from './useInsightsData'

/** Shown in their own views, so Overview does not repeat them. */
const HOSTED_ELSEWHERE = new Set(['insights-streaks'])

/** The slower cards, revealed together once they have their final height. */
function MoreCards({ range }: { range: DateRange }) {
  const ref = useRef<HTMLDivElement>(null)
  const settled = useSettled(ref)
  const cards = useMemo(() => registry.insightCards.filter((c) => !HOSTED_ELSEWHERE.has(c.id)), [])
  return (
    <div
      ref={ref}
      className={cn(
        'flex flex-col gap-4 transition-opacity duration-150 empty:hidden',
        !settled && 'opacity-0',
      )}
    >
      <RecapEntryCard />
      <WhatAffectsWhatCard />
      <section aria-labelledby="insight-highlights">
        <h2 id="insight-highlights" className="mb-3 text-xl">
          Highlights
        </h2>
        <InsightCardsGrid cards={cards} range={range} />
      </section>
    </div>
  )
}

export function OverviewView({ range }: { range: DateRange }) {
  const settings = useSettings()
  const today = todayKey()
  const { weekStartsOn } = settings
  const prev = useMemo(() => previousRange(range), [range])
  const yearFrom = useMemo(
    () => addDays(weekRange(today, weekStartsOn).from, -(MAX_HEATMAP_WEEKS - 1) * 7),
    [today, weekStartsOn],
  )
  const data = useInsightsData(prev.from < yearFrom ? prev.from : yearFrom, today)
  const derived = useMemo(() => {
    if (!data) return null
    const yearRange = { from: yearFrom, to: today }
    return {
      stats: periodStats(range, data, settings),
      prevStats: periodStats(prev, data, settings),
      parts: partsMap(yearRange, data, settings),
      scores: scoreMap(yearRange, data, settings),
      paused: pausedDaysIn(data.pauses ?? [], yearRange.from, yearRange.to),
    }
  }, [data, range, prev, settings, yearFrom, today])
  return (
    <Stagger className="flex flex-col gap-4">
      {derived ? (
        <>
          <StaggerItem>
            <HeadlineStats stats={derived.stats} prev={derived.prevStats} />
          </StaggerItem>
          <StaggerItem>
            <YearHeatmap
              parts={derived.parts}
              scores={derived.scores}
              paused={derived.paused}
              today={today}
              weekStartsOn={weekStartsOn}
            />
          </StaggerItem>
          <MoreCards range={range} />
        </>
      ) : (
        <>
          <Skeleton className="h-72 w-full md:h-32" />
          <Skeleton className="h-64 w-full" />
        </>
      )}
    </Stagger>
  )
}

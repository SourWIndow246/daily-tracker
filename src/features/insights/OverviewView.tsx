import { useMemo } from 'react'
import { registry } from '@/app/registry'
import { addDays, todayKey, weekRange } from '@/core/dates'
import { useSettings } from '@/core/settings'
import { Skeleton } from '@/ui/Skeleton'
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
  const cards = useMemo(() => registry.insightCards.filter((c) => !HOSTED_ELSEWHERE.has(c.id)), [])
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
        </>
      ) : (
        <>
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-48 w-full" />
        </>
      )}
      <StaggerItem>
        <RecapEntryCard />
      </StaggerItem>
      <StaggerItem>
        <WhatAffectsWhatCard />
      </StaggerItem>
      <StaggerItem as="section" aria-labelledby="insight-highlights">
        <h2 id="insight-highlights" className="mb-3 text-xl">
          Highlights
        </h2>
        <InsightCardsGrid cards={cards} range={range} />
      </StaggerItem>
    </Stagger>
  )
}

import { useMemo, useState } from 'react'
import { registry } from '@/app/registry'
import { addDays, todayKey, weekRange } from '@/core/dates'
import { useSettings } from '@/core/settings'
import { Chip } from '@/ui/Chip'
import { PageHeader } from '@/ui/PageHeader'
import { Skeleton } from '@/ui/Skeleton'
import { Stagger, StaggerItem } from '@/ui/Reveal'
import { HeadlineStats } from './HeadlineStats'
import { InsightCardsGrid } from './InsightCardsGrid'
import { YearHeatmap } from './YearHeatmap'
import {
  RANGE_PRESETS,
  clampRange,
  partsMap,
  periodStats,
  previousRange,
  rangeFor,
  scoreMap,
  type RangePreset,
} from './insights.logic'
import { useInsightsData } from './useInsightsData'

const HEATMAP_WEEKS = 53

export default function InsightsPage() {
  const settings = useSettings()
  const [preset, setPreset] = useState<RangePreset>('thisWeek')
  const today = todayKey()
  const { weekStartsOn } = settings

  const range = useMemo(
    () => clampRange(rangeFor(preset, today, weekStartsOn), today),
    [preset, today, weekStartsOn],
  )
  const prev = useMemo(() => previousRange(range), [range])
  const yearFrom = useMemo(
    () => addDays(weekRange(today, weekStartsOn).from, -(HEATMAP_WEEKS - 1) * 7),
    [today, weekStartsOn],
  )
  const windowFrom = prev.from < yearFrom ? prev.from : yearFrom

  const data = useInsightsData(windowFrom, today)
  const derived = useMemo(() => {
    if (!data) return null
    const yearRange = { from: yearFrom, to: today }
    return {
      stats: periodStats(range, data, settings),
      prevStats: periodStats(prev, data, settings),
      parts: partsMap(yearRange, data, settings),
      scores: scoreMap(yearRange, data, settings),
    }
  }, [data, range, prev, settings, yearFrom, today])

  return (
    <>
      <PageHeader title="Insights" subtitle="How your days add up" />
      <div
        role="group"
        aria-label="Date range"
        className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4"
      >
        {RANGE_PRESETS.map((p) => (
          <Chip
            key={p.id}
            selected={p.id === preset}
            layoutId="insights-range"
            onClick={() => setPreset(p.id)}
            className="shrink-0"
          >
            {p.label}
          </Chip>
        ))}
      </div>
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
        <StaggerItem as="section" aria-labelledby="insight-highlights">
          <h2 id="insight-highlights" className="mb-3 text-xl">
            Highlights
          </h2>
          <InsightCardsGrid cards={registry.insightCards} range={range} />
        </StaggerItem>
      </Stagger>
    </>
  )
}

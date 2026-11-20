import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Plus } from 'lucide-react'
import { useSelectedDate } from '@/app/selectedDate'
import { RANGES } from '@/features/health/constants'
import { MoodTab } from '@/features/health/MoodTab'
import { SleepTab } from '@/features/health/SleepTab'
import { SleepVsMoodCard } from '@/features/health/InsightCards'
import { WaterTab } from '@/features/health/WaterTab'
import { WorkoutQuickAdd } from '@/features/health/WorkoutQuickAdd'
import { WorkoutsTab } from '@/features/health/WorkoutsTab'
import { WeightTrendView } from '@/features/weight/WeightTrendView'
import { Button } from '@/ui/Button'
import { Chip } from '@/ui/Chip'
import { PageHeader } from '@/ui/PageHeader'
import { Sheet } from '@/ui/Sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/ui/Tabs'
import { HabitsView, MoneyView } from './HabitsMoneyViews'
import { OverviewView } from './OverviewView'
import { useTrendRange } from './useTrendRange'

const VIEWS = [
  { id: 'overview', label: 'Overview' },
  { id: 'mood', label: 'Mood' },
  { id: 'sleep', label: 'Sleep' },
  { id: 'water', label: 'Water' },
  { id: 'habits', label: 'Habits' },
  { id: 'money', label: 'Money' },
  { id: 'workouts', label: 'Workouts' },
  { id: 'weight', label: 'Weight' },
] as const
type ViewId = (typeof VIEWS)[number]['id']

const isView = (v: string | null): v is ViewId => VIEWS.some((x) => x.id === v)

/** Trends: one page, one shared range, a view per area of life. `?view=` picks the view. */
export default function InsightsPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('view')
  const view: ViewId = isView(raw) ? raw : 'overview'
  const { days, range, setDays } = useTrendRange()
  const { date } = useSelectedDate()
  const [logging, setLogging] = useState(false)
  const strip = useRef<HTMLDivElement>(null)
  // Keep the active tab in view: the strip scrolls sideways on phones.
  useEffect(() => {
    const active = strip.current?.querySelector<HTMLElement>('[role="tab"][data-state="active"]')
    // scrollIntoView is missing in some test environments.
    active?.scrollIntoView?.({ inline: 'center', block: 'nearest' })
  }, [view])
  return (
    <>
      <PageHeader
        title="Trends"
        subtitle="How your days add up"
        action={
          view === 'workouts' ? (
            <Button onClick={() => setLogging(true)}>
              <Plus aria-hidden="true" className="size-4" />
              Workout
            </Button>
          ) : undefined
        }
      />
      <Tabs value={view} onValueChange={(v) => setParams({ view: v }, { replace: true })}>
        <div
          ref={strip}
          className="-mx-4 overflow-x-auto px-4 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_right,#000_calc(100%-1rem),transparent)]"
        >
          <TabsList aria-label="Trends views" className="w-max min-w-full">
            {VIEWS.map((v) => (
              <TabsTrigger key={v.id} value={v.id} className="shrink-0">
                {v.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <div
          role="group"
          aria-label="Date range"
          className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4"
        >
          {RANGES.map((r) => (
            <Chip
              key={r.days}
              selected={days === r.days}
              layoutId="trends-range"
              onClick={() => setDays(r.days)}
              className="shrink-0"
            >
              {r.label}
            </Chip>
          ))}
        </div>
        <TabsContent value="overview">
          <OverviewView range={range} />
        </TabsContent>
        <TabsContent value="mood">
          <MoodTab days={days} />
        </TabsContent>
        <TabsContent value="sleep">
          <div className="flex flex-col gap-4">
            <SleepTab days={days} />
            <SleepVsMoodCard range={range} />
          </div>
        </TabsContent>
        <TabsContent value="water">
          <WaterTab days={days} />
        </TabsContent>
        <TabsContent value="habits">
          <HabitsView range={range} />
        </TabsContent>
        <TabsContent value="money">
          <MoneyView range={range} />
        </TabsContent>
        <TabsContent value="workouts">
          <WorkoutsTab days={days} onLog={() => setLogging(true)} />
        </TabsContent>
        <TabsContent value="weight">
          <WeightTrendView />
        </TabsContent>
      </Tabs>
      <Sheet open={logging} onOpenChange={setLogging} title="Log workout">
        <WorkoutQuickAdd date={date} onDone={() => setLogging(false)} />
      </Sheet>
    </>
  )
}

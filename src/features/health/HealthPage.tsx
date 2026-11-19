import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useSelectedDate } from '@/app/selectedDate'
import { Button } from '@/ui/Button'
import { Chip } from '@/ui/Chip'
import { PageHeader } from '@/ui/PageHeader'
import { Sheet } from '@/ui/Sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/ui/Tabs'
import { RANGES, type RangeDays } from './constants'
import { MoodTab } from './MoodTab'
import { SleepTab } from './SleepTab'
import { WaterTab } from './WaterTab'
import { WorkoutQuickAdd } from './WorkoutQuickAdd'
import { WorkoutsTab } from './WorkoutsTab'

export default function HealthPage() {
  const { date } = useSelectedDate()
  const [days, setDays] = useState<RangeDays>(30)
  const [logging, setLogging] = useState(false)
  return (
    <>
      <PageHeader
        title="Health"
        subtitle="Mood, sleep, water and movement"
        action={
          <Button onClick={() => setLogging(true)}>
            <Plus aria-hidden="true" className="size-4" />
            Workout
          </Button>
        }
      />
      <Tabs defaultValue="mood">
        <TabsList aria-label="Health sections">
          <TabsTrigger value="mood">Mood</TabsTrigger>
          <TabsTrigger value="sleep">Sleep</TabsTrigger>
          <TabsTrigger value="water">Water</TabsTrigger>
          <TabsTrigger value="workouts">Workouts</TabsTrigger>
        </TabsList>
        <div role="group" aria-label="Date range" className="mt-4 flex flex-wrap gap-2">
          {RANGES.map((r) => (
            <Chip
              key={r.days}
              selected={days === r.days}
              layoutId="health-range"
              onClick={() => setDays(r.days)}
            >
              {r.label}
            </Chip>
          ))}
        </div>
        <TabsContent value="mood">
          <MoodTab days={days} />
        </TabsContent>
        <TabsContent value="sleep">
          <SleepTab days={days} />
        </TabsContent>
        <TabsContent value="water">
          <WaterTab days={days} />
        </TabsContent>
        <TabsContent value="workouts">
          <WorkoutsTab days={days} onLog={() => setLogging(true)} />
        </TabsContent>
      </Tabs>
      <Sheet open={logging} onOpenChange={setLogging} title="Log workout">
        <WorkoutQuickAdd date={date} onDone={() => setLogging(false)} />
      </Sheet>
    </>
  )
}

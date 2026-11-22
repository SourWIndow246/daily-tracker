import { useEffect, useRef } from 'react'
import { Footprints } from 'lucide-react'
import { Card } from '@/ui/Card'
import { CountUp } from '@/ui/CountUp'
import { ProgressRing } from '@/ui/ProgressRing'
import { formatSteps, stepsProgress, stepsSub } from './steps.logic'

/** The ring fills and the number counts up the first time the card shows in a session; after that it is just drawn. */
let announced = false

/** Test hook: forget that the card has been shown. */
export function resetStepsCardIntro(): void {
  announced = false
}

export interface StepsCardProps {
  /** Steps for the day, or null when nothing is recorded. */
  steps: number | null
  goal: number
}

/** Today row: a progress ring toward the daily steps goal, the count and what is left. */
export function StepsCard({ steps, goal }: StepsCardProps) {
  const intro = useRef(!announced)
  useEffect(() => {
    announced = true
  }, [])
  const count = steps ?? 0
  const { ratio } = stepsProgress(count, goal)
  return (
    <Card compact>
      <div className="flex min-h-14 items-center gap-3">
        <ProgressRing
          value={ratio}
          max={1}
          label="Steps toward your goal"
          size={56}
          strokeWidth={6}
          halo
          animateIn={intro.current}
          decorative
        >
          <Footprints aria-hidden="true" className="size-5 text-accent" />
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <span className="text-sm text-ink-muted">Steps</span>
          <p className="tabular text-2xl leading-tight font-semibold text-ink">
            {steps !== null && intro.current ? (
              <CountUp value={steps} format={formatSteps} />
            ) : (
              formatSteps(count)
            )}
          </p>
          <p className="text-xs leading-snug text-ink-muted [overflow-wrap:anywhere]">
            {stepsSub(steps, goal)}
          </p>
        </div>
      </div>
    </Card>
  )
}

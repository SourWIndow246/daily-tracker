import { useEffect, useRef, useState } from 'react'
import { animate, useReducedMotion } from 'motion/react'
import { Footprints } from 'lucide-react'
import { todayKey } from '@/core/dates'
import { Burst } from '@/ui/Burst'
import { cn } from '@/ui/cn'
import { CAN_ANIMATE, DURATION, EASE_OUT } from '@/ui/motionTokens'
import { Card } from '@/ui/Card'
import { CountUp } from '@/ui/CountUp'
import { ProgressRing } from '@/ui/ProgressRing'
import { introPending, markIntroShown } from './steps.intro'
import { crossedGoal, formatSteps, stepsProgress, stepsSub } from './steps.logic'

export interface StepsCardProps {
  /** Steps for the day, or null when nothing is recorded. */
  steps: number | null
  goal: number
  /** The day shown. When given, only today's count crossing the goal celebrates. */
  date?: string
}

const BURST_COLORS = ['var(--success)', 'var(--accent)'] as const

/** The ring stroke fades to the success green once the goal is reached (240ms ease-out). */
const RING_STROKE =
  '[&_circle.stroke-accent]:transition-[stroke] [&_circle.stroke-accent]:duration-240 [&_circle.stroke-accent]:ease-(--ease-out)'

/** Today row: a progress ring toward the daily steps goal, the count and what is left. */
export function StepsCard({ steps, goal, date }: StepsCardProps) {
  const [intro] = useState(introPending)
  useEffect(() => {
    markIntroShown()
  }, [])
  const count = steps ?? 0
  const { ratio, reached } = stepsProgress(count, goal)
  const reduce = useReducedMotion()
  const ringRef = useRef<HTMLDivElement>(null)
  const prev = useRef<{ date: string | undefined; steps: number | null } | null>(null)
  const [burst, setBurst] = useState(false)

  // Goal crossed while mounted: a quick pop (motion, like the rest of the card, so it stays
  // interruptible and adds no GSAP work here) and a burst. The stroke colour is plain CSS state.
  useEffect(() => {
    const before = prev.current
    prev.current = { date, steps }
    // A change of day swaps the count; that is never the goal being crossed.
    const sameDay =
      before !== null && before.date === date && (date === undefined || date === todayKey())
    if (!CAN_ANIMATE || reduce || !sameDay || !crossedGoal(before.steps, steps, goal))
      return undefined
    setBurst(true)
    const el = ringRef.current
    if (!el) return undefined
    // One keyframed animation, so stopping it can never strand the ring part-way up.
    const pop = animate(el, { scale: [1, 1.1, 1] }, { duration: DURATION.base, ease: EASE_OUT })
    return () => {
      pop.stop()
      void animate(el, { scale: 1 }, { duration: 0 })
    }
  }, [steps, goal, date, reduce])
  return (
    <Card compact>
      <div className="flex min-h-14 items-center gap-3">
        <div
          ref={ringRef}
          className={cn(
            'relative shrink-0 rounded-full',
            RING_STROKE,
            reached && '[&_circle.stroke-accent]:stroke-success',
          )}
        >
          <ProgressRing
            value={ratio}
            max={1}
            label="Steps toward your goal"
            size={56}
            strokeWidth={6}
            halo
            animateIn={intro}
            decorative
          >
            <Footprints aria-hidden="true" className="size-5 text-accent" />
          </ProgressRing>
          {burst && (
            <Burst colors={BURST_COLORS} radius={[34, 46]} onDone={() => setBurst(false)} />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <span className="text-sm text-ink-muted">Steps</span>
          <p className="tabular text-2xl leading-tight font-semibold text-ink">
            {steps !== null && intro ? (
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

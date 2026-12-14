import { useCallback, useEffect, useState } from 'react'
import { animate, useReducedMotion } from 'motion/react'
import { Flame } from 'lucide-react'
import * as haptics from '@/core/haptics'
import { Burst } from '@/ui/Burst'
import { CAN_ANIMATE, spring } from '@/ui/motionTokens'
import { TickNumber } from '@/ui/TickNumber'
import { useToast } from '@/ui/Toast'
import { StreakCelebration } from './StreakCelebration'
import { hasMedal, milestoneReached, type StreakMilestone } from './streakMilestone'

const BURST_COLORS = ['var(--warning)', 'var(--accent)'] as const
const BURST_RADIUS = [16, 30] as const

interface Celebration {
  id: number
  milestone: StreakMilestone
  burst: boolean
  medal: boolean
}

/** Side effects of one celebration; mounted only then, so a plain badge needs no ToastProvider. */
function CelebrationEffects({
  message,
  flameEl,
  motionOk,
}: {
  message: string
  flameEl: HTMLElement | null
  motionOk: boolean
}) {
  const { toast } = useToast()
  useEffect(() => {
    toast({ message, tone: 'success' })
    haptics.success()
    if (!motionOk || !flameEl) return
    void animate([
      [flameEl, { scale: 1.35 }, spring.bouncy],
      [flameEl, { scale: 1 }, spring.bouncy],
    ])
    // Once per celebration (the component is keyed by it).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}

/**
 * Flame plus a ticking streak count; renders nothing for a zero streak. When the streak steps
 * onto 7, 30, 100 or 365 during this session it celebrates: flame pop, burst, a toast, and for
 * 30+ a short three.js medal. Mounting with an existing streak never celebrates.
 */
export function StreakBadge({ streak, unit }: { streak: number; unit: 'day' | 'week' }) {
  const reduce = useReducedMotion()
  const motionOk = CAN_ANIMATE && !reduce
  const [flameEl, setFlameEl] = useState<HTMLSpanElement | null>(null)
  // The previous streak lives in state (initialised to the mount value) so a remount starts quiet.
  const [seen, setSeen] = useState(streak)
  const [celebration, setCelebration] = useState<Celebration | null>(null)
  if (streak !== seen) {
    setSeen(streak)
    const milestone = milestoneReached(seen, streak)
    if (milestone !== null) {
      setCelebration((c) => ({
        id: (c?.id ?? 0) + 1,
        milestone,
        burst: true,
        medal: hasMedal(milestone),
      }))
    }
  }

  const endBurst = useCallback(() => setCelebration((c) => (c ? { ...c, burst: false } : c)), [])
  const endMedal = useCallback(() => setCelebration((c) => (c ? { ...c, medal: false } : c)), [])

  if (streak <= 0) return null
  return (
    <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-warning-ink">
      {celebration && (
        <CelebrationEffects
          key={celebration.id}
          message={`${celebration.milestone}-${unit} streak`}
          flameEl={flameEl}
          motionOk={motionOk}
        />
      )}
      <span ref={setFlameEl} className="relative inline-flex">
        {motionOk && celebration?.burst && (
          <Burst
            key={celebration.id}
            colors={BURST_COLORS}
            radius={BURST_RADIUS}
            count={10}
            size={5}
            onDone={endBurst}
          />
        )}
        <Flame aria-hidden="true" className="size-4" />
      </span>
      <span aria-hidden="true" className="tabular">
        <TickNumber value={streak} />
        {unit === 'day' ? 'd' : 'w'}
      </span>
      <span className="sr-only">{`${streak} ${unit} streak`}</span>
      {motionOk && celebration?.medal && (
        <StreakCelebration
          key={celebration.id}
          anchor={flameEl}
          label={String(celebration.milestone)}
          onDone={endMedal}
        />
      )}
    </span>
  )
}

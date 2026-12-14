import { useCallback, useEffect, useState } from 'react'
import { animate, useReducedMotion } from 'motion/react'
import { Flame } from 'lucide-react'
import * as haptics from '@/core/haptics'
import { Burst } from '@/ui/Burst'
import { CAN_ANIMATE, spring } from '@/ui/motionTokens'
import { TickNumber } from '@/ui/TickNumber'
import { useToast } from '@/ui/Toast'
import { StreakCelebration } from './StreakCelebration'
import { celebrated, hasMedal, milestoneReached, type StreakMilestone } from './streakMilestone'

const BURST_COLORS = ['var(--warning)', 'var(--accent)'] as const
const BURST_RADIUS = [16, 30] as const

interface Celebration {
  id: number
  milestone: StreakMilestone
  /** The toast, haptic and flame pop are still to run (they run once, then this clears). */
  announce: boolean
  burst: boolean
  medal: boolean
}

/** Drops the celebration once nothing of it is left to run. */
const settle = (c: Celebration): Celebration | null => (c.announce || c.burst || c.medal ? c : null)

/** Side effects of one celebration; mounted only then, so a plain badge needs no ToastProvider. */
function CelebrationEffects({
  message,
  flameEl,
  motionOk,
  onAnnounced,
}: {
  message: string
  flameEl: HTMLElement | null
  motionOk: boolean
  onAnnounced: () => void
}) {
  const { toast } = useToast()
  useEffect(() => {
    toast({ message, tone: 'success' })
    haptics.success()
    onAnnounced()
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
export function StreakBadge({
  streak,
  unit,
  habitId = '',
  date = '',
  isToday = true,
}: {
  streak: number
  unit: 'day' | 'week'
  /** With `date`, keys the once-per-session memory of what was celebrated. */
  habitId?: string
  /** The day the streak is counted for; a change of day never celebrates. */
  date?: string
  /** Only today's streak growing is a celebration; browsing other days is not. */
  isToday?: boolean
}) {
  const reduce = useReducedMotion()
  const motionOk = CAN_ANIMATE && !reduce
  const [flameEl, setFlameEl] = useState<HTMLSpanElement | null>(null)
  // The previous streak and day live in state (initialised to the mount values) so a remount
  // starts quiet and a change of selected day is never read as the streak growing.
  const [seen, setSeen] = useState({ streak, date })
  const [celebration, setCelebration] = useState<Celebration | null>(null)
  if (streak !== seen.streak || date !== seen.date) {
    setSeen({ streak, date })
    const milestone = date === seen.date && isToday ? milestoneReached(seen.streak, streak) : null
    if (milestone !== null && !celebrated.has(`${habitId}:${milestone}:${date}`)) {
      setCelebration((c) => ({
        id: (c?.id ?? 0) + 1,
        milestone,
        announce: true,
        burst: true,
        medal: hasMedal(milestone),
      }))
    } else if (streak <= 0 || date !== seen.date) {
      setCelebration(null)
    }
  }

  const onAnnounced = useCallback(() => {
    if (celebration) celebrated.add(`${habitId}:${celebration.milestone}:${date}`)
    setCelebration((c) => (c ? settle({ ...c, announce: false }) : c))
  }, [celebration, habitId, date])
  const endBurst = useCallback(
    () => setCelebration((c) => (c ? settle({ ...c, burst: false }) : c)),
    [],
  )
  const endMedal = useCallback(
    () => setCelebration((c) => (c ? settle({ ...c, medal: false }) : c)),
    [],
  )

  if (streak <= 0) return null
  return (
    <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-warning-ink">
      {celebration?.announce && (
        <CelebrationEffects
          key={celebration.id}
          message={`${celebration.milestone}-${unit} streak`}
          flameEl={flameEl}
          motionOk={motionOk}
          onAnnounced={onAnnounced}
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

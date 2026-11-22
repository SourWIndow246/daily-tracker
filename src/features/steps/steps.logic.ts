import type { Settings } from '@/core/types'

const nf = new Intl.NumberFormat('en-IN')

/** "6,420", "1,02,345". */
export const formatSteps = (n: number): string => nf.format(Math.max(0, Math.round(n)))

export interface StepsProgress {
  /** 0..1, how much of the goal is done. */
  ratio: number
  /** Whole percent, capped at 100 so a 14,000 step day still reads "100%". */
  percent: number
  reached: boolean
}

export function stepsProgress(steps: number, goal: number): StepsProgress {
  const ratio = goal > 0 ? Math.min(1, Math.max(0, steps / goal)) : 0
  return { ratio, percent: Math.floor(ratio * 100), reached: goal > 0 && steps >= goal }
}

/** The line under the number: what is left, or that the goal is done. */
export function stepsSub(steps: number | null, goal: number): string {
  if (steps === null) return 'Nothing recorded for this day'
  const { reached, percent } = stepsProgress(steps, goal)
  if (reached) return 'Goal reached'
  return `${percent}% of ${formatSteps(goal)} · ${formatSteps(goal - steps)} to go`
}

/**
 * Whether the Steps card is offered (and listed in Edit Today): in the Android app with steps
 * switched on, or on any device that has synced steps before (so a disconnected phone keeps its
 * history visible). The card itself hides on a day with nothing to show when sync is off.
 */
export function stepsCardOffered(
  s: Pick<Settings, 'healthConnect'>,
  native: boolean,
): boolean {
  const hc = s.healthConnect
  return (native && hc.enabled && hc.steps) || hc.lastSyncAt !== null
}

/** Streak lengths that get a celebration. */
export const STREAK_MILESTONES = [7, 30, 100, 365] as const
export type StreakMilestone = (typeof STREAK_MILESTONES)[number]

/** Milestones from 30 up also get the three.js medal. */
export const hasMedal = (m: StreakMilestone): boolean => m >= 30

/**
 * The milestone crossed when a streak goes from `prev` to `next`, else null. Only a +1 step
 * onto a milestone counts, so loading a streak of 30 (0 -> 30) or a streak falling never celebrates.
 */
export function milestoneReached(prev: number, next: number): StreakMilestone | null {
  if (next !== prev + 1) return null
  return STREAK_MILESTONES.find((m) => m === next) ?? null
}

/** Milestones already celebrated this session, as `habit:milestone:date`; untick/re-tick stays quiet. */
export const celebrated = new Set<string>()

/** Test hook: forget what was celebrated. */
export function resetStreakCelebrations() {
  celebrated.clear()
}

import { lazy } from 'react'

const makeMedal = () => lazy(() => import('./StreakMedal'))
// React.lazy caches a failed load for good, so a failure swaps in a fresh one for the next milestone.
let medal = makeMedal()

/** The lazy medal component (separate chunk: three.js must never land in the main bundle). */
export const getStreakMedal = () => medal

/** Call after a failed load so the next celebration retries it. */
export function resetStreakMedal() {
  medal = makeMedal()
}

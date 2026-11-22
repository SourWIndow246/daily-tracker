/**
 * Tiny UI state for the focus overlay (open or minimised, and the finish moment). Kept apart
 * from the timer store: the timer is persisted, this is per app run. No heavy imports, so the
 * back-button handler and the Layout can read it without loading the focus view.
 */
import { useSyncExternalStore } from 'react'
import type { FocusTimer } from './focus.timer'

export interface FocusFinished {
  /** The timer that just ended (so a break can follow on the same task). */
  timer: FocusTimer
  /** Minutes logged for a focus phase; 0 after a break. */
  minutes: number
}

export interface FocusUiState {
  open: boolean
  origin?: { x: number; y: number }
  finished: FocusFinished | null
}

let state: FocusUiState = { open: false, finished: null }
const listeners = new Set<() => void>()

function set(next: FocusUiState): void {
  state = next
  for (const l of listeners) l()
}

export const focusUi = {
  get: (): FocusUiState => state,
  /** True while the full-screen view or the finish moment is showing. */
  isShowing: (): boolean => state.open || state.finished !== null,
  open: (origin?: { x: number; y: number }): void => set({ ...state, open: true, origin }),
  /** Back or the chevron: hide the view, the timer keeps running. Also dismisses the finish moment. */
  minimise: (): void => set({ ...state, open: false, finished: null }),
  showFinished: (finished: FocusFinished): void => set({ ...state, open: true, finished }),
  clearFinished: (): void => set({ ...state, finished: null }),
}

export function useFocusUi(): FocusUiState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    focusUi.get,
    focusUi.get,
  )
}

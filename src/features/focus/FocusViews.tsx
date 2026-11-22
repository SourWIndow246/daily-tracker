import { AnimatePresence } from 'motion/react'
import { FocusFinish } from './FocusFinish'
import { FocusView } from './FocusView'
import type { FocusTimer } from './focus.timer'
import type { FocusUiState } from './focus.ui'

export interface FocusViewsProps {
  ui: FocusUiState
  timer: FocusTimer | null
  now: number
  breakMinutes: number
  onPause: () => void
  onResume: () => void
  onAddFive: () => void
  onStop: () => void
  onMinimise: () => void
  onMarkDone: () => void
  onBreak: () => void
}

/** Lazy chunk: the full-screen view and the finish moment, with their exit animation. */
export default function FocusViews({ ui, timer, now, breakMinutes, ...h }: FocusViewsProps) {
  const f = ui.finished
  return (
    <AnimatePresence>
      {f ? (
        <FocusFinish
          key="finish"
          phase={f.timer.phase}
          minutes={f.minutes}
          title={f.timer.title}
          canMarkDone={f.timer.taskId !== null}
          breakMinutes={breakMinutes}
          origin={ui.origin}
          onMarkDone={h.onMarkDone}
          onBreak={h.onBreak}
          onDone={h.onMinimise}
        />
      ) : ui.open && timer ? (
        <FocusView
          key="view"
          timer={timer}
          now={now}
          origin={ui.origin}
          onPause={h.onPause}
          onResume={h.onResume}
          onAddFive={h.onAddFive}
          onStop={h.onStop}
          onMinimise={h.onMinimise}
        />
      ) : null}
    </AnimatePresence>
  )
}

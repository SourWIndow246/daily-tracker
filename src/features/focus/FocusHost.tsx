import { lazy, Suspense, useEffect, useState } from 'react'
import { db } from '@/core/db'
import * as haptics from '@/core/haptics'
import { update } from '@/core/repo'
import { useSettings } from '@/core/settings'
import { useToast } from '@/ui/Toast'
import { logSession } from './focus.data'
import { chime } from './focus.notify'
import { focusStore, useFocusTimer, useNow } from './focus.store'
import { formatMinutes } from './focus.stats'
import { focusUi, useFocusUi } from './focus.ui'
import { FocusPill } from './FocusPill'

const FocusViews = lazy(() => import('./FocusViews'))

/**
 * Mounted once in the app shell. Owns the running timer's lifecycle: finishing (also when the app
 * comes back after the end), logging, the pill while minimised, and the lazy full-screen view.
 */
export function FocusHost() {
  const timer = useFocusTimer()
  const ui = useFocusUi()
  const { focus } = useSettings()
  const { toast } = useToast()
  const now = useNow(timer !== null)
  const [loaded, setLoaded] = useState(false)

  const needed = ui.open || ui.finished !== null
  // Load the view's code the first time it is needed, and keep it so the exit animation can play.
  if (needed && !loaded) setLoaded(true)

  // Time ran out (running, or the app was away): log it once and show the finish moment.
  useEffect(() => {
    if (!timer) return
    const done = focusStore.settle(now)
    if (!done) return
    haptics.success()
    chime()
    if (done.draft) void logSession(done.draft)
    focusUi.showFinished({ timer: done.timer, minutes: done.draft?.minutes ?? 0 })
  }, [timer, now])

  const finished = ui.finished
  const showPill = timer !== null && !ui.open && !finished

  return (
    <>
      {showPill && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 flex justify-center px-4 lg:bottom-6">
          <div className="pointer-events-auto max-w-full">
            <FocusPill timer={timer} now={now} onOpen={(o) => focusUi.open(o)} />
          </div>
        </div>
      )}
      {loaded && (
        <Suspense fallback={null}>
          <FocusViews
            ui={ui}
            timer={timer}
            now={now}
            breakMinutes={focus.breakMinutes}
            onPause={() => {
              haptics.tap()
              focusStore.pause()
            }}
            onResume={() => {
              haptics.tap()
              focusStore.resume()
            }}
            onAddFive={() => {
              haptics.tap()
              focusStore.addFive()
            }}
            onStop={() => {
              const draft = focusStore.stop()
              focusUi.minimise()
              if (draft) {
                void logSession(draft)
                toast(`Logged ${formatMinutes(draft.minutes)} of focus`)
              }
            }}
            onMinimise={() => focusUi.minimise()}
            onMarkDone={() => {
              const id = finished?.timer.taskId
              focusUi.minimise()
              if (!id) return
              void db.tasks.get(id).then((t) => {
                if (t && t.doneAt === null) {
                  haptics.success()
                  return update('tasks', id, { doneAt: Date.now() })
                }
              })
            }}
            onBreak={() => {
              if (!finished) return
              focusUi.clearFinished()
              focusStore.startBreak(finished.timer, focus.breakMinutes)
            }}
          />
        </Suspense>
      )}
    </>
  )
}

import { useState } from 'react'
import { ArrowLeft, PlusCircle } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { success, tap } from '@/core/haptics'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { CAN_ANIMATE, DURATION, EASE_OUT } from '@/ui/motionTokens'
import { Sheet } from '@/ui/Sheet'
import { useToast } from '@/ui/Toast'
import type { FeatureModule } from './feature'
import { useSelectedDate } from './selectedDate'

export type QuickAction = NonNullable<FeatureModule['quickAdd']>[number]

const STAGGER = 0.03
const SLIDE = 24

interface QuickAddSheetProps {
  actions: readonly QuickAction[]
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Item to open straight into (an app shortcut), skipping the menu. */
  startId?: string | null
}

/**
 * The "add to today" sheet. A menu of actions; instant ones (`run`) fire and close, the rest
 * slide their form in within the same sheet, with a back arrow to the menu.
 */
export function QuickAddSheet({ actions, open, onOpenChange, startId = null }: QuickAddSheetProps) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const [seenStart, setSeenStart] = useState<string | null>(null)
  const { date } = useSelectedDate()
  const { toast } = useToast()

  // A shortcut asked for one item: jump into its form (once per request).
  if (startId !== seenStart) {
    setSeenStart(startId)
    if (startId && actions.some((a) => a.id === startId && a.Component)) setActiveId(startId)
  }

  // Closing from outside (Ctrl+K, the tab button) also returns the sheet to its menu.
  if (!open && activeId !== null) setActiveId(null)

  const close = () => onOpenChange(false)
  const active = actions.find((a) => a.id === activeId && a.Component)
  const ActiveForm = active?.Component

  function choose(a: QuickAction) {
    tap()
    if (a.run) {
      const run = a.run
      close()
      void Promise.resolve()
        .then(() => run(date))
        .then((message) => {
          success()
          if (message) toast(message)
        })
        .catch(() => toast({ message: 'Could not save that. Try again.', tone: 'error' }))
      return
    }
    if (a.Component) setActiveId(a.id)
  }

  const menu = (
    <ul className="grid grid-cols-3 gap-2">
      {actions.map((a, i) => (
        <motion.li
          key={a.id}
          initial={CAN_ANIMATE ? { opacity: 0, y: 8 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: DURATION.base, ease: EASE_OUT, delay: i * STAGGER }}
        >
          <Button
            variant="secondary"
            block
            className="min-h-20 flex-col gap-1.5 px-2"
            onClick={() => choose(a)}
          >
            <a.icon aria-hidden="true" className="size-5 text-accent" />
            {a.label}
          </Button>
        </motion.li>
      ))}
    </ul>
  )

  const form =
    active && ActiveForm ? (
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-1">
          <Button variant="ghost" className="-ml-2" onClick={() => setActiveId(null)}>
            <ArrowLeft aria-hidden="true" className="size-4" />
            Back
          </Button>
          <p className="flex items-center gap-2 font-display text-lg font-semibold">
            <active.icon aria-hidden="true" className="size-5 text-accent" />
            {active.label}
          </p>
        </div>
        <ActiveForm
          date={date}
          onDone={() => {
            success()
            close()
          }}
        />
      </div>
    ) : null

  const body =
    actions.length === 0 ? (
      <EmptyState
        icon={PlusCircle}
        title="Nothing to add yet"
        description="Quick actions appear here as features are set up."
      />
    ) : (
      (form ?? menu)
    )

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Quick add">
      {CAN_ANIMATE ? (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={active ? 'form' : 'menu'}
            initial={{ opacity: 0, x: active ? SLIDE : -SLIDE }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: active ? -SLIDE : SLIDE, transition: { duration: 0.1 } }}
            transition={{ duration: DURATION.base, ease: EASE_OUT }}
          >
            {body}
          </motion.div>
        </AnimatePresence>
      ) : (
        body
      )}
    </Sheet>
  )
}

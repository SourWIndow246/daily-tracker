import { Moon, Pencil, Undo2 } from 'lucide-react'
import type { Habit } from '@/core/types'
import { Button } from '@/ui/Button'
import { Sheet } from '@/ui/Sheet'
import { CountAdjuster, type CountAdjusterProps } from './CountAdjuster'
import { LinkButton } from './LinkButton'

export interface HabitActionsSheetProps {
  habit: Habit | null
  done: boolean
  /** True when the viewed day is today, so the wording can say "today". */
  isToday: boolean
  onUndo: (habit: Habit) => void
  /** Present for a count habit: shows the amount controls and turns Undo into a reset. */
  count?: Omit<CountAdjusterProps, 'onSet'>
  /** Where Edit returns to; Today by default. */
  from?: string
  /** Why the habit rests on this day (null = normal day). */
  rest?: 'rest-day' | 'skipped' | null
  /** Mark the day as a rest day for this habit. */
  onRest?: (habit: Habit) => void
  /** Take the one-off rest day back. */
  onUndoRest?: (habit: Habit) => void
  onClose: () => void
}

/**
 * Quick actions for a Today habit tile: undo, take (or undo) a one-off rest day, and edit.
 */
export function HabitActionsSheet({
  habit,
  done,
  isToday,
  onUndo,
  count,
  from = '/',
  rest = null,
  onRest,
  onUndoRest,
  onClose,
}: HabitActionsSheetProps) {
  return (
    <Sheet
      open={habit !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={habit?.name ?? 'Habit'}
      description="Quick actions"
    >
      {habit && (
        <div className="flex flex-col gap-2">
          {count && <CountAdjuster {...count} onSet={onClose} />}
          {(count ? count.value > 0 : done) && (
            <Button
              variant="secondary"
              className="justify-start"
              onClick={() => {
                onUndo(habit)
                onClose()
              }}
            >
              <Undo2 aria-hidden="true" className="size-5" />
              {count
                ? isToday
                  ? "Reset today's count"
                  : "Reset this day's count"
                : isToday
                  ? "Undo today's log"
                  : "Undo this day's log"}
            </Button>
          )}
          {!done && rest === null && onRest && (
            <Button
              variant="secondary"
              className="min-h-12 justify-start"
              onClick={() => {
                onRest(habit)
                onClose()
              }}
            >
              <Moon aria-hidden="true" className="size-5" />
              {isToday ? 'Take a rest day today' : 'Take a rest day'}
            </Button>
          )}
          {rest === 'skipped' && onUndoRest && (
            <Button
              variant="secondary"
              className="min-h-12 justify-start"
              onClick={() => {
                onUndoRest(habit)
                onClose()
              }}
            >
              <Undo2 aria-hidden="true" className="size-5" />
              Undo rest day
            </Button>
          )}
          <LinkButton
            to={`/habits/${habit.id}`}
            state={{ from }}
            variant="secondary"
            className="justify-start"
          >
            <Pencil aria-hidden="true" className="size-5" />
            Edit habit
          </LinkButton>
        </div>
      )}
    </Sheet>
  )
}

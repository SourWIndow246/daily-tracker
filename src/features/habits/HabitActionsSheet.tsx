import { Pencil, Undo2 } from 'lucide-react'
import type { Habit } from '@/core/types'
import { Button } from '@/ui/Button'
import { Sheet } from '@/ui/Sheet'
import { LinkButton } from './LinkButton'

export interface HabitActionsSheetProps {
  habit: Habit | null
  done: boolean
  /** True when the viewed day is today, so the wording can say "today". */
  isToday: boolean
  onUndo: (habit: Habit) => void
  onClose: () => void
}

/**
 * Quick actions for a Today habit tile. Habit logs have no note or skip concept in the data
 * model, so only undo and edit are offered.
 */
export function HabitActionsSheet({
  habit,
  done,
  isToday,
  onUndo,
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
          {done && (
            <Button
              variant="secondary"
              className="justify-start"
              onClick={() => {
                onUndo(habit)
                onClose()
              }}
            >
              <Undo2 aria-hidden="true" className="size-5" />
              {isToday ? "Undo today's log" : "Undo this day's log"}
            </Button>
          )}
          <LinkButton
            to={`/habits/${habit.id}`}
            state={{ from: '/' }}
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

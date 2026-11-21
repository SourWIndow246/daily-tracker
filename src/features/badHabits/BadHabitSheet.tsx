import { remove, restore, update } from '@/core/repo'
import * as haptics from '@/core/haptics'
import type { BadHabit } from '@/core/types'
import { Button } from '@/ui/Button'
import { Sheet } from '@/ui/Sheet'
import { useToast } from '@/ui/Toast'
import { BadHabitForm } from './BadHabitForm'
import { addBadHabit, saveBadHabit } from './badHabits.data'

interface Props {
  /** The habit being edited, `'new'` to add one, or null to keep the sheet closed. */
  target: BadHabit | 'new' | null
  habits: readonly BadHabit[]
  onClose: () => void
}

/** Add or edit a bad habit; editing also offers archive and delete (delete has an Undo toast). */
export function BadHabitSheet({ target, habits, onClose }: Props) {
  const { toast } = useToast()
  const habit = target && target !== 'new' ? target : undefined

  async function del(h: BadHabit) {
    try {
      await remove('badHabits', h.id)
    } catch {
      toast({ message: 'Could not delete that.', tone: 'error' })
      return
    }
    onClose()
    haptics.warning()
    toast({
      message: `Deleted "${h.name}"`,
      action: {
        label: 'Undo',
        onClick: () => {
          restore('badHabits', h.id).catch(() =>
            toast({ message: 'Could not undo.', tone: 'error' }),
          )
        },
      },
    })
  }

  async function toggleArchive(h: BadHabit) {
    await update('badHabits', h.id, { archived: !h.archived })
    toast(h.archived ? 'Restored' : 'Archived')
    onClose()
  }

  return (
    <Sheet
      open={target !== null}
      onOpenChange={(o) => !o && onClose()}
      title={habit ? 'Edit bad habit' : 'Add a bad habit'}
    >
      {target && (
        <div className="flex flex-col gap-5">
          <BadHabitForm
            key={habit?.id ?? 'new'}
            {...(habit ? { initial: { name: habit.name, note: habit.note ?? '' } } : {})}
            submitLabel={habit ? 'Save' : 'Add'}
            onCancel={onClose}
            onSubmit={async (input) => {
              if (habit) await saveBadHabit(habit, input)
              else await addBadHabit(input, habits)
              haptics.success()
              toast({ message: habit ? 'Saved' : 'Added', tone: 'success' })
              onClose()
            }}
          />
          {habit && (
            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              <Button variant="secondary" onClick={() => void toggleArchive(habit)}>
                {habit.archived ? 'Restore' : 'Archive'}
              </Button>
              <Button variant="danger" onClick={() => void del(habit)}>
                Delete
              </Button>
            </div>
          )}
        </div>
      )}
    </Sheet>
  )
}

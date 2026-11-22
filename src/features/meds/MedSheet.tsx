import * as haptics from '@/core/haptics'
import { remove, restore, update } from '@/core/repo'
import type { MedLog, Medication } from '@/core/types'
import { Button } from '@/ui/Button'
import { Sheet } from '@/ui/Sheet'
import { useToast } from '@/ui/Toast'
import { MedForm } from './MedForm'
import { addMed, saveMed } from './meds.data'

interface Props {
  /** The medicine being edited, `'new'` to add one, or null to keep the sheet closed. */
  target: Medication | 'new' | null
  meds: readonly Medication[]
  logs: readonly MedLog[]
  onClose: () => void
}

/** Add or edit a medicine; editing also offers archive and delete (delete has an Undo toast). */
export function MedSheet({ target, meds, logs, onClose }: Props) {
  const { toast } = useToast()
  const med = target && target !== 'new' ? target : undefined

  async function del(m: Medication) {
    try {
      await remove('medications', m.id)
    } catch {
      toast({ message: 'Could not delete that.', tone: 'error' })
      return
    }
    onClose()
    haptics.warning()
    toast({
      message: `Deleted "${m.name}"`,
      action: {
        label: 'Undo',
        onClick: () => {
          restore('medications', m.id).catch(() =>
            toast({ message: 'Could not undo.', tone: 'error' }),
          )
        },
      },
    })
  }

  async function toggleArchive(m: Medication) {
    await update('medications', m.id, { archived: !m.archived })
    toast(m.archived ? 'Restored' : 'Archived')
    onClose()
  }

  return (
    <Sheet
      open={target !== null}
      onOpenChange={(o) => !o && onClose()}
      title={med ? 'Edit medicine' : 'Add a medicine'}
    >
      {target && (
        <div className="flex flex-col gap-5">
          <MedForm
            key={med?.id ?? 'new'}
            {...(med
              ? {
                  initial: {
                    name: med.name,
                    dose: med.dose ?? '',
                    times: med.times,
                    note: med.note ?? '',
                  },
                }
              : {})}
            submitLabel={med ? 'Save' : 'Add'}
            onCancel={onClose}
            onSubmit={async (input) => {
              if (med) await saveMed(med, input, logs)
              else await addMed(input, meds)
              haptics.success()
              toast({ message: med ? 'Saved' : 'Added', tone: 'success' })
              onClose()
            }}
          />
          {med && (
            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              <Button variant="secondary" onClick={() => void toggleArchive(med)}>
                {med.archived ? 'Restore' : 'Archive'}
              </Button>
              <Button variant="danger" onClick={() => void del(med)}>
                Delete
              </Button>
            </div>
          )}
        </div>
      )}
    </Sheet>
  )
}

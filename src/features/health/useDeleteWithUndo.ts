import { remove, restore as restoreRow } from '@/core/repo'
import type { RowOf, TableName } from '@/core/types'
import { useToast } from '@/ui/Toast'

/** Soft delete with an Undo toast; Undo revives the same row unless a custom `restore` is given. */
export function useDeleteWithUndo<T extends TableName>(
  table: T,
  restore: (row: RowOf<T>) => Promise<unknown> = (row) => restoreRow(table, row.id),
) {
  const { toast } = useToast()
  return async (row: RowOf<T>) => {
    try {
      await remove(table, row.id)
    } catch {
      toast({ message: 'Could not delete that entry.', tone: 'error' })
      return
    }
    toast({
      message: 'Entry deleted',
      action: {
        label: 'Undo',
        onClick: () => {
          restore(row).catch(() => toast({ message: 'Could not undo.', tone: 'error' }))
        },
      },
    })
  }
}

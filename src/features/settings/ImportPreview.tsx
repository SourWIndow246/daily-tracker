import { useState } from 'react'
import { TABLE_NAMES } from '@/core/types'
import { Button } from '@/ui/Button'
import { Sheet } from '@/ui/Sheet'
import { useToast } from '@/ui/Toast'
import { TABLE_LABELS, applyImport, type ParseResult } from './dataTransfer'

type Parsed = Extract<ParseResult, { ok: true }>

/** Shows what a validated backup contains and merges it on confirm. Nothing is written before that. */
export function ImportPreview({
  parsed,
  fileName,
  onClose,
}: {
  parsed: Parsed | null
  fileName: string
  onClose: () => void
}) {
  const { toast } = useToast()
  const [busy, setBusy] = useState(false)

  async function run() {
    if (!parsed) return
    setBusy(true)
    try {
      const r = await applyImport(parsed.file)
      toast({
        tone: 'success',
        message: `Imported ${r.added + r.updated} ${r.added + r.updated === 1 ? 'entry' : 'entries'}${
          r.kept ? `, kept ${r.kept} newer on this device` : ''
        }.`,
      })
      onClose()
    } catch {
      toast({ tone: 'error', message: 'The import failed and nothing was changed. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={parsed !== null}
      onOpenChange={(open) => !open && onClose()}
      title="Import this backup?"
      description={`${fileName} has ${parsed?.total ?? 0} entries. They are merged with what is here; when both have the same entry, the newer edit wins.`}
    >
      {parsed && (
        <div className="flex flex-col gap-4">
          <ul className="divide-y divide-line rounded-md border border-line text-sm">
            {TABLE_NAMES.filter((t) => parsed.counts[t] > 0).map((t) => (
              <li key={t} className="flex min-h-11 items-center justify-between px-3">
                <span>{TABLE_LABELS[t]}</span>
                <span className="tabular text-ink-muted">{parsed.counts[t]}</span>
              </li>
            ))}
            {parsed.total === 0 && (
              <li className="flex min-h-11 items-center px-3 text-ink-muted">
                This file is empty.
              </li>
            )}
          </ul>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => void run()} disabled={busy}>
              Import
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  )
}

import { useState, type ChangeEvent } from 'react'
import { TABLE_NAMES, type TableName } from '@/core/types'
import { Button } from '@/ui/Button'
import { Card, CardHeader } from '@/ui/Card'
import { Field } from '@/ui/Field'
import { inputClass } from '@/ui/TextInput'
import { useToast } from '@/ui/Toast'
import { cn } from '@/ui/cn'
import { DeleteDataSheet } from './DeleteDataSheet'
import { ImportPreview } from './ImportPreview'
import {
  MAX_IMPORT_BYTES,
  TABLE_LABELS,
  buildExport,
  exportFileName,
  parseImport,
  tableToCsv,
  type ParseResult,
} from './dataTransfer'
import { downloadText } from './download'

type Parsed = Extract<ParseResult, { ok: true }>

const fileInputClass = cn(
  inputClass,
  'py-2 file:mr-3 file:min-h-9 file:cursor-pointer file:rounded-sm file:border-0 file:bg-surface-2 file:px-3 file:text-sm file:font-medium file:text-ink',
)

/** Backups, restore and the "delete everything" button. */
export function DataSection() {
  const { toast } = useToast()
  const [csvTable, setCsvTable] = useState<TableName>('expenses')
  const [importError, setImportError] = useState<string | undefined>()
  const [parsed, setParsed] = useState<Parsed | null>(null)
  const [fileName, setFileName] = useState('')
  const [deleting, setDeleting] = useState(false)

  async function exportJson() {
    try {
      const file = await buildExport()
      downloadText(exportFileName(), JSON.stringify(file, null, 2), 'application/json')
      toast({ tone: 'success', message: 'Backup downloaded.' })
    } catch {
      toast({ tone: 'error', message: 'Could not create the backup. Try again.' })
    }
  }

  async function exportCsv() {
    try {
      const csv = await tableToCsv(csvTable)
      downloadText(exportFileName(new Date(), `${csvTable}.csv`), csv, 'text/csv')
    } catch {
      toast({ tone: 'error', message: 'Could not create the spreadsheet. Try again.' })
    }
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    input.value = '' // lets the same file be chosen again after a fix
    if (!file) return
    setImportError(undefined)
    if (file.size > MAX_IMPORT_BYTES) {
      setImportError('That file is bigger than 20 MB, so it was not read.')
      return
    }
    const result = parseImport(await file.text(), file.size)
    if (result.ok) {
      setFileName(file.name)
      setParsed(result)
    } else setImportError(result.message)
  }

  return (
    <Card>
      <CardHeader
        title="Backup and export"
        subtitle="Everything lives on this device first. Back it up whenever you like."
      />
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <Button variant="secondary" onClick={() => void exportJson()} className="self-start">
            Download backup (JSON)
          </Button>
          <div className="flex flex-wrap items-end gap-2">
            <Field label="Spreadsheet export" className="min-w-40 flex-1">
              {(p) => (
                <select
                  {...p}
                  className={inputClass}
                  value={csvTable}
                  onChange={(e) => setCsvTable(e.target.value as TableName)}
                >
                  {TABLE_NAMES.map((t) => (
                    <option key={t} value={t}>
                      {TABLE_LABELS[t]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Button variant="secondary" onClick={() => void exportCsv()}>
              Download CSV
            </Button>
          </div>
        </div>

        <Field
          label="Restore from a backup"
          hint="Choose a JSON file you downloaded here. You will see what it contains before anything changes."
          error={importError}
        >
          {(p) => (
            <input
              {...p}
              type="file"
              accept=".json,application/json"
              className={fileInputClass}
              onChange={(e) => void onFile(e)}
            />
          )}
        </Field>

        <div className="border-t border-line pt-4">
          <button
            type="button"
            onClick={() => setDeleting(true)}
            className="inline-flex min-h-11 items-center justify-center rounded-md border border-danger bg-transparent px-4 text-sm font-medium text-danger transition-colors duration-150 hover:bg-danger/10 active:bg-danger/15 motion-reduce:transition-none"
          >
            Delete all local data
          </button>
        </div>
      </div>

      <ImportPreview parsed={parsed} fileName={fileName} onClose={() => setParsed(null)} />
      <DeleteDataSheet open={deleting} onClose={() => setDeleting(false)} />
    </Card>
  )
}

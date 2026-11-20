import { useMemo, useState, type ChangeEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { format } from 'date-fns'
import { fromKey } from '@/core/dates'
import { useSettings } from '@/core/settings'
import { Button } from '@/ui/Button'
import { Field } from '@/ui/Field'
import { Sheet } from '@/ui/Sheet'
import { inputClass } from '@/ui/TextInput'
import { useToast } from '@/ui/Toast'
import { cn } from '@/ui/cn'
import { plural } from '@/ui/plural'
import { Segmented } from '@/features/settings/Segmented'
import { formatWeight, type WeightUnit } from './units'
import { countDuplicates, importWeights } from './weight.data'
import { parseWeightFile, type DateOrder } from './weight.import'

const MAX_BYTES = 20 * 1024 * 1024
const PREVIEW_ROWS = 5

const fileInputClass = cn(
  inputClass,
  'py-2 file:mr-3 file:min-h-9 file:cursor-pointer file:rounded-sm file:border-0 file:bg-surface-2 file:px-3 file:text-sm file:font-medium file:text-ink',
)

const UNITS = [
  { value: 'kg', label: 'Kilograms' },
  { value: 'lb', label: 'Pounds' },
] as const
const ORDERS = [
  { value: 'dmy', label: 'Day first' },
  { value: 'mdy', label: 'Month first' },
] as const

const dayFmt = (key: string) => format(fromKey(key), 'd MMM yyyy')

/**
 * Import weights from a file exported by another app. Nothing is written until the preview has been
 * confirmed; the file is read as text and parsed in the page (it never leaves the device).
 */
export function ImportWeightSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { weightUnit } = useSettings()
  const { toast } = useToast()
  const [fileName, setFileName] = useState('')
  const [text, setText] = useState<string | null>(null)
  const [fileError, setFileError] = useState<string>()
  const [unit, setUnit] = useState<WeightUnit | undefined>()
  const [order, setOrder] = useState<DateOrder | undefined>()
  const [busy, setBusy] = useState(false)

  const parsed = useMemo(
    () =>
      text === null
        ? null
        : parseWeightFile(text, {
            defaultUnit: weightUnit,
            ...(unit ? { unit } : {}),
            ...(order ? { dateOrder: order } : {}),
          }),
    [text, unit, order, weightUnit],
  )
  const ok = parsed?.ok ? parsed : null
  const duplicates = useLiveQuery(() => (ok ? countDuplicates(ok.rows) : 0), [ok]) ?? 0

  function reset() {
    setFileName('')
    setText(null)
    setFileError(undefined)
    setUnit(undefined)
    setOrder(undefined)
  }
  function close() {
    onOpenChange(false)
    reset()
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    input.value = '' // lets the same file be chosen again after a fix
    if (!file) return
    reset()
    if (file.size > MAX_BYTES) {
      setFileError('That file is bigger than 20 MB, so it was not read.')
      return
    }
    try {
      setText(await file.text())
      setFileName(file.name)
    } catch {
      setFileError('Could not read that file.')
    }
  }

  const toAdd = ok ? ok.rows.length - duplicates : 0

  async function run() {
    if (!ok || toAdd <= 0) return
    setBusy(true)
    try {
      const r = await importWeights(ok.rows)
      toast({
        tone: 'success',
        message:
          r.added === 0
            ? 'Nothing new to import.'
            : `Imported ${plural(r.added, 'weight')}${r.duplicates ? `, skipped ${r.duplicates} already logged` : ''}.`,
      })
      close()
    } catch {
      toast({ tone: 'error', message: 'The import failed and nothing was changed. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => (o ? onOpenChange(true) : close())}
      title="Import weight"
      description="Bring in your history from another app. You will see what it contains before anything is saved."
    >
      <div className="flex flex-col gap-4">
        <Field
          label="Weight file (CSV or JSON)"
          hint="Works with exports from Samsung Health, Google Fit and Health Connect, Renpho, Zepp (Mi Fit), Withings and Fitbit, or any file with a date column and a weight column."
          error={fileError ?? (parsed && !parsed.ok ? parsed.message : undefined)}
        >
          {(p) => (
            <input
              {...p}
              type="file"
              accept=".csv,.json,.txt,text/csv,application/json,text/plain"
              className={fileInputClass}
              onChange={(e) => void onFile(e)}
            />
          )}
        </Field>

        {ok && (
          <section aria-label="Import preview" className="flex flex-col gap-4">
            <div className="rounded-md border border-line bg-surface-2/40 p-3 text-sm">
              <p className="font-medium">
                {fileName} <span className="font-normal text-ink-muted">({ok.format})</span>
              </p>
              <p className="mt-1 text-ink-muted">
                {plural(ok.rows.length, 'entry', 'entries')} ready
                {ok.dateRange ? `, ${dayFmt(ok.dateRange.from)} to ${dayFmt(ok.dateRange.to)}` : ''}
                .{duplicates > 0 && ` ${duplicates} already in your log and will be skipped.`}
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Weights in this file are in</span>
              <Segmented
                label="Weights in this file are in"
                value={ok.unit}
                options={UNITS}
                onChange={setUnit}
              />
              <p className="text-sm text-ink-muted">
                {ok.unitUncertain
                  ? `The file does not say, so we assumed ${ok.unit === 'kg' ? 'kilograms' : 'pounds'} (your weight unit). Switch it if the weights below look wrong.`
                  : ok.unitSource === 'override'
                    ? 'Using the unit you chose.'
                    : `Detected ${ok.unit === 'kg' ? 'kilograms' : 'pounds'} from the file.`}
              </p>
            </div>

            {ok.datesAmbiguous && (
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">Dates like 03/04/2024 mean</span>
                <Segmented
                  label="Dates like 03/04/2024 mean"
                  value={ok.dateOrder ?? 'dmy'}
                  options={ORDERS}
                  onChange={setOrder}
                />
                <p className="text-sm text-ink-muted">
                  These dates can be read both ways. Check the first rows below.
                </p>
              </div>
            )}

            {ok.rows.length > 0 && (
              <div className="overflow-x-auto rounded-md border border-line">
                <table className="w-full text-sm">
                  <caption className="sr-only">First entries in the file</caption>
                  <thead className="bg-surface-2 text-left text-ink-muted">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">
                        Date
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        Time
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">
                        Weight
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {ok.rows.slice(0, PREVIEW_ROWS).map((r) => (
                      <tr key={r.line}>
                        <td className="px-3 py-2">{dayFmt(r.date)}</td>
                        <td className="px-3 py-2 text-ink-muted">{r.time ?? ''}</td>
                        <td className="tabular px-3 py-2 text-right">
                          {formatWeight(r.weightKg, weightUnit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {ok.skippedCount > 0 && (
              <div className="text-sm">
                <p className="font-medium">{plural(ok.skippedCount, 'row')} skipped</p>
                <ul className="mt-1 list-disc pl-5 text-ink-muted">
                  {ok.skipped.map((g) => (
                    <li key={g.reason}>
                      {g.reason}: {g.count}
                      {g.lines.length > 0 &&
                        ` (line${g.lines.length > 1 ? 's' : ''} ${g.lines.join(', ')}${g.count > g.lines.length ? ', ...' : ''})`}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {ok.rows.length === 0 && (
              <p role="alert" className="text-sm text-danger">
                No usable rows were found in that file.
              </p>
            )}
          </section>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button onClick={() => void run()} disabled={busy || !ok || toAdd <= 0}>
            {ok ? `Import ${plural(Math.max(0, toAdd), 'entry', 'entries')}` : 'Import'}
          </Button>
        </div>
      </div>
    </Sheet>
  )
}

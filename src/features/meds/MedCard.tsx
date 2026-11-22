import { Pencil } from 'lucide-react'
import { Card } from '@/ui/Card'
import { IconButton } from '@/ui/IconButton'
import { MedStripDots } from './MedStripDots'
import { adherenceLine, formatTime, type MedLike, type StripDay } from './meds.logic'

interface Props {
  med: MedLike
  strip: readonly StripDay[]
  onEdit: () => void
}

/** One medicine: name, dose, its times, and 30 days of adherence. */
export function MedCard({ med, strip, onEdit }: Props) {
  return (
    <Card>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 pt-2">
          <h2 className="font-display text-lg leading-tight font-medium break-words">{med.name}</h2>
          {med.dose && <p className="mt-0.5 text-sm break-words text-ink-muted">{med.dose}</p>}
          {med.note && <p className="mt-1 text-sm break-words text-ink-muted">{med.note}</p>}
        </div>
        <IconButton icon={Pencil} label={`Edit ${med.name}`} onClick={onEdit} />
      </div>
      <ul aria-label={`${med.name} times`} className="mt-3 flex flex-wrap gap-2">
        {med.times.map((t) => (
          <li key={t} className="tabular rounded-full bg-surface-2 px-3 py-1 text-sm font-medium">
            {formatTime(t)}
          </li>
        ))}
      </ul>
      <div className="mt-4">
        <MedStripDots days={strip} />
        <p className="tabular mt-2 text-sm text-ink-muted">{adherenceLine(strip)}</p>
      </div>
    </Card>
  )
}

import { Link } from 'react-router'
import { todayKey } from '@/core/dates'
import { useForDate } from '@/core/repo'
import type { DateKey } from '@/core/types'
import { Card, CardHeader } from '@/ui/Card'
import { firstLines } from './logic'

export function JournalToday({ date }: { date: DateKey }) {
  const entry = useForDate('journal', date)
  const preview = entry ? firstLines(entry.body) : ''
  const to = date === todayKey() ? '/journal' : `/journal?date=${date}`

  return (
    <Card>
      <CardHeader level={3} title="Journal" />
      {preview ? (
        <Link
          to={to}
          className="block whitespace-pre-line break-words text-ink-muted underline-offset-2 hover:underline"
        >
          {preview}
        </Link>
      ) : (
        <Link to={to} className="inline-flex min-h-11 items-center underline">
          Write a line about today
        </Link>
      )}
    </Card>
  )
}

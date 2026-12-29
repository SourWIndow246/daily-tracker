import { useDeferredValue, useMemo, useState, type ReactNode } from 'react'
import {
  Banknote,
  Dumbbell,
  ListChecks,
  NotebookPen,
  Smile,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { fromKey } from '@/core/dates'
import { update, useRows } from '@/core/repo'
import { formatMoney } from '@/core/settings'
import type { Expense, Income, Task } from '@/core/types'
import { ExpenseForm } from '@/features/money/ExpenseForm'
import { allSources } from '@/features/money/flow.logic'
import { IncomeForm } from '@/features/money/IncomeForm'
import { allCategories } from '@/features/money/logic'
import { TaskForm } from '@/features/tasks/TaskForm'
import { PageHeader } from '@/ui/PageHeader'
import { Sheet } from '@/ui/Sheet'
import { TextInput } from '@/ui/TextInput'
import { dayOf, MAX_HITS, search, snippet, type Hit } from './search.logic'

const dayFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
const ICONS: Record<Hit['kind'], LucideIcon> = {
  task: ListChecks,
  expense: Wallet,
  income: Banknote,
  journal: NotebookPen,
  workout: Dumbbell,
  mood: Smile,
}
const WHAT: Record<Hit['kind'], string> = {
  task: 'Task',
  expense: 'Spent',
  income: 'Received',
  journal: 'Journal',
  workout: 'Workout',
  mood: 'Mood note',
}

function wordsOf(h: Hit, query: string): { title: string; side?: string } {
  switch (h.kind) {
    case 'task':
      return { title: h.row.title, ...(h.row.doneAt === null ? {} : { side: 'Done' }) }
    case 'expense':
      return { title: h.row.note || h.row.category, side: formatMoney(h.row.amount) }
    case 'income':
      return { title: h.row.note || h.row.source, side: formatMoney(h.row.amount) }
    case 'journal':
      return { title: snippet(h.row.body, query) }
    case 'workout':
      return { title: [h.row.type, h.row.note].filter(Boolean).join(': ') }
    case 'mood':
      return { title: snippet(h.row.note ?? '', query) }
  }
}

const rowClass =
  'flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-surface-2 active:bg-surface-2'

/** Everything that was ever typed in, in one place. Tasks and money open to be changed right here. */
export default function SearchPage() {
  // Kept in the address, so coming back from a journal entry finds the same results.
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const [editing, setEditing] = useState<Hit | null>(null)
  const tasks = useRows('tasks')
  const expenses = useRows('expenses')
  const incomes = useRows('incomes')
  const journal = useRows('journal')
  const workouts = useRows('workouts')
  const moodLogs = useRows('moodLogs')
  const budgets = useRows('budgets')
  const asked = useDeferredValue(query)
  const hits = useMemo(
    () =>
      tasks && expenses && incomes && journal && workouts && moodLogs
        ? search({ tasks, expenses, incomes, journal, workouts, moodLogs }, asked)
        : undefined,
    [tasks, expenses, incomes, journal, workouts, moodLogs, asked],
  )
  const blank = asked.trim() === ''
  const close = () => setEditing(null)

  function change(next: string) {
    setQuery(next)
    setParams(next.trim() ? { q: next } : {}, { replace: true })
  }

  return (
    <>
      <PageHeader title="Search" />
      <TextInput
        type="search"
        aria-label="Search everything"
        placeholder="Tasks, money, journal and notes"
        autoComplete="off"
        // eslint-disable-next-line jsx-a11y/no-autofocus -- the page is only opened to type here
        autoFocus
        value={query}
        onChange={(e) => change(e.target.value)}
      />
      <p role="status" className="my-3 text-sm text-ink-muted">
        {blank
          ? 'Finds tasks, spending, income, journal entries, workouts and mood notes.'
          : hits === undefined
            ? ''
            : hits.length === 0
              ? `Nothing found for “${asked.trim()}”.`
              : hits.length > MAX_HITS
                ? `${hits.length} found. The newest ${MAX_HITS} are shown.`
                : `${hits.length} found`}
      </p>
      {hits && hits.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface shadow-1">
          {hits.slice(0, MAX_HITS).map((h) => (
            <li key={`${h.kind}-${h.row.id}`}>
              <HitRow hit={h} onEdit={() => setEditing(h)}>
                <HitText hit={h} query={asked} />
              </HitRow>
            </li>
          ))}
        </ul>
      )}
      <Sheet
        open={editing !== null}
        onOpenChange={(o) => !o && close()}
        title={editing ? `Edit ${editing.kind}` : 'Edit'}
      >
        {editing?.kind === 'task' && <EditTask row={editing.row} onDone={close} />}
        {editing?.kind === 'expense' && (
          <EditExpense
            row={editing.row}
            categories={allCategories(expenses ?? [], budgets ?? [])}
            onDone={close}
          />
        )}
        {editing?.kind === 'income' && (
          <EditIncome row={editing.row} sources={allSources(incomes ?? [])} onDone={close} />
        )}
      </Sheet>
    </>
  )
}

function HitRow({ hit, onEdit, children }: { hit: Hit; onEdit: () => void; children: ReactNode }) {
  if (hit.kind === 'task' || hit.kind === 'expense' || hit.kind === 'income')
    return (
      <button type="button" className={rowClass} onClick={onEdit}>
        {children}
      </button>
    )
  const page = hit.kind === 'journal' ? '/journal' : '/'
  return (
    <Link className={rowClass} to={`${page}?date=${hit.row.date}`}>
      {children}
    </Link>
  )
}

function HitText({ hit, query }: { hit: Hit; query: string }) {
  const Icon = ICONS[hit.kind]
  const { title, side } = wordsOf(hit, query)
  const day = dayOf(hit)
  return (
    <>
      <Icon aria-hidden="true" className="size-5 shrink-0 text-accent" />
      <span className="min-w-0 flex-1">
        <span className="block font-medium [overflow-wrap:anywhere]">{title}</span>
        <span className="block text-sm text-ink-muted">
          {WHAT[hit.kind]}
          {day && `, ${dayFmt.format(fromKey(day))}`}
        </span>
      </span>
      {side && <span className="tabular shrink-0 text-sm text-ink-muted">{side}</span>}
    </>
  )
}

const EditTask = ({ row, onDone }: { row: Task; onDone: () => void }) => (
  <TaskForm
    initial={row}
    submitLabel="Save changes"
    onSubmit={async (v) => {
      await update('tasks', row.id, v)
      onDone()
    }}
  />
)

const EditExpense = ({
  row,
  categories,
  onDone,
}: {
  row: Expense
  categories: string[]
  onDone: () => void
}) => (
  <ExpenseForm
    date={row.date}
    categories={categories}
    initial={row}
    editableDate
    lockMonth={Boolean(row.recurringId)}
    submitLabel="Save changes"
    onSubmit={async (v) => {
      await update('expenses', row.id, {
        ...{ date: v.date, amount: v.amount, category: v.category, note: v.note ?? '' },
      })
      onDone()
    }}
  />
)

const EditIncome = ({
  row,
  sources,
  onDone,
}: {
  row: Income
  sources: string[]
  onDone: () => void
}) => (
  <IncomeForm
    date={row.date}
    sources={sources}
    initial={row}
    editableDate
    submitLabel="Save changes"
    onSubmit={async (v) => {
      await update('incomes', row.id, {
        ...{ date: v.date, amount: v.amount, source: v.source, note: v.note ?? '' },
      })
      onDone()
    }}
  />
)

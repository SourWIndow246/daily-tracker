import { useState, type FormEvent } from 'react'
import { ListChecks, Wallet } from 'lucide-react'
import { fromKey, todayKey } from '@/core/dates'
import { success } from '@/core/haptics'
import { readLine } from '@/core/line'
import { create, remove, useRows } from '@/core/repo'
import { formatMoney } from '@/core/settings'
import type { TableName } from '@/core/types'
import { allSources } from '@/features/money/flow.logic'
import { allCategories } from '@/features/money/logic'
import { Button } from '@/ui/Button'
import { TextInput } from '@/ui/TextInput'
import { useToast } from '@/ui/Toast'

const dayFmt = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

/** Type a task or an amount in one line; what it was read as is shown before anything is saved. */
export function LineBox({ onDone }: { onDone: () => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const { toast } = useToast()
  const expenses = useRows('expenses') ?? []
  const incomes = useRows('incomes') ?? []
  const budgets = useRows('budgets') ?? []
  const today = todayKey()
  const newest = <T extends { createdAt: number }>(rows: T[]) =>
    [...rows].sort((a, b) => b.createdAt - a.createdAt)
  const read = readLine(text, today, {
    categories: allCategories(expenses, budgets),
    sources: allSources(incomes),
    spent: newest(expenses).flatMap((e) => (e.note ? [{ name: e.category, note: e.note }] : [])),
    got: newest(incomes).flatMap((i) => (i.note ? [{ name: i.source, note: i.note }] : [])),
  })
  const day = (d: string) => (d === today ? 'today' : dayFmt.format(fromKey(d)))
  const m = read?.money

  async function save(table: TableName, message: string, add: () => Promise<{ id: string }>) {
    if (busy) return
    setBusy(true)
    try {
      const { id } = await add()
      success()
      toast({ message, action: { label: 'Undo', onClick: () => void remove(table, id) } })
      onDone()
    } catch {
      toast({ message: 'Could not save that. Try again.', tone: 'error' })
      setBusy(false)
    }
  }

  const addMoney = () => {
    if (!m) return
    const { amount, name, date } = m
    const note = m.note ? { note: m.note } : {}
    const said = `${formatMoney(amount)} ${m.income ? 'from' : 'on'} ${name} added`
    void (m.income
      ? save('incomes', said, () => create('incomes', { date, amount, source: name, ...note }))
      : save('expenses', said, () => create('expenses', { date, amount, category: name, ...note })))
  }
  const addTask = () => {
    if (!read) return
    const { title, due } = read.task
    void save('tasks', 'Task added', () =>
      create('tasks', { title, dueDate: due, priority: 2, doneAt: null }),
    )
  }

  const both = !read
    ? []
    : [
        ...(m
          ? [
              {
                Icon: Wallet,
                label: `${m.income ? 'Got' : 'Spent'} ${formatMoney(m.amount)}: ${[m.name, m.note].filter(Boolean).join(', ')} (${day(m.date)})`,
                save: addMoney,
              },
            ]
          : []),
        {
          Icon: ListChecks,
          label: `Task: ${read.task.title} (${day(read.task.due)})`,
          save: addTask,
        },
      ]
  // The likelier one comes first.
  if (m && !m.sure) both.reverse()

  function submit(e: FormEvent) {
    e.preventDefault()
    both[0]?.save()
  }

  return (
    <form onSubmit={submit} className="mb-3 flex flex-col gap-2">
      <TextInput
        aria-label="Type a task or an amount"
        placeholder="chai 20, or call mum tomorrow"
        autoComplete="off"
        enterKeyHint="done"
        maxLength={140}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {both.map(({ Icon, label, save }, i) => (
        <Button
          key={label}
          // Enter saves the first one.
          type={i === 0 ? 'submit' : 'button'}
          variant={i === 0 ? 'primary' : 'secondary'}
          block
          disabled={busy}
          className="justify-start text-left"
          {...(i === 0 ? {} : { onClick: save })}
        >
          <Icon aria-hidden="true" className="size-4 shrink-0" />
          <span className="[overflow-wrap:anywhere]">{label}</span>
        </Button>
      ))}
    </form>
  )
}

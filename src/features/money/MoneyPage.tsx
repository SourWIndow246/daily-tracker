import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ChevronLeft, ChevronRight, Plus, Wallet } from 'lucide-react'
import { addDays, monthRange } from '@/core/dates'
import { create, remove, update, useRows, useRowsInRange } from '@/core/repo'
import { formatMoney } from '@/core/settings'
import type { Expense } from '@/core/types'
import { useSelectedDate } from '@/app/selectedDate'
import { Button } from '@/ui/Button'
import { Card, CardHeader } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'
import { IconButton } from '@/ui/IconButton'
import { PageHeader } from '@/ui/PageHeader'
import { Sheet } from '@/ui/Sheet'
import { Stat } from '@/ui/Stat'
import { useToast } from '@/ui/Toast'
import { BudgetBars } from './BudgetBars'
import { ExpenseForm } from './ExpenseForm'
import { ExpenseList } from './ExpenseList'
import { QuickAddExpense } from './QuickAddExpense'
import { allCategories, totalsByCategory } from './logic'

const monthFmt = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' })

export default function MoneyPage() {
  const { date } = useSelectedDate()
  const [anchor, setAnchor] = useState(date)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Expense | null>(null)
  const { toast } = useToast()

  const { from, to } = monthRange(anchor)
  const expenses = useRowsInRange('expenses', from, to)
  const budgets = useRows('budgets')
  const all = useRows('expenses')

  const total = (expenses ?? []).reduce((s, e) => s + e.amount, 0)
  const spentBy = useMemo(
    () => new Map(totalsByCategory(expenses ?? []).map((t) => [t.category, t.total])),
    [expenses],
  )
  const categories = allCategories(all ?? [], budgets ?? [])

  async function onDelete(e: Expense) {
    await remove('expenses', e.id)
    toast({
      message: 'Expense deleted',
      action: {
        label: 'Undo',
        onClick: () => {
          void create('expenses', {
            date: e.date,
            amount: e.amount,
            category: e.category,
            ...(e.note ? { note: e.note } : {}),
          })
        },
      },
    })
  }

  return (
    <>
      <PageHeader
        title="Money"
        action={
          <Button onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" className="size-4" />
            Add expense
          </Button>
        }
      />
      <div className="mb-4 flex items-center justify-between gap-2">
        <IconButton
          icon={ChevronLeft}
          label="Previous month"
          onClick={() => setAnchor(addDays(from, -1))}
        />
        <h2 className="text-lg" aria-live="polite">
          {monthFmt.format(new Date(`${from}T00:00:00`))}
        </h2>
        <IconButton
          icon={ChevronRight}
          label="Next month"
          onClick={() => setAnchor(addDays(to, 1))}
        />
      </div>

      <div className="flex flex-col gap-4">
        <Card>
          <Stat label="Spent this month" value={formatMoney(total)} />
        </Card>

        <Card>
          <CardHeader
            title="Budgets"
            action={
              <Link
                to="/money/budgets"
                className="inline-flex min-h-11 items-center px-2 text-sm underline"
              >
                Set budgets
              </Link>
            }
          />
          {budgets && budgets.length > 0 ? (
            <BudgetBars budgets={budgets} spentByCategory={spentBy} />
          ) : (
            <p className="text-sm text-ink-muted">
              No category limits yet. Budgets show how close each category is to its monthly limit.
            </p>
          )}
        </Card>

        <section aria-labelledby="expenses-h">
          <h2 id="expenses-h" className="mb-2 text-lg">
            Expenses
          </h2>
          {expenses && expenses.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="Nothing spent this month"
              description="Log an expense and it will show up here, grouped by day."
              action={<Button onClick={() => setAdding(true)}>Add expense</Button>}
            />
          ) : (
            <ExpenseList expenses={expenses ?? []} onEdit={setEditing} onDelete={onDelete} />
          )}
        </section>
      </div>

      <Sheet open={adding} onOpenChange={setAdding} title="Add expense">
        <QuickAddExpense date={date} onDone={() => setAdding(false)} />
      </Sheet>
      <Sheet
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title="Edit expense"
      >
        {editing && (
          <ExpenseForm
            date={editing.date}
            categories={categories}
            initial={editing}
            editableDate
            submitLabel="Save changes"
            onSubmit={async (v) => {
              await update('expenses', editing.id, {
                date: v.date,
                amount: v.amount,
                category: v.category,
                note: v.note ?? '',
              })
              setEditing(null)
            }}
          />
        )}
      </Sheet>
    </>
  )
}

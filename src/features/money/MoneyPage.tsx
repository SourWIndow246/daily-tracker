import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, Wallet } from 'lucide-react'
import { addDays, monthRange, todayKey } from '@/core/dates'
import * as haptics from '@/core/haptics'
import { remove, restore, update, useRows, useRowsInRange } from '@/core/repo'
import { formatMoney } from '@/core/settings'
import type { Expense, RecurringExpense } from '@/core/types'
import { useSelectedDate } from '@/app/selectedDate'
import { Button } from '@/ui/Button'
import { Card, CardHeader } from '@/ui/Card'
import { CountUp } from '@/ui/CountUp'
import { EmptyState } from '@/ui/EmptyState'
import { IconButton } from '@/ui/IconButton'
import { PageHeader } from '@/ui/PageHeader'
import { Sheet } from '@/ui/Sheet'
import { Stat } from '@/ui/Stat'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/ui/Tabs'
import { useToast } from '@/ui/Toast'
import { BudgetBars } from './BudgetBars'
import { ExpenseForm } from './ExpenseForm'
import { ExpenseList } from './ExpenseList'
import { QuickAddExpense } from './QuickAddExpense'
import { LinkButton } from './LinkButton'
import { RecurringForm } from './RecurringForm'
import { RecurringList } from './RecurringList'
import {
  addRecurring,
  deleteRecurring,
  editRecurring,
  setRecurringActive,
  undoDeleteRecurring,
  useFreshPostIds,
  useRecurring,
} from './recurring.data'
import { allCategories, totalsByCategory } from './logic'

const money = (n: number): string => formatMoney(Math.round(n))

const monthFmt = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' })

export default function MoneyPage() {
  const { date } = useSelectedDate()
  const [anchor, setAnchor] = useState(date)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Expense | null>(null)
  const [tab, setTab] = useState('expenses')
  const [addingRecurring, setAddingRecurring] = useState(false)
  const [editingRecurring, setEditingRecurring] = useState<RecurringExpense | null>(null)
  const { toast } = useToast()
  const recurring = useRecurring()
  const freshIds = useFreshPostIds()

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
    haptics.warning()
    await remove('expenses', e.id)
    toast({
      message: 'Expense deleted',
      action: {
        label: 'Undo',
        onClick: () => {
          void restore('expenses', e.id)
        },
      },
    })
  }

  async function onDeleteRecurring(r: RecurringExpense) {
    haptics.warning()
    await deleteRecurring(r.id)
    toast({
      message: `Stopped ${r.note || r.category}. Past expenses stay.`,
      action: {
        label: 'Undo',
        onClick: () => {
          void undoDeleteRecurring(r.id)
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
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="Money sections">
          <TabsTrigger value="expenses">Expenses</TabsTrigger>
          <TabsTrigger value="recurring">Recurring</TabsTrigger>
        </TabsList>
        <TabsContent value="expenses">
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
              <Stat label="Spent this month" value={<CountUp value={total} format={money} />} />
            </Card>

            <Card>
              <CardHeader
                title="Budgets"
                action={<LinkButton to="/money/budgets">Set budgets</LinkButton>}
              />
              {budgets && budgets.length > 0 ? (
                <BudgetBars budgets={budgets} spentByCategory={spentBy} />
              ) : (
                <p className="text-sm text-ink-muted">
                  No category limits yet. Budgets show how close each category is to its monthly
                  limit.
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
                <ExpenseList
                  expenses={expenses ?? []}
                  highlightIds={freshIds}
                  onEdit={setEditing}
                  onDelete={onDelete}
                />
              )}
            </section>
          </div>
        </TabsContent>
        <TabsContent value="recurring">
          {recurring && (
            <RecurringList
              items={recurring.items}
              expenses={recurring.posted}
              today={todayKey()}
              onAdd={() => setAddingRecurring(true)}
              onEdit={(r) => setEditingRecurring(r)}
              onToggle={(r) => void setRecurringActive(r, !r.active)}
              onDelete={(r) => void onDeleteRecurring(r)}
            />
          )}
        </TabsContent>
      </Tabs>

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
      <Sheet open={addingRecurring} onOpenChange={setAddingRecurring} title="Add recurring">
        <RecurringForm
          categories={categories}
          defaultDay={Number(todayKey().slice(8, 10))}
          submitLabel="Add recurring"
          onSubmit={async (v) => {
            await addRecurring(v)
            setAddingRecurring(false)
            toast('Added. It will be logged every month.')
          }}
        />
      </Sheet>
      <Sheet
        open={editingRecurring !== null}
        onOpenChange={(o) => !o && setEditingRecurring(null)}
        title="Edit recurring"
      >
        {editingRecurring && (
          <RecurringForm
            categories={categories}
            defaultDay={editingRecurring.dayOfMonth}
            initial={editingRecurring}
            submitLabel="Save changes"
            onSubmit={async (v) => {
              await editRecurring(editingRecurring.id, v)
              setEditingRecurring(null)
              toast('Saved. Applies to future months only.')
            }}
          />
        )}
      </Sheet>
    </>
  )
}

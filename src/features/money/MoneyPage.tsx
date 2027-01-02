import { useMemo, useState } from 'react'
import { Banknote, ChevronLeft, ChevronRight, Plus, Wallet } from 'lucide-react'
import { addDays, monthRange, todayKey } from '@/core/dates'
import * as haptics from '@/core/haptics'
import { remove, restore, update, useRows, useRowsInRange } from '@/core/repo'
import type { Expense, Income, RecurringExpense } from '@/core/types'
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
import { FlowTab } from './FlowTab'
import { IncomeForm } from './IncomeForm'
import { IncomeList } from './IncomeList'
import { QuickAddIncome } from './QuickAddIncome'
import { allSources, signedMoney } from './flow.logic'
import { QuickAddExpense } from './QuickAddExpense'
import { LinkButton } from './LinkButton'
import { MonthCategories, MonthSpend } from './MonthSpend'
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

const monthFmt = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' })

export default function MoneyPage() {
  const { date } = useSelectedDate()
  const [anchor, setAnchor] = useState(date)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Expense | null>(null)
  const [tab, setTab] = useState('expenses')
  const [addingIncome, setAddingIncome] = useState(false)
  const [editingIncome, setEditingIncome] = useState<Income | null>(null)
  const [addingRecurring, setAddingRecurring] = useState(false)
  const [editingRecurring, setEditingRecurring] = useState<RecurringExpense | null>(null)
  const { toast } = useToast()
  const recurring = useRecurring()
  const freshIds = useFreshPostIds()

  const { from, to } = monthRange(anchor)
  const expenses = useRowsInRange('expenses', from, to)
  const incomes = useRowsInRange('incomes', from, to)
  const allIncomes = useRows('incomes')
  const budgets = useRows('budgets')
  const all = useRows('expenses')

  const spentBy = useMemo(
    () => new Map(totalsByCategory(expenses ?? []).map((t) => [t.category, t.total])),
    [expenses],
  )
  const categories = allCategories(all ?? [], budgets ?? [])
  const incomeTotal = (incomes ?? []).reduce((s, i) => s + i.amount, 0)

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

  async function onDeleteIncome(i: Income) {
    haptics.warning()
    await remove('incomes', i.id)
    toast({
      message: 'Income deleted',
      action: {
        label: 'Undo',
        onClick: () => {
          void restore('incomes', i.id)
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

  const monthSwitcher = (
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
  )

  return (
    <>
      <PageHeader
        title="Money"
        action={
          tab === 'income' ? (
            <Button onClick={() => setAddingIncome(true)}>
              <Plus aria-hidden="true" className="size-4" />
              Add income
            </Button>
          ) : (
            <Button onClick={() => setAdding(true)}>
              <Plus aria-hidden="true" className="size-4" />
              Add expense
            </Button>
          )
        }
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="Money sections" scrollable>
          <TabsTrigger value="expenses">Expenses</TabsTrigger>
          <TabsTrigger value="income">Income</TabsTrigger>
          <TabsTrigger value="flow">Flow</TabsTrigger>
          <TabsTrigger value="recurring">Recurring</TabsTrigger>
        </TabsList>
        <TabsContent value="expenses">
          {monthSwitcher}
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              <MonthSpend from={from} to={to} expenses={expenses ?? []} />
              <div className="flex min-w-0 flex-col gap-4">
                <MonthCategories expenses={expenses ?? []} />
                <Card>
                  <CardHeader
                    title="Budgets"
                    action={<LinkButton to="/money/budgets">Set budgets</LinkButton>}
                  />
                  {budgets && budgets.length > 0 ? (
                    <BudgetBars
                      budgets={budgets}
                      spentByCategory={spentBy}
                      {...(todayKey() >= from && todayKey() <= to ? { today: todayKey() } : {})}
                    />
                  ) : (
                    <p className="text-sm text-ink-muted">
                      No category limits yet. Budgets show how close each category is to its monthly
                      limit.
                    </p>
                  )}
                </Card>
              </div>
            </div>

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
        <TabsContent value="income">
          {monthSwitcher}
          <div className="flex flex-col gap-4">
            <Card>
              <Stat
                label="Received this month"
                value={
                  <CountUp
                    value={incomeTotal}
                    format={(n) => signedMoney(Math.round(n), 'credit')}
                  />
                }
              />
            </Card>
            <section aria-labelledby="income-h">
              <h2 id="income-h" className="mb-2 text-lg">
                Income
              </h2>
              {incomes && incomes.length === 0 ? (
                <EmptyState
                  icon={Banknote}
                  title="No income this month"
                  description="Log money you receive. It is tracked on its own and never reduces what you have spent."
                  action={<Button onClick={() => setAddingIncome(true)}>Add income</Button>}
                />
              ) : (
                <IncomeList
                  incomes={incomes ?? []}
                  onEdit={setEditingIncome}
                  onDelete={onDeleteIncome}
                />
              )}
            </section>
          </div>
        </TabsContent>
        <TabsContent value="flow">
          {monthSwitcher}
          <FlowTab expenses={expenses ?? []} incomes={incomes ?? []} />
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
      <Sheet open={addingIncome} onOpenChange={setAddingIncome} title="Add income">
        <QuickAddIncome date={date} onDone={() => setAddingIncome(false)} />
      </Sheet>
      <Sheet
        open={editingIncome !== null}
        onOpenChange={(o) => !o && setEditingIncome(null)}
        title="Edit income"
      >
        {editingIncome && (
          <IncomeForm
            date={editingIncome.date}
            sources={allSources(allIncomes ?? [])}
            initial={editingIncome}
            editableDate
            submitLabel="Save changes"
            onSubmit={async (v) => {
              await update('incomes', editingIncome.id, {
                date: v.date,
                amount: v.amount,
                source: v.source,
                note: v.note ?? '',
              })
              setEditingIncome(null)
            }}
          />
        )}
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
            lockMonth={Boolean(editing.recurringId)}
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

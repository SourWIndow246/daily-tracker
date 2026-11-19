import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { create, remove, update, useRows } from '@/core/repo'
import { formatMoney } from '@/core/settings'
import type { Budget } from '@/core/types'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { Field } from '@/ui/Field'
import { PageHeader } from '@/ui/PageHeader'
import { Skeleton } from '@/ui/Skeleton'
import { TextInput } from '@/ui/TextInput'
import { useToast } from '@/ui/Toast'
import { allCategories, parseAmount, toAmountInput } from './logic'

function BudgetsForm({ budgets, categories }: { budgets: Budget[]; categories: string[] }) {
  const byCat = new Map(budgets.map((b) => [b.category, b]))
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      categories.map((c) => [
        c,
        byCat.has(c) ? toAmountInput(byCat.get(c)?.monthlyLimit ?? 0) : '',
      ]),
    ),
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { toast } = useToast()

  async function save(e: FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    const writes: (() => Promise<unknown>)[] = []
    for (const c of categories) {
      const text = (values[c] ?? '').trim()
      const existing = byCat.get(c)
      if (text === '') {
        if (existing) writes.push(() => remove('budgets', existing.id))
        continue
      }
      const limit = parseAmount(text)
      if (limit === null) {
        next[c] = 'Enter an amount above zero, or leave blank for no limit.'
      } else if (!existing) {
        writes.push(() => create('budgets', { category: c, monthlyLimit: limit }))
      } else if (existing.monthlyLimit !== limit) {
        writes.push(() => update('budgets', existing.id, { monthlyLimit: limit }))
      }
    }
    setErrors(next)
    if (Object.keys(next).length > 0) return
    await Promise.all(writes.map((w) => w()))
    toast('Budgets saved')
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <Card className="flex flex-col gap-4">
        {categories.map((c) => (
          <Field key={c} label={`${c} monthly limit (INR)`} error={errors[c]}>
            {(p) => (
              <TextInput
                {...p}
                inputMode="decimal"
                autoComplete="off"
                placeholder="No limit"
                value={values[c] ?? ''}
                onChange={(ev) => setValues((v) => ({ ...v, [c]: ev.target.value }))}
              />
            )}
          </Field>
        ))}
      </Card>
      <p className="tabular text-sm text-ink-muted">
        Total monthly budget:{' '}
        {formatMoney(categories.reduce((s, c) => s + (parseAmount(values[c] ?? '') ?? 0), 0))}
      </p>
      <Button type="submit" block>
        Save budgets
      </Button>
    </form>
  )
}

export default function BudgetsPage() {
  const budgets = useRows('budgets')
  const expenses = useRows('expenses')

  return (
    <>
      <PageHeader
        title="Budgets"
        subtitle="Monthly limits per category. Leave a category blank for no limit."
        action={
          <Link
            to="/money"
            className="inline-flex min-h-11 items-center gap-1 px-2 text-sm underline"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Money
          </Link>
        }
      />
      {budgets && expenses ? (
        <BudgetsForm budgets={budgets} categories={allCategories(expenses, budgets)} />
      ) : (
        <Skeleton className="h-64 w-full" />
      )}
    </>
  )
}

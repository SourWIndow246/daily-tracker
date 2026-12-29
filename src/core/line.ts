import { addDays, fromKey } from './dates'
import type { DateKey } from './types'

/**
 * Reads one typed line: "chai 20", "+500 refund", "call mum tomorrow". The same rules as Line.kt in
 * the Android app; lines.json holds the examples both must agree on.
 */
export interface MoneyLine {
  income: boolean
  /** Paise. */
  amount: number
  /** A category, or a source for income. */
  name: string
  note: string
  date: DateKey
  /** False when it could as well be a task that has a number in it, like "read chapter 5". */
  sure: boolean
}
export interface ReadLine {
  task: { title: string; due: DateKey }
  /** Null when it names no amount, or a day still to come. */
  money: MoneyLine | null
}
export interface LineWords {
  categories: readonly string[]
  sources: readonly string[]
  /** Earlier entries with a note, newest first. */
  spent: readonly { name: string; note: string }[]
  got: readonly { name: string; note: string }[]
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MAX_PAISE = 1_000_000_000
const AMOUNT = /^\+?₹?(\d[\d,]*)(?:\.(\d{1,2}))?$/
const TIME = /^(at|by|before|after|till|until)$/i
const KEYWORDS: readonly (readonly [string, string])[] = [
  [
    'Food',
    'lunch dinner breakfast chai tea coffee snack snacks pizza burger biryani samosa juice meal swiggy zomato restaurant cafe',
  ],
  [
    'Groceries',
    'groceries grocery milk vegetables veggies fruit fruits eggs bread rice blinkit zepto bigbasket',
  ],
  ['Transport', 'auto uber ola rapido cab taxi bus train metro petrol diesel fuel parking toll'],
  [
    'Bills',
    'rent electricity wifi internet recharge bill gas subscription netflix spotify insurance',
  ],
  ['Shopping', 'clothes shoes shirt jeans amazon flipkart myntra book books'],
  ['Health', 'medicine medicines doctor dentist gym pharmacy'],
  ['Fun', 'movie movies game games party concert'],
]

const capital = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1)
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** The day the words at one end of the line stand for, and the words without it. */
function dayIn(words: string[], today: DateKey): { date: DateKey; rest: string[] } | null {
  const low = words.map((w) => w.toLowerCase())
  const day = (w: string | undefined): DateKey | null => {
    if (w === 'today') return today
    if (w === 'tomorrow') return addDays(today, 1)
    if (w === 'yesterday') return addDays(today, -1)
    const i = WEEKDAYS.indexOf(w ?? '')
    return i < 0 ? null : addDays(today, ((i - fromKey(today).getDay() + 6) % 7) + 1)
  }
  const n = words.length
  const days = low[n - 3] === 'in' && /^days?$/.test(low[n - 1] ?? '') ? low[n - 2] : undefined
  let date: DateKey | null = null
  let end = n
  if (days && /^\d{1,3}$/.test(days)) [date, end] = [addDays(today, Number(days)), n - 3]
  else if (low[n - 2] === 'next' && low[n - 1] === 'week') [date, end] = [addDays(today, 7), n - 2]
  else if ((date = day(low[n - 1])) !== null) {
    end = n - 1
    if (['on', 'by', 'due'].includes(low[end - 1] ?? '')) end--
  }
  if (date !== null) return end > 0 ? { date, rest: words.slice(0, end) } : null
  date = day(low[0])
  return date !== null && n > 1 ? { date, rest: words.slice(1) } : null
}

function paiseOf(word: string): number | null {
  const m = AMOUNT.exec(word)
  if (!m) return null
  const paise = Number((m[1] ?? '').replace(/,/g, '')) * 100 + Number((m[2] ?? '').padEnd(2, '0'))
  return paise > 0 && paise <= MAX_PAISE ? paise : null
}

function moneyIn(words: string[], date: DateKey, known: LineWords): MoneyLine | null {
  const verb = /^(spent|paid|got|received)$/i.test(words[0] ?? '') ? words[0]?.toLowerCase() : ''
  const marked = words.findIndex((w) => w.includes('₹') && paiseOf(w) !== null)
  const anywhere = verb ? words.findIndex((w) => paiseOf(w) !== null) : -1
  const last = words.length - 1
  // "spent 1200 on iphone 15"
  const next = verb && /^(on|for|at|from|to)$/i.test(words[2] ?? '') ? 1 : -1
  const at = [marked, next, paiseOf(words[last] ?? '') === null ? -1 : last, 0, anywhere].find(
    (i) => i >= 0 && paiseOf(words[i] ?? '') !== null,
  )
  if (at === undefined) return null
  const word = words[at] ?? ''
  const amount = paiseOf(word)
  if (amount === null) return null
  const bare = marked < 0 && !verb && !word.startsWith('+')
  // "gym at 7" is a time.
  if (bare && TIME.test(words[at - 1] ?? '')) return null
  const income = word.startsWith('+') || verb === 'got' || verb === 'received'
  const rest = words.filter((_, i) => i !== at && !(verb && i === 0))
  while (/^(on|for|at|from)$/i.test(rest[0] ?? '')) rest.shift()
  const note = capital(rest.join(' '))
  const names = income ? known.sources : known.categories
  const exact = names.find((n) => same(n, note))
  if (exact) return { income, amount, name: exact, note: '', date, sure: true }
  const low = rest.map((w) => w.toLowerCase())
  const name =
    (income ? known.got : known.spent).find((e) => note && same(e.note, note))?.name ??
    names.find((n) => low.includes(n.toLowerCase())) ??
    (income
      ? undefined
      : KEYWORDS.find(([, ws]) => ws.split(' ').some((w) => low.includes(w)))?.[0])
  const sure = !bare || note === '' || (at > 0 && name !== undefined)
  return { income, amount, name: name ?? 'Other', note, date, sure }
}

export function readLine(text: string, today: DateKey, known: LineWords): ReadLine | null {
  const plain = text.trim().replace(/\s+/g, ' ')
  if (!plain) return null
  const all = plain.split(' ')
  const day = dayIn(all, today)
  // A task is never due on a day that has gone: there the word is part of what was typed.
  const due = day && day.date >= today ? day : null
  const task = { title: capital((due?.rest ?? all).join(' ')), due: due?.date ?? today }
  if (day && day.date > today) return { task, money: null }
  const words = (day?.rest ?? all)
    .join(' ')
    .replace(/(₹|\brs\.?|\binr)\s*(?=\d)/gi, '₹')
    .replace(/(^|\s)(\+?)(\d[\d,.]*)\s*(?:rs\.?|rupees|inr)(?=\s|$)/gi, '$1$2₹$3')
    .split(' ')
  return { task, money: moneyIn(words, day?.date ?? today, known) }
}

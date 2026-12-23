import { expect, test, vi } from 'vitest'
import { insightsFor, type AffectsData } from '@/features/insights/affects.logic'
import { buildRecap } from '@/features/insights/recap.logic'
import { recapSlides } from '@/features/insights/recap.slides'
import { withNaps } from '@/features/health/naps.logic'
import {
  boundaryIndex,
  celestialPosition,
  dateAtMinute,
  fireflyOpacity,
  paletteAt,
} from '@/features/today/sky'
import { formatMinute, minuteFromDrag, shortestDelta, stepMinute } from '@/features/today/skyScrub'
import { applyWeather, bodyDim } from '@/features/today/weather/skyWeather'
import { kindFromCode, labelFromCode, parseGeocoding } from '@/features/today/weather/weather.logic'
import {
  parseWeightCell,
  parseWeightFile,
  planImport,
  type ParseOptions,
} from '@/features/weight/weight.import'
import { addDays } from '@/core/dates'
import type { Budget, JournalEntry, Nap } from '@/core/types'

// Files hold moments in time; both sides read them in the same time zone. Set before the imports
// above are evaluated: a date formatter keeps the zone it was made in.
vi.hoisted(() => vi.stubEnv('TZ', 'Asia/Kolkata'))

/*
 * The Android app has its own copy, in Kotlin, of the rules below. This writes down the web app's
 * answers for a set of samples; android/app/src/test/.../ParityTest.kt must give the same ones.
 * After changing a rule on purpose: `npx vitest run src/parity.test.ts -u`, then change Kotlin.
 */
const fixtures = import.meta.glob<string>('./features/weight/fixtures/*', {
  query: '?raw',
  import: 'default',
  eager: true,
})

const TODAY = '2026-12-22'

function weightSamples() {
  const files: { name: string; text: string; opts?: ParseOptions }[] = Object.entries(fixtures)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([path, text]) => ({ name: path.split('/').pop() ?? path, text }))
  const add = (name: string, text: string, opts?: ParseOptions) =>
    files.push({ name, text, ...(opts ? { opts } : {}) })
  add('empty', '  \n ')
  add('no columns', 'a,b\n1,2\n')
  add('only weight', 'weight\n72\n')
  add('broken json', '[{"date": ')
  add('json without entries', '{"a":1}')
  add('byte order mark, crlf', '\uFEFFDate,Weight\r\n2024-03-05,72.4\r\n\r\n2024-03-06,72.1\r\n')
  add('semicolons and comma decimals', 'Datum;Date;Weight\nx;05.03.2024;72,5\nx;25.03.2024;72,1\n')
  add('tabs', 'date\tweight\n2024-03-05\t72.4\n')
  add('quotes', 'date,note,weight\n2024-03-05,"a ""b"", c\nd",72.4\n2024-03-06,x,"72,1"\n')
  add('no header', '2024-03-05,72.4\n2024-03-06,72.1\n')
  add('words', 'Date,Weight (kg)\n"Mar 5, 2024 7:41 PM",72.4\n5 March 2024,72.2 kg\n')
  add('pounds', 'Date,Weight (lb)\n2024-03-05,160.2\n')
  add('unit column', 'date,weight,unit\n2024-03-05,72.4,kg\n2024-03-06,160,lbs\n')
  add('assumed pounds', 'date,weight\n2024-03-05,160\n', { defaultUnit: 'lb' })
  add('told pounds', 'date,weight\n2024-03-05,160\n2024-03-06,30\n', { unit: 'lb' })
  add('either way', 'date,weight\n03/04/2024,72.4\n05/04/2024,72.0\n')
  add('told month first', 'date,weight\n03/04/2024,72.4\n05/04/2024,72.0\n', { dateOrder: 'mdy' })
  add('month first', 'date,weight\n03/04/24,72.4\n04/25/24,72.0\n')
  add('future decides', 'date,weight\n05/03/2024,72.4\n06/03/2024,72.0\n', { today: '2024-04-01' })
  add(
    'bad rows',
    'Date,Weight (kg)\n2024-03-01,72.4\n2024-03-02,abc\n2024-03-03,\n,72.0\nnot a date,72.1\n2024-02-31,72.2\n2024-03-04,7\n2024-03-05,700\n2090-01-01,72\n\n2024-03-06,72.3',
  )
  add('nested', '[{"time":"2024-03-05T12:00:00Z","weight":{"inPounds":160}}]')
  add('epochs', 'timestamp,weight\n1709617260,72.4\n1709703660000,72.1\n')
  add('duplicates', 'date,weight\n2024-03-05,72.4\n2024-03-05,72.43\n2024-03-06,72.2\n')
  return files.map(({ name, text, opts }) => {
    const out = parseWeightFile(text, { today: TODAY, ...opts })
    return {
      name,
      text,
      opts: opts ?? {},
      out,
      added: out.ok ? planImport(out.rows, []).toAdd.length : 0,
    }
  })
}

/** Ninety days with real patterns in them, and some noise, the same every time. */
function sampleData(): AffectsData & {
  journal: JournalEntry[]
  budgets: Budget[]
  naps: Nap[]
} {
  let seed = 7
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  let n = 0
  const base = (date: string) => ({
    id: `00000000-0000-7000-8000-${String(++n).padStart(12, '0')}`,
    userId: null,
    createdAt: Date.parse(`${date}T06:00:00Z`),
    updatedAt: Date.parse(`${date}T06:00:00Z`),
    deletedAt: null,
    dirty: 0 as const,
  })
  const first = addDays(TODAY, -89)
  const habit = (name: string, order: number) => ({
    ...base(first),
    name,
    icon: 'Sun',
    color: 'teal' as const,
    schedule: { kind: 'daily' as const },
    archived: false,
    order,
  })
  const habits = [habit('Read', 0), habit('Walk', 1)]
  const bad = { ...base(first), name: 'Late snacks', archived: false, order: 0 }
  const d: ReturnType<typeof sampleData> = {
    habits,
    habitLogs: [],
    moodLogs: [],
    sleepLogs: [],
    waterLogs: [],
    workouts: [],
    expenses: [],
    badHabits: [bad],
    badHabitLogs: [],
    tasks: [],
    journal: [],
    naps: [],
    budgets: [{ ...base('2026-10-01'), category: 'Food', monthlyLimit: 9_000_000 }],
  }
  for (let i = 0; i < 90; i++) {
    const date = addDays(first, i)
    if (rand() < 0.06) continue
    const hours = Math.round((5.5 + rand() * 3) * 100) / 100
    const slept = hours >= 7
    const trained = rand() < 0.4
    const clean = rand() < 0.6
    d.sleepLogs.push({
      ...base(date),
      date,
      bedTime: '23:00',
      wakeTime: '07:00',
      hours,
      quality: 3,
    })
    const five = (x: number) => Math.min(5, Math.max(1, Math.round(x))) as 1 | 2 | 3 | 4 | 5
    d.moodLogs.push({
      ...base(date),
      date,
      mood: five(2.3 + (slept ? 1.4 : 0) + rand() * 1.4),
      energy: five(2 + (trained ? 1.6 : 0) + rand() * 1.5),
      tags: [],
    })
    if (trained)
      d.workouts.push({ ...base(date), date, type: 'Run', minutes: 20 + i, intensity: 2 })
    d.waterLogs.push({ ...base(date), date, glasses: Math.floor(3 + rand() * 7) })
    d.badHabitLogs.push({ ...base(date), badHabitId: bad.id, date, clean })
    d.expenses.push({
      ...base(date),
      date,
      amount: Math.round((clean ? 20_000 : 60_000) + rand() * 30_000),
      category: rand() < 0.6 ? 'Food' : 'Fun',
    })
    for (const h of habits)
      if (rand() < (h.order === 0 ? 0.8 : 0.5))
        d.habitLogs.push({ ...base(date), habitId: h.id, date, done: true })
    if (rand() < 0.3)
      d.journal.push({ ...base(date), date, body: 'A few  words\nabout day ' + String(i) })
  }
  // Naps are placed by hand, so the numbers above stay what they were.
  const nap = (date: string, minutes: number) => d.naps.push({ ...base(date), date, minutes })
  d.sleepLogs.forEach((n, i) => {
    if (i % 9 === 4) nap(n.date, 30)
  })
  // A night that reaches 7 hours only with both naps, and only once the sum is rounded.
  const short = d.sleepLogs.find((n) => n.hours > 6.2 && n.hours < 6.5)
  if (short) {
    short.hours = 6.33
    nap(short.date, 20)
    nap(short.date, 20)
  }
  nap(TODAY, 45)
  return d
}

test('the samples both apps must agree on', async () => {
  const tables = sampleData()
  // As the app does: nights are read with their naps added.
  const data = { ...tables, sleepLogs: withNaps(tables.sleepLogs, tables.naps) }
  const found = insightsFor(addDays(TODAY, -89), TODAY, data, { waterGoal: 8 })
  expect(found.findings.length).toBeGreaterThan(2)
  const recap = (month: string) => {
    const r = buildRecap(
      month,
      data,
      data.journal,
      { waterGoal: 8 },
      found.findings[0] ?? null,
      data.budgets,
      TODAY,
    )
    return {
      month,
      underBudget: r.money?.underBudget ?? null,
      slides: recapSlides(r).map((s) => ({
        id: s.id,
        big: s.statement ?? s.format(s.value),
        caption: s.caption,
        detail: s.detail ?? '',
      })),
    }
  }
  const cells = [
    '72.5',
    '72,5',
    ' 72.5 kg ',
    '"72,5"',
    '1,234.5',
    '1.234,5',
    '',
    'abc',
    '-72',
    '7 2',
  ]
  const golden = {
    today: TODAY,
    weights: weightSamples(),
    cells: cells.map((c) => [c, parseWeightCell(c)]),
    tables,
    affects: found,
    recaps: ['2026-10', '2026-11', '2026-12'].map(recap),
    weather: [0, 1, 2, 3, 45, 48, 51, 57, 61, 65, 71, 77, 80, 82, 86, 95, 99, 42].map((c) => [
      c,
      kindFromCode(c),
      labelFromCode(c),
    ]),
    sky: Array.from({ length: 48 }, (_, i) => i * 30 + (i % 7)).flatMap((minute) =>
      (['clear', 'partly-cloudy', 'cloudy', 'fog', 'drizzle', 'rain', 'snow', 'thunder'] as const)
        .filter((_, k) => k === 0 || k === 1 + (minute % 7))
        .map((kind) => {
          const p = applyWeather(paletteAt(dateAtMinute(minute)), kind)
          const look = Object.fromEntries(
            Object.entries(p).filter(([k]) => k !== 'from' && k !== 'to' && k !== 'mix'),
          )
          return {
            minute,
            kind,
            look,
            dim: bodyDim(kind),
            at: celestialPosition(dateAtMinute(minute)),
            fireflies: fireflyOpacity(minute),
            boundary: boundaryIndex(minute),
          }
        }),
    ),
    scrub: {
      labels: [0, 59, 720, 1120.9, 1439, 1500, -30].map((m) => [m, formatMinute(m)]),
      drags: [
        [600, 100, 400],
        [600, -500, 400],
        [1400, 380, 400],
        [600, 50, 0],
      ].map(([m = 0, dx = 0, w = 0]) => [m, dx, w, minuteFromDrag(m, dx, w)]),
      steps: [stepMinute(10, -1), stepMinute(1430, 1)],
      back: [
        [1400, 20],
        [20, 1400],
        [0, 720],
        [300, 900],
      ].map(([a = 0, b = 0]) => [a, b, shortestDelta(a, b)]),
    },
    places: parseGeocoding({
      results: [
        {
          name: 'Pune',
          latitude: 18.51957,
          longitude: 73.85535,
          admin1: 'Maharashtra',
          country: 'India',
        },
        { name: 'Singapore', latitude: 1.28967, longitude: 103.85007, country: 'Singapore' },
      ],
    }),
  }
  await expect(JSON.stringify(golden, null, 1)).toMatchFileSnapshot(
    '../android/app/src/test/resources/golden.json',
  )
})

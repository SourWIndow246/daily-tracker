import { describe, expect, it } from 'vitest'
import { toKey } from '@/core/dates'
import fitbitBody from './fixtures/fitbit-body.csv?raw'
import fitbitJson from './fixtures/fitbit-weight.json?raw'
import googleFit from './fixtures/google-fit-daily.csv?raw'
import healthConnect from './fixtures/health-connect.csv?raw'
import plain from './fixtures/plain.csv?raw'
import renpho from './fixtures/renpho.csv?raw'
import simple from './fixtures/simple-weight-tracker.csv?raw'
import samsung from './fixtures/samsung-health-weight.csv?raw'
import withings from './fixtures/withings-weight.csv?raw'
import zeppBody from './fixtures/zepp-body.csv?raw'
import zeppTimestamp from './fixtures/zepp-timestamp.csv?raw'
import {
  detectDelimiter,
  headerKey,
  parseCsv,
  parseWeightCell,
  parseWeightFile,
  planImport,
  type ParseOptions,
  type ParsedWeights,
} from './weight.import'

const TODAY = '2026-06-30'

function parse(text: string, opts: ParseOptions = {}): ParsedWeights {
  const r = parseWeightFile(text, { today: TODAY, ...opts })
  if (!r.ok) throw new Error(`expected a successful parse, got: ${r.message}`)
  return r
}
const fail = (text: string, opts: ParseOptions = {}) => {
  const r = parseWeightFile(text, { today: TODAY, ...opts })
  if (r.ok) throw new Error('expected a failure')
  return r.message
}
const dv = (r: ParsedWeights) => r.rows.map((x) => [x.date, x.weightKg])

describe('parseWeightCell', () => {
  it.each([
    ['72.5', 72.5],
    ['72,5', 72.5],
    [' 72.5 kg ', 72.5],
    ['160.2lbs', 160.2],
    ['"72,5"', 72.5],
    ['1,234.5', 1234.5],
    ['1.234,5', 1234.5],
    ['72', 72],
    ['72 kg', 72],
  ])('reads %j as %d', (cell, n) => expect(parseWeightCell(cell)).toBe(n))
  it.each(['', 'abc', '-72', '72.5.1', 'N/A', '--', '7 2'])('rejects %j', (cell) =>
    expect(parseWeightCell(cell)).toBeNull(),
  )
})

describe('csv reading', () => {
  it('handles quotes, escaped quotes, delimiters and newlines inside quotes', () => {
    const t = parseCsv('a,b,c\r\n"x,1","say ""hi""","two\nlines"\r\n', ',')
    expect(t.records).toEqual([
      ['a', 'b', 'c'],
      ['x,1', 'say "hi"', 'two\nlines'],
    ])
    expect(t.lines).toEqual([1, 2])
  })
  it('skips blank lines and keeps real line numbers', () => {
    const t = parseCsv('a,b\n\n1,2\n\n3,4', ',')
    expect(t.records).toEqual([
      ['a', 'b'],
      ['1', '2'],
      ['3', '4'],
    ])
    expect(t.lines).toEqual([1, 3, 5])
  })
  it('accepts CR-only line endings', () => {
    expect(parseCsv('a,b\r1,2\r', ',').records).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })
  it('detects the delimiter even when comma decimals outnumber semicolons', () => {
    expect(detectDelimiter('Date;Weight\n05.03.2024;72,5\n06.03.2024;72,1')).toBe(';')
    expect(detectDelimiter('Date\tWeight\n2024-03-05\t72.5')).toBe('\t')
    expect(detectDelimiter('date,weight\n2024-03-05,72.5')).toBe(',')
    expect(detectDelimiter('a|b\n1|2')).toBe('|')
  })
  it('normalises header names', () => {
    expect(headerKey('com.samsung.health.weight.start_time')).toBe('start time')
    expect(headerKey('Weight(kg)')).toBe('weight kg')
    expect(headerKey('"Time of Measurement"')).toBe('time of measurement')
  })
})

describe('known app exports', () => {
  it('Samsung Health: skips the metadata line, applies the UTC offset column, kg by format', () => {
    const r = parse(samsung)
    expect(r.format).toBe('Samsung Health')
    expect(r.unit).toBe('kg')
    expect(r.unitSource).toBe('format')
    expect(r.unitUncertain).toBe(false)
    // 23:30 UTC + 5:30 lands on the next local day.
    expect(r.rows).toEqual([
      { date: '2024-03-05', time: '05:00', weightKg: 72.4, line: 3 },
      { date: '2024-03-10', time: '07:45', weightKg: 72.1, line: 4 },
      { date: '2024-03-17', time: '06:30', weightKg: 71.8, line: 6 },
    ])
    expect(r.totalRows).toBe(4)
    expect(r.skipped).toEqual([{ reason: 'No weight recorded', count: 1, lines: [5] }])
    expect(r.dateRange).toEqual({ from: '2024-03-05', to: '2024-03-17' })
  })

  it('Renpho: "Time of Measurement" and "Weight(kg)", CRLF, other columns ignored', () => {
    // Git may normalise the fixture's line endings, so force the CRLF Renpho really writes.
    const r = parse(renpho.split(/\r?\n/).join('\r\n'))
    expect(r.format).toBe('Renpho')
    expect(r.unit).toBe('kg')
    expect(r.unitSource).toBe('header')
    expect(r.rows).toEqual([
      { date: '2024-03-05', time: '07:41', weightKg: 72.4, line: 2 },
      { date: '2024-03-12', time: '07:35', weightKg: 72.1, line: 3 },
      { date: '2024-03-19', time: '07:50', weightKg: 71.8, line: 4 },
    ])
  })

  it('Withings weight.csv: picks "Weight (kg)", not the fat or bone mass columns', () => {
    const r = parse(withings)
    expect(r.format).toBe('Withings')
    expect(dv(r)).toEqual([
      ['2024-03-05', 72.4],
      ['2024-03-12', 72.1],
      ['2024-03-19', 71.8],
    ])
    expect(r.rows[0]?.time).toBe('07:41')
  })

  it('Mi Fit / Zepp BODY.csv with a zoned time column', () => {
    const r = parse(zeppBody)
    expect(r.format).toBe('Mi Fit / Zepp')
    expect(r.unit).toBe('kg')
    expect(dv(r)).toEqual([
      ['2024-03-05', 72.4],
      ['2024-03-12', 72.1],
    ])
  })

  it('Mi Fit / Zepp with an epoch-seconds timestamp column', () => {
    const r = parse(zeppTimestamp)
    expect(r.format).toBe('Mi Fit / Zepp')
    expect(r.rows.map((x) => x.weightKg)).toEqual([72.4, 72.1, 71.8])
    // 12:00 UTC is the same calendar day everywhere from UTC-12 to UTC+11.
    expect(r.rows.map((x) => x.date)).toEqual(['2024-03-05', '2024-03-12', '2024-03-19'])
    const local = new Date(1709640000 * 1000)
    expect(r.rows[0]?.time).toBe(
      `${String(local.getHours()).padStart(2, '0')}:${String(local.getMinutes()).padStart(2, '0')}`,
    )
  })

  it('Google Fit daily metrics: uses the average weight, reports days without a weight', () => {
    const r = parse(googleFit)
    expect(r.format).toBe('Google Fit')
    expect(dv(r)).toEqual([
      ['2024-03-05', 72.4],
      ['2024-03-12', 72.1],
    ])
    expect(r.skipped).toEqual([{ reason: 'No weight recorded', count: 2, lines: [2, 4] }])
    expect(r.totalRows).toBe(4)
  })

  it('Health Connect style: ISO instants with Z and with an offset, shown in local time', () => {
    const r = parse(healthConnect)
    expect(r.rows).toHaveLength(2)
    // Both are 12:00 UTC.
    expect(r.rows.map((x) => x.date)).toEqual(['2024-03-05', '2024-03-12'])
    const expectKey = toKey(new Date('2024-03-05T12:00:00Z'))
    expect(r.rows[0]?.date).toBe(expectKey)
  })

  it('Fitbit body CSV: title line first, stops at the next titled table', () => {
    const r = parse(fitbitBody)
    expect(r.format).toBe('Fitbit')
    expect(dv(r)).toEqual([
      ['2024-03-05', 72.4],
      ['2024-03-12', 72.1],
    ])
    expect(r.totalRows).toBe(2)
    // The file does not say kg or lb.
    expect(r.unitSource).toBe('assumed')
    expect(r.unitUncertain).toBe(true)
  })

  it('Fitbit weight JSON: month-first dates, separate date and time fields', () => {
    const r = parse(fitbitJson)
    expect(r.format).toBe('Fitbit')
    expect(r.dateOrder).toBe('mdy')
    expect(r.datesAmbiguous).toBe(false)
    expect(r.rows).toEqual([
      { date: '2024-03-05', time: '07:41', weightKg: 72.4, line: 1 },
      { date: '2024-03-12', time: '07:35', weightKg: 72.1, line: 2 },
    ])
  })

  it('Simple Weight Tracker: "Date,Weight", ISO dates with gaps, no unit anywhere', () => {
    const r = parse(simple, { today: '2026-12-31' })
    const lines = simple.trim().split('\n').slice(1)
    expect(simple.endsWith('\n')).toBe(true)
    expect(r.rows).toHaveLength(lines.length)
    expect(r.rows.length).toBeGreaterThanOrEqual(40)
    expect(r.skippedCount).toBe(0)
    expect(r.totalRows).toBe(lines.length)
    expect(r.dateRange).toEqual({ from: '2026-05-30', to: '2026-11-17' })
    expect(r.unit).toBe('kg')
    expect(r.unitSource).toBe('assumed')
    expect(r.unitUncertain).toBe(true)
    // Values survive to two decimals, and none is mistaken for pounds.
    expect(r.rows.map((x) => x.weightKg)).toEqual(lines.map((l) => Number(l.split(',')[1])))
    expect(r.rows.every((x) => x.weightKg >= 60 && x.weightKg <= 62)).toBe(true)
    expect(r.rows.every((x) => x.time === undefined)).toBe(true)
  })

  it('plain two-column file', () => {
    const r = parse(plain)
    expect(r.format).toBe('CSV')
    expect(dv(r)).toEqual([
      ['2024-03-05', 72.4],
      ['2024-03-06', 72.2],
      ['2024-03-07', 72.3],
    ])
    expect(r.unitUncertain).toBe(true)
    expect(r.skippedCount).toBe(0)
  })

  it('a plain file with no header row at all', () => {
    const r = parse('2024-03-05,72.4\n2024-03-06,72.2\n')
    expect(dv(r)).toEqual([
      ['2024-03-05', 72.4],
      ['2024-03-06', 72.2],
    ])
  })
})

describe('encoding and delimiter quirks', () => {
  it('strips a UTF-8 byte order mark', () => {
    const r = parse('﻿Date,Weight (kg)\n2024-03-05,72.4\n')
    expect(dv(r)).toEqual([['2024-03-05', 72.4]])
  })
  it('semicolon files with comma decimals and dotted dates', () => {
    const r = parse('Date;Weight (kg);Note\n05.03.2024;72,5;ok\n25.03.2024;"71,9";\n')
    expect(r.dateOrder).toBe('dmy')
    expect(r.datesAmbiguous).toBe(false)
    expect(dv(r)).toEqual([
      ['2024-03-05', 72.5],
      ['2024-03-25', 71.9],
    ])
  })
  it('tab separated', () => {
    const r = parse('Date\tWeight (kg)\n2024-03-05\t72.4\n')
    expect(dv(r)).toEqual([['2024-03-05', 72.4]])
  })
  it('quoted fields that contain the delimiter', () => {
    const r = parse('"Date","Weight (kg)","Comment"\n"2024-03-05","72.4","big, hearty dinner"\n')
    expect(dv(r)).toEqual([['2024-03-05', 72.4]])
  })
  it('weights with a unit written in the cell', () => {
    const r = parse('date,weight\n2024-03-05,72.4 kg\n')
    expect(dv(r)).toEqual([['2024-03-05', 72.4]])
  })
  it('textual months and 12-hour clocks', () => {
    const r = parse('Date,Weight (kg)\n"Mar 5, 2024 7:41 PM",72.4\n5 March 2024,72.2\n')
    expect(r.rows).toEqual([
      { date: '2024-03-05', weightKg: 72.2, line: 3 },
      { date: '2024-03-05', time: '19:41', weightKg: 72.4, line: 2 },
    ])
  })
})

describe('units', () => {
  it('reads lb from the header and converts to kg', () => {
    const r = parse('Date,Weight (lb)\n2024-03-05,160.2\n')
    expect(r.unit).toBe('lb')
    expect(r.unitSource).toBe('header')
    expect(r.rows[0]?.weightKg).toBe(72.665)
  })
  it('reads the unit from a unit column, per row', () => {
    const r = parse('date,weight,unit\n2024-03-05,72.4,kg\n2024-03-06,160,lbs\n')
    expect(r.unitSource).toBe('column')
    expect(r.rows.map((x) => x.weightKg)).toEqual([72.4, 72.575])
  })
  it('never guesses the unit from the size of the numbers: unlabelled means the default', () => {
    const big = parse('date,weight\n2024-03-05,182.4\n2024-03-06,181.9\n')
    expect(big.unit).toBe('kg')
    expect(big.unitSource).toBe('assumed')
    expect(big.unitUncertain).toBe(true)
    const low = parse('date,weight\n2024-03-05,41.2\n')
    expect(low.unit).toBe('kg')
    expect(low.rows[0]?.weightKg).toBe(41.2)
  })
  it('unlabelled files use the viewer weight unit setting', () => {
    const r = parse('date,weight\n2024-03-05,160\n', { defaultUnit: 'lb' })
    expect(r.unit).toBe('lb')
    expect(r.unitSource).toBe('assumed')
    expect(r.rows[0]?.weightKg).toBe(72.575)
  })
  it('lets the user override the unit', () => {
    const r = parse('Date,Weight (kg)\n2024-03-05,160.2\n', { unit: 'lb' })
    expect(r.unit).toBe('lb')
    expect(r.unitSource).toBe('override')
    expect(r.unitUncertain).toBe(false)
    expect(r.rows[0]?.weightKg).toBe(72.665)
  })
  it('an override that makes values implausible skips them with a reason', () => {
    const r = parse('date,weight\n2024-03-05,40\n', { unit: 'lb' })
    expect(r.rows).toHaveLength(0) // 40 lb is 18 kg
    expect(r.skipped[0]?.reason).toBe('Weight out of range')
  })
})

describe('date order', () => {
  const ambiguous = 'date,weight\n03/04/2024,72.4\n05/04/2024,72.0\n'
  it('flags dates that read validly either way and defaults to day first', () => {
    const r = parse(ambiguous)
    expect(r.datesAmbiguous).toBe(true)
    expect(r.dateOrder).toBe('dmy')
    expect(r.rows.map((x) => x.date)).toEqual(['2024-04-03', '2024-04-05'])
  })
  it('honours the order the user picks', () => {
    const r = parse(ambiguous, { dateOrder: 'mdy' })
    expect(r.datesAmbiguous).toBe(false)
    expect(r.rows.map((x) => x.date)).toEqual(['2024-03-04', '2024-05-04'])
  })
  it('picks the order under which every row parses (a 25 can only be a day)', () => {
    const dmy = parse('date,weight\n03/04/2024,72.4\n25/04/2024,72.0\n')
    expect(dmy.dateOrder).toBe('dmy')
    expect(dmy.datesAmbiguous).toBe(false)
    const mdy = parse('date,weight\n03/04/2024,72.4\n04/25/2024,72.0\n')
    expect(mdy.dateOrder).toBe('mdy')
    expect(mdy.rows.map((x) => x.date)).toEqual(['2024-03-04', '2024-04-25'])
  })
  it('prefers the reading that is not in the future', () => {
    const r = parse('date,weight\n05/03/2024,72.4\n12/03/2024,72.0\n', { today: '2024-03-10' })
    // Day first would make 12 Mar future, month first makes both May and December future.
    expect(r.dateOrder).toBe('dmy')
    const r2 = parse('date,weight\n05/03/2024,72.4\n06/03/2024,72.0\n', { today: '2024-04-01' })
    // Day first: 5 and 6 March. Month first: 3 and 3 May, which is future: only day first is valid.
    expect(r2.datesAmbiguous).toBe(false)
    expect(r2.rows.map((x) => x.date)).toEqual(['2024-03-05', '2024-03-06'])
  })
  it('is not ambiguous when day and month are equal', () => {
    const r = parse('date,weight\n05/05/2024,72.4\n')
    expect(r.datesAmbiguous).toBe(false)
  })
  it('expands two-digit years', () => {
    const r = parse('date,weight\n25/03/24,72.4\n')
    expect(r.rows[0]?.date).toBe('2024-03-25')
  })
})

describe('malformed rows', () => {
  const text = [
    'Date,Weight (kg)',
    '2024-03-01,72.4',
    '2024-03-02,abc',
    '2024-03-03,',
    ',72.0',
    'not a date,72.1',
    '2024-02-31,72.2',
    '2024-03-04,7',
    '2024-03-05,700',
    '2090-01-01,72.0',
    '',
    '2024-03-06,72.3',
  ].join('\n')

  it('keeps the good rows and groups the bad ones by reason with line numbers', () => {
    const r = parse(text)
    expect(dv(r)).toEqual([
      ['2024-03-01', 72.4],
      ['2024-03-06', 72.3],
    ])
    expect(r.totalRows).toBe(10)
    expect(r.skippedCount).toBe(8)
    const byReason = Object.fromEntries(r.skipped.map((g) => [g.reason, g]))
    expect(byReason['Weight is not a number']?.lines).toEqual([3])
    expect(byReason['No weight recorded']?.lines).toEqual([4])
    expect(byReason['No date']?.lines).toEqual([5])
    expect(byReason['Date not recognised']?.lines).toEqual([6])
    expect(byReason['Date not valid']?.lines).toEqual([7])
    expect(byReason['Weight out of range']?.count).toBe(2)
    expect(byReason['Date is in the future']?.lines).toEqual([10])
  })

  it('caps the example lines per reason', () => {
    const many = ['date,weight', ...Array.from({ length: 30 }, (_, i) => `2024-03-01,x${i}`)]
    const r = parse(many.join('\n'))
    expect(r.skipped[0]?.count).toBe(30)
    expect(r.skipped[0]?.lines.length).toBeLessThanOrEqual(5)
  })

  it('a file with the right headers but no usable rows is still a successful, empty parse', () => {
    const r = parse('date,weight\nfoo,bar\n')
    expect(r.rows).toEqual([])
    expect(r.dateRange).toBeNull()
    expect(r.skippedCount).toBe(1)
  })
})

describe('whole-file failures', () => {
  it('empty', () => expect(fail('  \n ')).toMatch(/empty/i))
  it('no recognisable columns', () => {
    expect(fail('name,age\nSam,31\n')).toMatch(/date column and a weight column/i)
  })
  it('only a weight column', () => {
    expect(fail('weight\n72\n')).toMatch(/date column and a weight column/i)
  })
  it('broken JSON', () => expect(fail('[{"date": ')).toMatch(/valid JSON/i))
  it('JSON without entries', () => expect(fail('{"a":1}')).toMatch(/no weight entries/i))
})

describe('JSON shapes', () => {
  it('an array nested one level down', () => {
    const r = parse(
      '{"weight":[{"date":"2024-03-05","weight":72.4},{"date":"2024-03-06","weight":72.2}]}',
    )
    expect(dv(r)).toEqual([
      ['2024-03-05', 72.4],
      ['2024-03-06', 72.2],
    ])
  })
  it('a nested measurement object with the unit in its key', () => {
    const r = parse('[{"time":"2024-03-05T12:00:00Z","weight":{"inPounds":160}}]')
    expect(r.unit).toBe('lb')
    expect(r.rows[0]?.weightKg).toBe(72.575)
  })
})

describe('planImport', () => {
  const rows = [
    { date: '2024-03-05', weightKg: 72.4, line: 1 },
    { date: '2024-03-05', weightKg: 72.43, line: 2 }, // same 0.1 kg bucket
    { date: '2024-03-06', weightKg: 72.2, line: 3 },
    { date: '2024-03-07', weightKg: 72.0, line: 4 },
  ]
  it('drops rows already stored (same day, same weight to 0.1 kg) and repeats within the file', () => {
    const plan = planImport(rows, [
      { date: '2024-03-06', weightKg: 72.2, deletedAt: null },
      { date: '2024-03-07', weightKg: 72.0, deletedAt: 5 }, // deleted rows do not count
    ])
    expect(plan.duplicates).toBe(2)
    expect(plan.toAdd.map((r) => r.line)).toEqual([1, 4])
  })
  it('a different weight on the same day is kept', () => {
    const plan = planImport(
      [{ date: '2024-03-05', weightKg: 73.4, line: 1 }],
      [{ date: '2024-03-05', weightKg: 72.4, deletedAt: null }],
    )
    expect(plan.toAdd).toHaveLength(1)
  })
})

describe('large files', () => {
  it('parses 10,000 rows quickly', () => {
    const lines = ['Date,Weight (kg)']
    for (let i = 0; i < 10_000; i++) {
      const d = new Date(2000, 0, 1 + i)
      lines.push(`${toKey(d)} 07:30:00,${(70 + (i % 50) / 10).toFixed(1)}`)
    }
    const start = performance.now()
    const r = parse(lines.join('\n'), { today: '2100-01-01' })
    const ms = performance.now() - start
    expect(r.rows).toHaveLength(10_000)
    expect(ms).toBeLessThan(1500)
  })
})

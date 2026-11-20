/**
 * Reads a weight export from another app (CSV, or JSON as a convenience) into rows ready to store.
 *
 * Pure module: no React, no Dexie, no DOM. It auto-detects the delimiter, the header row (some apps
 * put a metadata line first), the date, time, weight and unit columns, and the date order, and it
 * reports every row it could not use together with the reason, so the preview can be honest.
 *
 * Covered layouts (see weight.import.test.ts): Google Fit / Health Connect, Samsung Health, Renpho,
 * Mi Fit / Zepp, Withings, Fitbit (CSV and JSON), and a plain `date,weight` file.
 */
import { toKey, todayKey } from '@/core/dates'
import type { DateKey, WeightLog } from '@/core/types'
import { MAX_PLAUSIBLE_KG, MIN_PLAUSIBLE_KG, toKg, type WeightUnit } from './units'

export type DateOrder = 'dmy' | 'mdy'
export type UnitSource = 'header' | 'column' | 'format' | 'assumed' | 'override'

export interface ImportRow {
  date: DateKey
  time?: string
  weightKg: number
  /** 1-based line in a CSV file, or entry number in a JSON file. */
  line: number
}

export interface SkippedGroup {
  reason: string
  count: number
  /** The first few line numbers, for the preview. */
  lines: number[]
}

export interface ParseOptions {
  /** Force the unit (the preview's switch). */
  unit?: WeightUnit
  /** Unit to assume when the file does not state one (the viewer's weight unit). Default kg. */
  defaultUnit?: WeightUnit
  /** Force the day/month order for dates like 03/04/2024. */
  dateOrder?: DateOrder
  /** For the "not in the future" check. Defaults to today. */
  today?: DateKey
}

export interface ParsedWeights {
  ok: true
  /** Human label of the layout that was recognised, e.g. "Samsung Health". */
  format: string
  unit: WeightUnit
  unitSource: UnitSource
  /** True when the unit was not stated anywhere in the file, so the user should confirm it. */
  unitUncertain: boolean
  dateOrder: DateOrder | null
  /** True when dates like 03/04/2024 read validly either way: the user must choose. */
  datesAmbiguous: boolean
  rows: ImportRow[]
  skipped: SkippedGroup[]
  skippedCount: number
  /** Non-empty data rows seen (usable + skipped). */
  totalRows: number
  dateRange: { from: DateKey; to: DateKey } | null
}

export type ParseOutcome = ParsedWeights | { ok: false; message: string }

// ---------------------------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------------------------

const DELIMITERS = [',', ';', '\t', '|'] as const

/** Count of `delim` outside double quotes in one line. */
function countOutsideQuotes(line: string, delim: string): number {
  let inQuotes = false
  let n = 0
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '"') inQuotes = !inQuotes
    else if (c === delim && !inQuotes) n++
  }
  return n
}

/**
 * The delimiter that splits the most lines into the same number of columns. Comma decimals ("72,5")
 * can outnumber semicolons on a line, so consistency across lines matters more than raw counts.
 */
export function detectDelimiter(text: string): string {
  const lines = text
    .split(/\r\n|\n|\r/)
    .filter((l) => l.trim() !== '')
    .slice(0, 12)
  let best = ','
  let bestScore = 0
  for (const d of DELIMITERS) {
    const freq = new Map<number, number>()
    for (const l of lines) {
      const n = countOutsideQuotes(l, d)
      if (n > 0) freq.set(n, (freq.get(n) ?? 0) + 1)
    }
    const score = Math.max(0, ...freq.values())
    if (score > bestScore) {
      best = d
      bestScore = score
    }
  }
  return best
}

interface Table {
  records: string[][]
  /** Line (CSV) or entry number (JSON) of each record. */
  lines: number[]
}

/** RFC 4180 reader: quoted fields, "" escapes, delimiters and newlines inside quotes, CRLF/CR/LF. */
export function parseCsv(text: string, delim: string): Table {
  const records: string[][] = []
  const lines: number[] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  let line = 1
  let startLine = 1
  let sawAny = false

  const endField = () => {
    row.push(field)
    field = ''
  }
  const endRecord = () => {
    endField()
    // Blank lines produce a single empty cell: not a record.
    if (!(row.length === 1 && row[0]?.trim() === '')) {
      records.push(row)
      lines.push(startLine)
    }
    row = []
    sawAny = false
  }

  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (!sawAny) {
      startLine = line
      sawAny = true
    }
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else inQuotes = false
      } else {
        if (c === '\n') line++
        field += c
      }
      continue
    }
    if (c === '"' && field === '') inQuotes = true
    else if (c === delim) endField()
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      endRecord()
      line++
    } else field += c
  }
  if (sawAny || field !== '' || row.length > 0) endRecord()
  return { records, lines }
}

// ---------------------------------------------------------------------------------------------
// JSON (flattened to the same table shape)
// ---------------------------------------------------------------------------------------------

type Json = unknown

function flatten(obj: Record<string, Json>, prefix = '', out: Record<string, string> = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (v === null || v === undefined) out[key] = ''
    else if (typeof v === 'object' && !Array.isArray(v))
      flatten(v as Record<string, Json>, key, out)
    else if (typeof v === 'object') out[key] = ''
    else out[key] = String(v)
  }
  return out
}

const isObjectArray = (v: Json): v is Record<string, Json>[] =>
  Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'object' && x !== null)

/** The array of entries in a JSON export: the root array, or the first array of objects inside the root object. */
function findEntries(json: Json): Record<string, Json>[] | null {
  if (isObjectArray(json)) return json
  if (typeof json !== 'object' || json === null) return null
  for (const v of Object.values(json as Record<string, Json>)) {
    if (isObjectArray(v)) return v
  }
  for (const v of Object.values(json as Record<string, Json>)) {
    if (typeof v === 'object' && v !== null && !Array.isArray(v)) {
      const inner = findEntries(v)
      if (inner) return inner
    }
  }
  return null
}

function jsonToTable(entries: Record<string, Json>[]): Table {
  const flat = entries.map((e) => flatten(e))
  const headers: string[] = []
  const seen = new Set<string>()
  for (const f of flat.slice(0, 200)) {
    for (const k of Object.keys(f)) {
      if (!seen.has(k)) {
        seen.add(k)
        headers.push(k)
      }
    }
  }
  const records = [headers, ...flat.map((f) => headers.map((h) => f[h] ?? ''))]
  // Entry numbers are 1-based; the header row takes the 0 slot.
  return { records, lines: records.map((_, i) => i) }
}

// ---------------------------------------------------------------------------------------------
// Column detection
// ---------------------------------------------------------------------------------------------

/** "com.samsung.health.weight.start_time" -> "start time"; "Weight(kg)" -> "weight kg". */
export function headerKey(name: string): string {
  let n = name.trim().replace(/^"|"$/g, '').toLowerCase()
  const prefixed = /^com\.[a-z0-9_.]+\.([a-z0-9_]+)$/.exec(n)
  if (prefixed?.[1]) n = prefixed[1]
  // camelCase JSON keys ("fatRate") were lower-cased above; underscores, dots and brackets become spaces.
  return n.replace(/[^a-z0-9]+/g, ' ').trim()
}

const WEIGHT_EXCLUDE =
  /goal|target|ideal|\bmax\b|\bmin\b|lean|fat|muscle|bone|water|hydration|visceral|height|bmi|bmr|metabolic|protein|mass index/

/** Higher is a better weight column; 0 means "not a weight column". */
function weightScore(key: string): number {
  if (key === '') return 0
  if (WEIGHT_EXCLUDE.test(key)) return 0
  if (/^(body )?weight( (kg|kgs|lb|lbs|pounds|in kilograms|in pounds))?$/.test(key)) return 5
  if (/^(average|avg|mean|latest|last) weight/.test(key)) return 4
  if (/\bweight\b/.test(key)) return 3
  if (/^(value|kg|kgs|lb|lbs|mass)$/.test(key)) return 2
  return 0
}

const DATE_PRIORITY = [
  'date time',
  'datetime',
  'time of measurement',
  'measured at',
  'measurement date',
  'measurement time',
  'timestamp',
  'date',
  'day',
  'start time',
  'recorded at',
  'record time',
  'time',
  'created at',
  'created',
  'end time',
]

/** Lower is better; -1 means "not a date column by name". */
function dateRank(key: string): number {
  const i = DATE_PRIORITY.indexOf(key)
  if (i >= 0) return i
  if (/^date\b|\bdate$|\btimestamp\b/.test(key)) return DATE_PRIORITY.length
  return -1
}

const isTimeOnlyKey = (key: string) => key === 'time' || key === 'time of day'

function unitFromText(text: string): WeightUnit | null {
  if (/\b(lbs?|pounds?|inpounds)\b/i.test(text) || /inpounds/i.test(text)) return 'lb'
  if (/\b(kgs?|kilograms?|inkilograms)\b/i.test(text) || /inkilograms/i.test(text)) return 'kg'
  return null
}

interface Columns {
  date: number
  /** Separate clock-time column, when the date column holds only a day. */
  time: number
  weight: number
  unit: number
  offset: number
}

function findColumns(headers: string[]): Columns | null {
  const keys = headers.map(headerKey)
  let weight = -1
  let bestW = 0
  keys.forEach((k, i) => {
    const s = weightScore(k)
    if (s > bestW) {
      bestW = s
      weight = i
    }
  })
  if (weight < 0) return null

  let date = -1
  let bestD = Infinity
  keys.forEach((k, i) => {
    if (i === weight) return
    const r = dateRank(k)
    if (r >= 0 && r < bestD) {
      bestD = r
      date = i
    }
  })
  if (date < 0) return null

  const dateKey = keys[date] ?? ''
  let time = -1
  if (dateKey === 'date' || dateKey === 'day') {
    time = keys.findIndex((k, i) => i !== date && i !== weight && isTimeOnlyKey(k))
  }
  const unit = keys.findIndex((k) => /^(weight )?units?( of measure)?$/.test(k))
  const offset = keys.findIndex((k) => k === 'time offset')
  return { date, time, weight, unit, offset }
}

// ---------------------------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------------------------

/** "72.5", "72,5", "72.5 kg", "1,234.5", "1.234,5" to a number; null when it is not one. */
export function parseWeightCell(cell: string): number | null {
  let t = cell
    .replace(/[\u00a0\u202f\u2009 ]+/g, ' ')
    .trim()
    .replace(/^"|"$/g, '')
    .replace(/\s*(kgs?|lbs?|pounds?|kilograms?)\.?$/i, '')
    .trim()
  if (t === '' || !/^[\d.,]+$/.test(t)) return null
  const lastDot = t.lastIndexOf('.')
  const lastComma = t.lastIndexOf(',')
  if (lastDot >= 0 && lastComma >= 0) {
    // Both present: the later one is the decimal mark, the other groups thousands.
    t = lastComma > lastDot ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')
  } else if (lastComma >= 0) {
    // Only commas: one is a decimal mark ("72,5"); several are thousands separators.
    t = t.indexOf(',') === lastComma ? t.replace(',', '.') : t.replace(/,/g, '')
  } else if ((t.match(/\./g) ?? []).length > 1) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

// ---------------------------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------------------------

interface Clock {
  h: number
  mi: number
}

type DateCell =
  | { kind: 'ymd'; y: number; m: number; d: number; clock?: Clock }
  | { kind: 'slash'; a: number; b: number; y: number; clock?: Clock }
  /** A real instant (epoch number, or a string with an explicit offset): shown in local time. */
  | { kind: 'instant'; ms: number }

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
}

const CLOCK = String.raw`(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?\s*([AaPp][Mm])?`
const ZONE = String.raw`\s*(Z|UTC|GMT)?([+-]\d{2}(?::?\d{2})?)?`
const RE_ISO = new RegExp(
  String.raw`^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s]+${CLOCK}${ZONE})?$`,
)
const RE_SLASH = new RegExp(
  String.raw`^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4}|\d{2})(?:[,T\s]+${CLOCK}${ZONE})?$`,
)
const RE_DMON = new RegExp(
  String.raw`^(\d{1,2})[\s\-]([A-Za-z]{3,9})\.?,?[\s\-]+(\d{4})(?:[,T\s]+${CLOCK}${ZONE})?$`,
)
const RE_MONDY = new RegExp(
  String.raw`^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})(?:[,T\s]+${CLOCK}${ZONE})?$`,
)
const RE_EPOCH = /^\d{9,13}$/

function clockOf(h?: string, mi?: string, ampm?: string): Clock | undefined {
  if (h === undefined || mi === undefined) return undefined
  let hh = Number(h)
  if (ampm) {
    const pm = ampm.toLowerCase() === 'pm'
    if (hh < 1 || hh > 12) return undefined
    hh = (hh % 12) + (pm ? 12 : 0)
  }
  const mm = Number(mi)
  if (hh > 23 || mm > 59) return undefined
  return { h: hh, mi: mm }
}

/** Offset in minutes from "Z", "+05:30", "-0800", "UTC+0530"; null when there is none. */
function zoneMinutes(zone?: string, offset?: string): number | null {
  if (offset) {
    const m = /^([+-])(\d{2}):?(\d{2})?$/.exec(offset)
    if (m) return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0))
  }
  return zone ? 0 : null
}

function parseDateCell(raw: string): DateCell | null {
  const s = raw
    .replace(/[\u00a0\u202f]/g, ' ')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim()
  if (s === '') return null

  if (RE_EPOCH.test(s)) {
    const n = Number(s)
    const ms = s.length >= 12 ? n : n * 1000
    return { kind: 'instant', ms }
  }

  let m = RE_ISO.exec(s)
  if (m) {
    const [, y, mo, d, h, mi, , ap, zone, off] = m
    const clock = clockOf(h, mi, ap)
    const zm = clock ? zoneMinutes(zone, off) : null
    if (clock && zm !== null) {
      return {
        kind: 'instant',
        ms: Date.UTC(Number(y), Number(mo) - 1, Number(d), clock.h, clock.mi) - zm * 60_000,
      }
    }
    return { kind: 'ymd', y: Number(y), m: Number(mo), d: Number(d), ...(clock ? { clock } : {}) }
  }

  m = RE_SLASH.exec(s)
  if (m) {
    const [, a, b, yy, h, mi, , ap] = m
    const year = yy && yy.length === 2 ? (Number(yy) <= 69 ? 2000 : 1900) + Number(yy) : Number(yy)
    const clock = clockOf(h, mi, ap)
    return { kind: 'slash', a: Number(a), b: Number(b), y: year, ...(clock ? { clock } : {}) }
  }

  m = RE_DMON.exec(s)
  if (m) {
    const mon = MONTHS[(m[2] ?? '').slice(0, 3).toLowerCase()]
    if (!mon) return null
    const clock = clockOf(m[4], m[5], m[7])
    return { kind: 'ymd', y: Number(m[3]), m: mon, d: Number(m[1]), ...(clock ? { clock } : {}) }
  }

  m = RE_MONDY.exec(s)
  if (m) {
    const mon = MONTHS[(m[1] ?? '').slice(0, 3).toLowerCase()]
    if (!mon) return null
    const clock = clockOf(m[4], m[5], m[7])
    return { kind: 'ymd', y: Number(m[3]), m: mon, d: Number(m[2]), ...(clock ? { clock } : {}) }
  }
  return null
}

/** Real calendar date? (Rejects 31 Feb, month 13, and years outside 1990..2100.) */
function validYmd(y: number, m: number, d: number): boolean {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1) return false
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}

const pad = (n: number) => String(n).padStart(2, '0')
const keyOf = (y: number, m: number, d: number): DateKey => `${y}-${pad(m)}-${pad(d)}`
const clockText = (c?: Clock) => (c ? `${pad(c.h)}:${pad(c.mi)}` : undefined)

/** Parses "07:41", "7:41:12 PM" from a separate time column. */
function parseClockCell(raw: string): Clock | undefined {
  const m = new RegExp(`^${CLOCK}$`).exec(raw.trim())
  return m ? clockOf(m[1], m[2], m[4]) : undefined
}

/** Samsung writes UTC start times plus a separate "UTC+0530" offset column. Minutes, or null. */
function offsetColumnMinutes(raw: string): number | null {
  const m = /^(?:UTC|GMT)?\s*([+-])(\d{2}):?(\d{2})$/i.exec(raw.trim())
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : null
}

interface Resolved {
  date: DateKey
  time?: string
}

function fromInstant(ms: number): Resolved | null {
  const d = new Date(ms)
  if (Number.isNaN(d.getTime())) return null
  const date = toKey(d)
  return { date, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }
}

/** Applies a fixed offset (from the file) to a naive UTC wall-clock time. */
function shiftNaive(cell: DateCell, minutes: number): DateCell {
  if (cell.kind !== 'ymd' || !cell.clock) return cell
  const ms = Date.UTC(cell.y, cell.m - 1, cell.d, cell.clock.h, cell.clock.mi) + minutes * 60_000
  const d = new Date(ms)
  return {
    kind: 'ymd',
    y: d.getUTCFullYear(),
    m: d.getUTCMonth() + 1,
    d: d.getUTCDate(),
    clock: { h: d.getUTCHours(), mi: d.getUTCMinutes() },
  }
}

function resolve(cell: DateCell, order: DateOrder): Resolved | null {
  if (cell.kind === 'instant') return fromInstant(cell.ms)
  let y: number
  let m: number
  let d: number
  if (cell.kind === 'ymd') {
    ;({ y, m, d } = cell)
  } else {
    y = cell.y
    m = order === 'dmy' ? cell.b : cell.a
    d = order === 'dmy' ? cell.a : cell.b
  }
  if (!validYmd(y, m, d)) return null
  const time = clockText(cell.clock)
  return { date: keyOf(y, m, d), ...(time ? { time } : {}) }
}

// ---------------------------------------------------------------------------------------------
// Format sniffing (informational)
// ---------------------------------------------------------------------------------------------

function detectFormat(rawHeaders: string[], isJson: boolean, titleLine: string | null): string {
  const keys = rawHeaders.map(headerKey)
  const has = (k: string) => keys.includes(k)
  if (rawHeaders.some((h) => h.toLowerCase().startsWith('com.samsung.health')))
    return 'Samsung Health'
  if (has('time of measurement')) return 'Renpho'
  if (keys.some((k) => k.startsWith('fat mass')) && has('date')) return 'Withings'
  if (keys.some((k) => k.startsWith('average weight'))) return 'Google Fit'
  if (has('fatrate') || has('fat rate') || has('body water rate') || has('visceral fat')) {
    return 'Mi Fit / Zepp'
  }
  if (isJson && (has('logid') || (has('date') && has('time') && has('bmi')))) return 'Fitbit'
  if (titleLine?.trim().toLowerCase() === 'body') return 'Fitbit'
  if (keys.some((k) => /^weight (in )?(kilograms|pounds)$/.test(k)) || has('weight kg')) {
    return isJson ? 'Health Connect' : 'Health Connect / Google Fit'
  }
  return isJson ? 'JSON' : 'CSV'
}

// ---------------------------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------------------------

const MAX_HEADER_SCAN = 10
const SKIP_EXAMPLES = 5

function findHeader(
  records: string[][],
): { index: number; columns: Columns } | { index: -1; columns: null } {
  const limit = Math.min(records.length, MAX_HEADER_SCAN)
  for (let i = 0; i < limit; i++) {
    const cols = findColumns(records[i] ?? [])
    if (cols) return { index: i, columns: cols }
  }
  return { index: -1, columns: null }
}

/** A file with no header at all: first cell a date, second a number. */
function headerless(records: string[][]): boolean {
  const first = records[0]
  return (
    !!first &&
    first.length >= 2 &&
    parseDateCell(first[0] ?? '') !== null &&
    parseWeightCell(first[1] ?? '') !== null
  )
}

export function parseWeightFile(input: string, opts: ParseOptions = {}): ParseOutcome {
  const text = input.replace(/^\uFEFF/, '')
  if (text.trim() === '') return { ok: false, message: 'That file is empty.' }
  const today = opts.today ?? todayKey()

  // 1. Table of cells, from JSON or CSV.
  let table: Table
  let isJson = false
  const head = text.trimStart()[0]
  if (head === '[' || head === '{') {
    let json: Json
    try {
      json = JSON.parse(text)
    } catch {
      return { ok: false, message: "That file isn't valid JSON." }
    }
    const entries = findEntries(json)
    if (!entries) return { ok: false, message: 'No weight entries found in that JSON file.' }
    table = jsonToTable(entries)
    isJson = true
  } else {
    table = parseCsv(text, detectDelimiter(text))
  }

  // 2. Header row and columns.
  let headerIndex: number
  let cols: Columns
  let headers: string[]
  const found = findHeader(table.records)
  if (found.columns) {
    headerIndex = found.index
    cols = found.columns
    headers = table.records[headerIndex] ?? []
  } else if (headerless(table.records)) {
    headerIndex = -1
    cols = { date: 0, time: -1, weight: 1, unit: -1, offset: -1 }
    headers = []
  } else {
    return {
      ok: false,
      message:
        "Couldn't find a date column and a weight column. The file needs headers such as Date and Weight (kg).",
    }
  }
  const titleLine = headerIndex > 0 ? (table.records[0]?.[0] ?? null) : null
  const format = detectFormat(headers, isJson, titleLine)

  const dataRecords: { cells: string[]; line: number }[] = []
  for (let i = headerIndex + 1; i < table.records.length; i++) {
    const cells = table.records[i] ?? []
    // A title line above the header (Fitbit's "Body") means more titled tables may follow: stop at the next title.
    if (titleLine !== null && cells.filter((c) => c.trim() !== '').length === 1) break
    dataRecords.push({ cells, line: table.lines[i] ?? i + 1 })
  }

  // 3. Per-row cells.
  const dateKeyName = headerKey(headers[cols.date] ?? '')
  // Samsung stores UTC start times with a separate offset; other apps already write local time.
  const useOffset = cols.offset >= 0 && /^(start|create|update|end) time$/.test(dateKeyName)
  interface Pending {
    line: number
    cell: DateCell | null
    dateBlank: boolean
    value: number | null
    valueBlank: boolean
    rowUnit: WeightUnit | null
  }
  const pending: Pending[] = []
  for (const { cells, line } of dataRecords) {
    if (cells.every((c) => c.trim() === '')) continue
    const rawDate = cells[cols.date] ?? ''
    let cell = parseDateCell(rawDate)
    if (cell && useOffset) {
      const off = offsetColumnMinutes(cells[cols.offset] ?? '')
      if (off !== null) cell = shiftNaive(cell, off)
    }
    if (cell && cols.time >= 0 && cell.kind !== 'instant' && !cell.clock) {
      const clock = parseClockCell(cells[cols.time] ?? '')
      if (clock) cell = { ...cell, clock }
    }
    const rawWeight = cells[cols.weight] ?? ''
    const unitCell = cols.unit >= 0 ? (cells[cols.unit] ?? '') : ''
    pending.push({
      line,
      cell,
      dateBlank: rawDate.trim() === '',
      value: parseWeightCell(rawWeight),
      valueBlank: rawWeight.trim() === '',
      rowUnit: unitCell ? unitFromText(unitCell) : null,
    })
  }

  // 4. Date order for day/month/year dates.
  const slashRows = pending.filter((p) => p.cell?.kind === 'slash')
  const isOk = (cell: DateCell, order: DateOrder): boolean => {
    const r = resolve(cell, order)
    return r !== null && r.date <= today
  }
  let dateOrder: DateOrder | null = null
  let datesAmbiguous = false
  if (slashRows.length > 0) {
    const bad = (order: DateOrder) => slashRows.filter((p) => p.cell && !isOk(p.cell, order)).length
    const distinguishes = slashRows.some(
      (p) => p.cell?.kind === 'slash' && p.cell.a <= 12 && p.cell.b <= 12 && p.cell.a !== p.cell.b,
    )
    if (opts.dateOrder) dateOrder = opts.dateOrder
    else {
      const dmyBad = bad('dmy')
      const mdyBad = bad('mdy')
      if (dmyBad === 0 && mdyBad > 0) dateOrder = 'dmy'
      else if (mdyBad === 0 && dmyBad > 0) dateOrder = 'mdy'
      else if (dmyBad === 0 && mdyBad === 0) {
        // Fitbit's export is month first; elsewhere day first is the safer guess.
        dateOrder = format === 'Fitbit' ? 'mdy' : 'dmy'
        datesAmbiguous = distinguishes && format !== 'Fitbit'
      } else {
        dateOrder = mdyBad < dmyBad ? 'mdy' : 'dmy'
        datesAmbiguous = mdyBad === dmyBad
      }
    }
  }
  const order: DateOrder = dateOrder ?? 'dmy'

  // 5. Unit.
  const headerUnit = unitFromText(headers[cols.weight] ?? '')
  const columnUnits = pending.map((p) => p.rowUnit).filter((u): u is WeightUnit => u !== null)
  const lbCount = columnUnits.filter((u) => u === 'lb').length
  let unit: WeightUnit
  let unitSource: UnitSource
  if (opts.unit) {
    unit = opts.unit
    unitSource = 'override'
  } else if (headerUnit) {
    unit = headerUnit
    unitSource = 'header'
  } else if (columnUnits.length > 0) {
    unit = lbCount > columnUnits.length / 2 ? 'lb' : 'kg'
    unitSource = 'column'
  } else if (format === 'Samsung Health' || format === 'Mi Fit / Zepp' || format === 'Renpho') {
    unit = 'kg'
    unitSource = 'format'
  } else {
    // Nothing in the file says which unit: use the viewer's own, never a guess from the numbers.
    unit = opts.defaultUnit ?? 'kg'
    unitSource = 'assumed'
  }
  const unitUncertain = unitSource === 'assumed'

  // 6. Rows.
  const rows: ImportRow[] = []
  const skippedMap = new Map<string, SkippedGroup>()
  const skip = (reason: string, line: number) => {
    const g = skippedMap.get(reason) ?? { reason, count: 0, lines: [] }
    g.count++
    if (g.lines.length < SKIP_EXAMPLES) g.lines.push(line)
    skippedMap.set(reason, g)
  }
  for (const p of pending) {
    if (p.valueBlank) {
      skip('No weight recorded', p.line)
      continue
    }
    if (p.value === null) {
      skip('Weight is not a number', p.line)
      continue
    }
    if (p.dateBlank) {
      skip('No date', p.line)
      continue
    }
    if (!p.cell) {
      skip('Date not recognised', p.line)
      continue
    }
    const when = resolve(p.cell, order)
    if (!when) {
      skip('Date not valid', p.line)
      continue
    }
    if (when.date > today) {
      skip('Date is in the future', p.line)
      continue
    }
    const rowUnit = opts.unit ? opts.unit : (p.rowUnit ?? unit)
    const kg = toKg(p.value, rowUnit)
    if (kg < MIN_PLAUSIBLE_KG || kg > MAX_PLAUSIBLE_KG) {
      skip('Weight out of range', p.line)
      continue
    }
    rows.push({
      date: when.date,
      ...(when.time ? { time: when.time } : {}),
      weightKg: kg,
      line: p.line,
    })
  }
  rows.sort(
    (a, b) =>
      (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) ||
      (a.time ?? '').localeCompare(b.time ?? '') ||
      a.line - b.line,
  )
  const skipped = [...skippedMap.values()].sort((a, b) => b.count - a.count)
  const first = rows[0]
  const last = rows[rows.length - 1]
  return {
    ok: true,
    format,
    unit,
    unitSource,
    unitUncertain,
    dateOrder,
    datesAmbiguous,
    rows,
    skipped,
    skippedCount: skipped.reduce((n, g) => n + g.count, 0),
    totalRows: pending.length,
    dateRange: first && last ? { from: first.date, to: last.date } : null,
  }
}

// ---------------------------------------------------------------------------------------------
// De-duplication
// ---------------------------------------------------------------------------------------------

/** Same day and the same weight to 0.1 kg count as the same weigh-in. */
export const dedupeKey = (date: DateKey, kg: number): string => `${date}|${Math.round(kg * 10)}`

export interface ImportPlan {
  toAdd: ImportRow[]
  /** Rows dropped because the same day and weight already exist, or repeat within the file. */
  duplicates: number
}

export function planImport(
  rows: readonly ImportRow[],
  existing: readonly Pick<WeightLog, 'date' | 'weightKg' | 'deletedAt'>[],
): ImportPlan {
  const seen = new Set<string>()
  for (const e of existing) if (e.deletedAt === null) seen.add(dedupeKey(e.date, e.weightKg))
  const toAdd: ImportRow[] = []
  let duplicates = 0
  for (const r of rows) {
    const k = dedupeKey(r.date, r.weightKg)
    if (seen.has(k)) duplicates++
    else {
      seen.add(k)
      toAdd.push(r)
    }
  }
  return { toAdd, duplicates }
}

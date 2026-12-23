import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, tableOf } from '@/core/db'
import { create, remove, upsertForDate } from '@/core/repo'
import { getSettings, setSettings } from '@/core/settings'
import { syncBus } from '@/core/syncBus'
import {
  MAX_IMPORT_BYTES,
  applyImport,
  buildExport,
  parseImport,
  tableToCsv,
  wipeLocalData,
} from './dataTransfer'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

async function seed() {
  const habit = await create('habits', {
    name: 'Read',
    icon: 'BookOpen',
    color: 'teal',
    schedule: { kind: 'weekly', timesPerWeek: 3 },
    archived: false,
    order: 1,
  })
  await create('habitLogs', { habitId: habit.id, date: '2026-02-03', done: true })
  await upsertForDate('moodLogs', '2026-02-03', {
    date: '2026-02-03',
    mood: 4,
    energy: 3,
    tags: ['calm', 'outdoors'],
    note: 'Good "walk", then tea',
  })
  await upsertForDate('sleepLogs', '2026-02-03', {
    date: '2026-02-03',
    bedTime: '23:00',
    wakeTime: '06:30',
    hours: 7.5,
    quality: 4,
  })
  await upsertForDate('waterLogs', '2026-02-03', { date: '2026-02-03', glasses: 6 })
  await create('workouts', { date: '2026-02-03', type: 'Run', minutes: 30, intensity: 2 })
  await create('expenses', {
    date: '2026-02-03',
    amount: 125050,
    category: 'Food',
    note: '=SUM(A1)',
  })
  await create('budgets', { category: 'Food', monthlyLimit: 500000 })
  await create('incomes', { date: '2026-02-03', amount: 7500000, source: 'Salary', note: 'Feb' })
  await create('tasks', { title: 'Call mum', dueDate: null, priority: 2, doneAt: null })
  await upsertForDate('journal', '2026-02-03', { date: '2026-02-03', body: '# Today\nFine.' })
  const gone = await create('tasks', {
    title: 'Old',
    dueDate: '2026-01-01',
    priority: 1,
    doneAt: 5,
  })
  await remove('tasks', gone.id)
  await setSettings({ name: 'Asha', accent: 'violet', waterGoal: 10, theme: 'dark' })
}

describe('export', () => {
  it('has the documented envelope and leaves local bookkeeping out', async () => {
    await seed()
    const file = await buildExport(new Date('2026-02-04T10:00:00Z'))
    expect(file).toMatchObject({
      app: 'daily-tracker',
      version: 1,
      exportedAt: '2026-02-04T10:00:00.000Z',
      settings: { name: 'Asha', accent: 'violet', waterGoal: 10 },
    })
    expect(Object.keys(file.tables).sort()).toEqual(
      [
        'badHabitLogs',
        'badHabits',
        'budgets',
        'expenses',
        'focusSessions',
        'medLogs',
        'medications',
        'pauses',
        'recurringExpenses',
        'incomes',
        'naps',
        'stepLogs',
        'habitLogs',
        'habits',
        'journal',
        'moodLogs',
        'periodLogs',
        'sleepLogs',
        'tasks',
        'waterLogs',
        'weightLogs',
        'workouts',
      ].sort(),
    )
    expect(file.settings).not.toHaveProperty('lastPulledAt')
    expect(file.settings).not.toHaveProperty('healthConnect')
    const row = file.tables.habits[0]
    expect(row).not.toHaveProperty('dirty')
    expect(row).not.toHaveProperty('userId')
    // Soft-deleted rows travel too, so a deletion survives a restore.
    expect(file.tables.tasks.some((t) => t.deletedAt !== null)).toBe(true)
  })

  it('exports naps and restores them on import', async () => {
    await create('naps', { date: '2026-02-03', minutes: 40 })
    const file = await buildExport()
    await wipeLocalData()
    const parsed = parseImport(JSON.stringify(file))
    if (!parsed.ok) throw new Error(parsed.message)
    await applyImport(parsed.file)
    expect(await db.naps.toArray()).toMatchObject([{ date: '2026-02-03', minutes: 40 }])
  })

  it('exports incomes and restores them on import', async () => {
    await seed()
    const file = await buildExport()
    expect(file.tables.incomes).toHaveLength(1)
    expect(file.tables.incomes[0]).toMatchObject({ amount: 7500000, source: 'Salary', note: 'Feb' })
    await wipeLocalData()
    expect(await db.incomes.count()).toBe(0)
    const parsed = parseImport(JSON.stringify(file))
    if (!parsed.ok) throw new Error(parsed.message)
    await applyImport(parsed.file)
    expect(await db.incomes.toArray()).toMatchObject([{ amount: 7500000, source: 'Salary' }])
  })

  it('round-trips: export, wipe everything, import gives back identical data', async () => {
    await seed()
    const before = await buildExport(new Date('2026-02-04T10:00:00Z'))
    await wipeLocalData()
    expect(await db.habits.count()).toBe(0)

    const parsed = parseImport(JSON.stringify(before))
    if (!parsed.ok) throw new Error(parsed.message)
    await applyImport(parsed.file)

    const after = await buildExport(new Date('2026-02-04T10:00:00Z'))
    expect(after).toEqual(before)
  })
})

describe('parseImport', () => {
  const valid = async () => JSON.parse(JSON.stringify(await buildExport()))

  it('rejects text that is not JSON with a readable message', () => {
    const r = parseImport('{ nope')
    expect(r).toEqual({ ok: false, message: expect.stringMatching(/isn.t valid JSON/i) })
  })

  it('rejects JSON that is not a Daily Tracker export', () => {
    const r = parseImport(JSON.stringify({ hello: 'world' }))
    expect(r.ok).toBe(false)
    expect(!r.ok && r.message).toMatch(/Daily Tracker export/)
  })

  it('rejects an export from a newer version', async () => {
    const f = await valid()
    f.version = 2
    const r = parseImport(JSON.stringify(f))
    expect(!r.ok && r.message).toMatch(/newer version/i)
  })

  it('names the table, entry and field of a bad row and writes nothing', async () => {
    await seed()
    const f = await valid()
    f.tables.expenses[0].amount = 12.5
    const r = parseImport(JSON.stringify(f))
    expect(r.ok).toBe(false)
    expect(!r.ok && r.message).toMatch(/Expenses.*entry 1.*amount/i)
  })

  it('rejects ids that are not uuids (they could never sync)', async () => {
    await seed()
    const f = await valid()
    f.tables.habits[0].id = 'abc'
    const r = parseImport(JSON.stringify(f))
    expect(!r.ok && r.message).toMatch(/Habits.*entry 1.*id/i)
  })

  it('rejects an oversized file before parsing it', () => {
    const r = parseImport('{}', MAX_IMPORT_BYTES + 1)
    expect(!r.ok && r.message).toMatch(/20 MB/)
  })

  it('previews per-table counts and accepts a file with some tables missing', async () => {
    await seed()
    const f = await valid()
    delete f.tables.journal
    const r = parseImport(JSON.stringify(f))
    if (!r.ok) throw new Error(r.message)
    expect(r.counts.habits).toBe(1)
    expect(r.counts.journal).toBe(0)
    expect(r.total).toBe(Object.values(r.counts).reduce((a, b) => a + b, 0))
  })
})

describe('applyImport', () => {
  it('keeps a local row that is newer than the imported copy, and queues imports for sync', async () => {
    const row = await create('tasks', { title: 'Local', dueDate: null, priority: 1, doneAt: null })
    const file = await buildExport()
    // Same id, older timestamp, different title.
    const older = structuredClone(file)
    older.tables.tasks[0] = { ...row, updatedAt: row.updatedAt - 1000, title: 'Imported' }
    older.tables.tasks.push({
      ...row,
      id: '0190a1a0-0000-7000-8000-0000000000aa',
      title: 'Brand new',
    })
    const parsed = parseImport(JSON.stringify(older))
    if (!parsed.ok) throw new Error(parsed.message)

    const notify = vi.spyOn(syncBus, 'notify')
    const result = await applyImport(parsed.file)

    expect(result).toEqual({ added: 1, updated: 0, kept: 1 })
    expect((await tableOf('tasks').get(row.id))?.title).toBe('Local')
    const added = await tableOf('tasks').get('0190a1a0-0000-7000-8000-0000000000aa')
    expect(added).toMatchObject({ title: 'Brand new', dirty: 1, userId: null })
    expect(notify).toHaveBeenCalled()
  })

  it('applies a newer imported row over the local one', async () => {
    const row = await create('tasks', { title: 'Local', dueDate: null, priority: 1, doneAt: null })
    const file = await buildExport()
    file.tables.tasks[0] = { ...row, updatedAt: row.updatedAt + 5000, title: 'Newer' }
    const parsed = parseImport(JSON.stringify(file))
    if (!parsed.ok) throw new Error(parsed.message)
    expect(await applyImport(parsed.file)).toMatchObject({ updated: 1, kept: 0 })
    expect((await tableOf('tasks').get(row.id))?.title).toBe('Newer')
  })

  it('keeps one live steps row when restoring another backup for the same day', async () => {
    const date = '2026-02-03'
    const row = await create('stepLogs', { date, steps: 120, source: 'phone-sensor' })
    const file = await buildExport()
    file.tables.stepLogs[0] = {
      ...row,
      id: '0190a1a0-0000-7000-8000-0000000000aa',
      updatedAt: row.updatedAt + 1,
      source: 'health-connect',
      steps: 160,
      phoneSensorSteps: 120,
    }
    const parsed = parseImport(JSON.stringify(file))
    if (!parsed.ok) throw new Error(parsed.message)
    await applyImport(parsed.file)
    expect((await db.stepLogs.toArray()).filter((r) => r.deletedAt === null)).toMatchObject([
      { steps: 160, source: 'health-connect', phoneSensorSteps: 120 },
    ])
  })

  it('does not import the other device sync cursor', async () => {
    const file = await buildExport()
    const parsed = parseImport(
      JSON.stringify({ ...file, settings: { ...file.settings, lastPulledAt: 999 } }),
    )
    if (!parsed.ok) throw new Error(parsed.message)
    await applyImport(parsed.file)
    expect((await getSettings()).lastPulledAt).toBe(0)
  })
})

describe('tableToCsv', () => {
  it('writes a header, quotes awkward values, and skips deleted rows', async () => {
    await seed()
    const csv = await tableToCsv('moodLogs')
    const [header, line, ...rest] = csv.trim().split('\r\n')
    expect(header).toBe('id,createdAt,updatedAt,deletedAt,date,mood,energy,tags,note')
    expect(line).toContain('"[""calm"",""outdoors""]"')
    expect(line).toContain('"Good ""walk"", then tea"')
    expect(rest).toHaveLength(0)
    expect((await tableToCsv('tasks')).trim().split('\r\n')).toHaveLength(2) // header + 1 live task
  })

  it('puts the oldest day first, whenever it was logged', async () => {
    const day = (date: string) =>
      create('moodLogs', { date, mood: 4, energy: 3, tags: [], note: '' })
    await day('2026-07-03')
    await day('2026-07-01')
    await day('2026-07-02')
    const [, ...lines] = (await tableToCsv('moodLogs')).trim().split('\r\n')
    expect(lines.map((l) => /2026-07-0\d/.exec(l)?.[0])).toEqual([
      '2026-07-01',
      '2026-07-02',
      '2026-07-03',
    ])
  })

  it('defuses spreadsheet formulas in text cells', async () => {
    await seed()
    const csv = await tableToCsv('expenses')
    expect(csv).toContain("'=SUM(A1)")
    expect(csv).toContain('125050') // numbers are left alone
  })
})

describe('wipeLocalData', () => {
  it('clears every table and the stored settings', async () => {
    await seed()
    await wipeLocalData()
    for (const t of db.tables) expect(await t.count()).toBe(0)
    expect((await getSettings()).name).toBe('')
  })

  it('also clears the focus timer, weather cache and app-lock hint from localStorage', async () => {
    for (const k of ['daily.focus.timer.v1', 'dt.weather.v1', 'dt.applock.v1']) {
      localStorage.setItem(k, 'x')
    }
    await wipeLocalData()
    for (const k of ['daily.focus.timer.v1', 'dt.weather.v1', 'dt.applock.v1']) {
      expect(localStorage.getItem(k)).toBeNull()
    }
  })
})

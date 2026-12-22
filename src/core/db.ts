import Dexie, { type Table } from 'dexie'
import type { RowMap, TableName } from './types'

export interface MetaRow {
  key: string
  value: unknown
}

type Tables = { [T in TableName]: Table<RowMap[T], string> }

export class TrackerDB extends Dexie implements Tables {
  habits!: Table<RowMap['habits'], string>
  habitLogs!: Table<RowMap['habitLogs'], string>
  moodLogs!: Table<RowMap['moodLogs'], string>
  sleepLogs!: Table<RowMap['sleepLogs'], string>
  waterLogs!: Table<RowMap['waterLogs'], string>
  workouts!: Table<RowMap['workouts'], string>
  expenses!: Table<RowMap['expenses'], string>
  budgets!: Table<RowMap['budgets'], string>
  tasks!: Table<RowMap['tasks'], string>
  journal!: Table<RowMap['journal'], string>
  weightLogs!: Table<RowMap['weightLogs'], string>
  periodLogs!: Table<RowMap['periodLogs'], string>
  badHabits!: Table<RowMap['badHabits'], string>
  badHabitLogs!: Table<RowMap['badHabitLogs'], string>
  pauses!: Table<RowMap['pauses'], string>
  stepLogs!: Table<RowMap['stepLogs'], string>
  medications!: Table<RowMap['medications'], string>
  medLogs!: Table<RowMap['medLogs'], string>
  focusSessions!: Table<RowMap['focusSessions'], string>
  recurringExpenses!: Table<RowMap['recurringExpenses'], string>
  incomes!: Table<RowMap['incomes'], string>
  naps!: Table<RowMap['naps'], string>
  meta!: Table<MetaRow, string>

  constructor() {
    super('daily-tracker')
    const base = 'id, updatedAt, dirty, deletedAt'
    // One-row-per-day rules (moodLogs, sleepLogs, waterLogs, journal) are enforced in repo.ts.
    this.version(1).stores({
      habits: base,
      habitLogs: `${base}, date, [habitId+date]`,
      moodLogs: `${base}, date`,
      sleepLogs: `${base}, date`,
      waterLogs: `${base}, date`,
      workouts: `${base}, date`,
      expenses: `${base}, date`,
      budgets: base,
      tasks: base,
      journal: `${base}, date`,
      meta: 'key',
    })
    // v2 adds weightLogs (several rows per day are allowed, unlike the daily tables). Dexie creates the
    // new store on upgrade and leaves every other table and row untouched, so no upgrade function is needed.
    this.version(2).stores({ weightLogs: `${base}, date` })
    // v3 adds periodLogs (one row per logged day, enforced in repo.ts like the other daily tables).
    this.version(3).stores({ periodLogs: `${base}, date` })
    // v4 adds badHabits and badHabitLogs (one live log per habit and day, kept by badHabits.data.ts like habitLogs).
    this.version(4).stores({
      badHabits: base,
      badHabitLogs: `${base}, date, badHabitId, [badHabitId+date]`,
    })
    // v5 adds pauses, stepLogs (one row per day, enforced in repo.ts), medications, medLogs (one live row per
    // medication, date and slot, kept by feature code), focusSessions and recurringExpenses. expenses is
    // re-declared only to index recurringId; Dexie keeps its rows.
    this.version(5).stores({
      expenses: `${base}, date, recurringId`,
      pauses: base,
      stepLogs: `${base}, date`,
      medications: base,
      medLogs: `${base}, date, medicationId, [medicationId+date]`,
      focusSessions: `${base}, date, taskId`,
      recurringExpenses: base,
    })
    // v6 adds incomes: money credited, kept apart from expenses so no spending total can ever count it.
    this.version(6).stores({ incomes: `${base}, date` })
    // v7 adds naps (several rows per day are allowed), kept apart from sleepLogs, which hold one night per day.
    this.version(7).stores({ naps: `${base}, date` })
  }
}

export const db = new TrackerDB()

/** Typed access to a synced table by name. */
export function tableOf<T extends TableName>(name: T): Table<RowMap[T], string> {
  // Dexie's `table()` is untyped; the cast is safe because Tables above ties each name to its row type.
  return db.table(name) as unknown as Table<RowMap[T], string>
}

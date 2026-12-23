import { z } from 'zod'
import {
  CYCLE_SYMPTOMS,
  FLOW_LEVELS,
  type HealthConnectSettings,
  type NewRow,
  type Reminder,
  type RowOf,
  type Settings,
  type WeatherLocation,
  type TableName,
} from './types'

// The app ships under a CSP without 'unsafe-eval'. Zod's JIT probes `Function('')` to see whether eval is
// allowed, which the browser reports as a violation; turning JIT off skips the probe. Our schemas are
// small, so the speed difference is not measurable.
z.config({ jitless: true })

export const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')
  .refine((k) => {
    const [y, m, d] = k.split('-').map(Number)
    const dt = new Date(y ?? 0, (m ?? 0) - 1, d ?? 0)
    return dt.getFullYear() === y && dt.getMonth() === (m ?? 0) - 1 && dt.getDate() === d
  }, 'Not a real calendar date')

export const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:mm')

const scale5 = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)])
const scale3 = z.union([z.literal(1), z.literal(2), z.literal(3)])

export const categoryColorSchema = z.enum([
  'teal',
  'amber',
  'rose',
  'sky',
  'lime',
  'violet',
  'slate',
  'orange',
  'emerald',
  'cyan',
  'indigo',
  'fuchsia',
  'pink',
  'red',
  'yellow',
  'stone',
])

const isUnique = (a: readonly number[]) => new Set(a).size === a.length
const isStrictlyAscending = (a: readonly string[]) =>
  a.every((v, i) => i === 0 || (a[i - 1] ?? '') < v)

const nonEmpty = z.string().trim().min(1)
const minor = z.number().int()
// Mirrors the CHECK constraints in supabase/migrations/0001_init.sql: keep the two in step, or one
// row Postgres refuses will block every later push.
const note = z.string().max(5000)
const smallInt = z.number().int().max(1_000_000)
const epochMs = z.number().int()
const monthKeySchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Expected YYYY-MM')

// ---- New-row input schemas (what callers supply to create/update) ----
export const newRowSchemas = {
  habits: z.object({
    name: nonEmpty.max(80),
    icon: nonEmpty.max(64),
    color: categoryColorSchema,
    schedule: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('daily') }),
      z.object({ kind: z.literal('weekly'), timesPerWeek: z.number().int().min(1).max(7) }),
    ]),
    archived: z.boolean(),
    order: z.number(),
    target: z.number().int().min(2).max(100_000).optional(),
    unit: nonEmpty.max(24).optional(),
    restDays: z
      .array(z.number().int().min(0).max(6))
      .max(7)
      .refine(isUnique, 'Duplicate weekday')
      .optional(),
    reminderTime: timeSchema.optional(),
  }),
  habitLogs: z.object({
    habitId: z.uuid(),
    date: dateKeySchema,
    done: z.boolean(),
    count: z.number().int().min(0).max(1_000_000).optional(),
    skipped: z.boolean().optional(),
  }),
  moodLogs: z.object({
    date: dateKeySchema,
    mood: scale5,
    energy: scale5,
    tags: z.array(z.string()),
    note: note.optional(),
  }),
  sleepLogs: z.object({
    date: dateKeySchema,
    bedTime: timeSchema,
    wakeTime: timeSchema,
    hours: z.number().min(0).max(24),
    quality: scale5,
    source: z.enum(['manual', 'health-connect']).optional(),
  }),
  waterLogs: z.object({ date: dateKeySchema, glasses: smallInt.min(0) }),
  workouts: z.object({
    date: dateKeySchema,
    type: nonEmpty.max(80),
    minutes: smallInt.min(1),
    intensity: scale3,
    note: note.optional(),
  }),
  expenses: z.object({
    date: dateKeySchema,
    amount: minor.min(0),
    category: nonEmpty.max(80),
    note: note.optional(),
    recurringId: z.uuid().optional(),
  }),
  budgets: z.object({ category: nonEmpty.max(80), monthlyLimit: minor.min(0) }),
  tasks: z.object({
    title: nonEmpty.max(200),
    dueDate: dateKeySchema.nullable(),
    priority: scale3,
    doneAt: epochMs.nullable(),
  }),
  journal: z.object({
    date: dateKeySchema,
    body: z.string().max(200_000),
    prompt: z.string().max(1000).optional(),
  }),
  weightLogs: z.object({
    date: dateKeySchema,
    time: timeSchema.optional(),
    weightKg: z.number().min(1).max(1000),
    note: note.optional(),
    source: z.enum(['manual', 'import', 'health-connect']).optional(),
  }),
  periodLogs: z.object({
    date: dateKeySchema,
    flow: z.enum(FLOW_LEVELS),
    symptoms: z.array(z.enum(CYCLE_SYMPTOMS)).max(CYCLE_SYMPTOMS.length),
    note: note.optional(),
  }),
  badHabits: z.object({
    name: nonEmpty.max(80),
    note: note.optional(),
    archived: z.boolean(),
    order: z.number(),
  }),
  badHabitLogs: z.object({ badHabitId: z.uuid(), date: dateKeySchema, clean: z.boolean() }),
  pauses: z.object({ from: dateKeySchema, until: dateKeySchema.nullable(), note: note.optional() }),
  stepLogs: z.object({
    date: dateKeySchema,
    steps: z.number().int().min(0).max(200_000),
    source: z.enum(['manual', 'health-connect', 'phone-sensor']),
    phoneSensorSteps: z.number().int().min(0).max(200_000).optional(),
  }),
  medications: z.object({
    name: nonEmpty.max(80),
    dose: z.string().max(40).optional(),
    times: z
      .array(timeSchema)
      .min(1)
      .max(6)
      .refine(isStrictlyAscending, 'Times must be sorted and unique'),
    archived: z.boolean(),
    order: z.number(),
    note: note.optional(),
  }),
  medLogs: z.object({
    medicationId: z.uuid(),
    date: dateKeySchema,
    slot: z.number().int().min(0).max(5),
    taken: z.boolean(),
  }),
  focusSessions: z.object({
    date: dateKeySchema,
    startedAt: epochMs.min(0),
    minutes: z.number().int().min(1).max(600),
    taskId: z.uuid().nullable(),
    label: z.string().max(80).optional(),
  }),
  recurringExpenses: z.object({
    amount: minor.min(1),
    category: nonEmpty.max(80),
    note: note.optional(),
    dayOfMonth: z.number().int().min(1).max(31),
    startMonth: monthKeySchema,
    active: z.boolean(),
  }),
  incomes: z.object({
    date: dateKeySchema,
    amount: minor.min(1),
    source: nonEmpty.max(80),
    note: note.optional(),
  }),
  naps: z.object({ date: dateKeySchema, minutes: z.number().int().min(1).max(720) }),
} satisfies { [T in TableName]: z.ZodType<NewRow<T>> }

// ---- Full row schemas (use on imports and rows pulled from the server) ----
const baseRowSchema = z.object({
  id: z.guid(),
  userId: z.string().nullable(),
  createdAt: epochMs,
  updatedAt: epochMs,
  deletedAt: epochMs.nullable(),
  dirty: z.union([z.literal(0), z.literal(1)]),
})

export const rowSchemas = {
  habits: baseRowSchema.extend(newRowSchemas.habits.shape),
  habitLogs: baseRowSchema.extend(newRowSchemas.habitLogs.shape),
  moodLogs: baseRowSchema.extend(newRowSchemas.moodLogs.shape),
  sleepLogs: baseRowSchema.extend(newRowSchemas.sleepLogs.shape),
  waterLogs: baseRowSchema.extend(newRowSchemas.waterLogs.shape),
  workouts: baseRowSchema.extend(newRowSchemas.workouts.shape),
  expenses: baseRowSchema.extend(newRowSchemas.expenses.shape),
  budgets: baseRowSchema.extend(newRowSchemas.budgets.shape),
  tasks: baseRowSchema.extend(newRowSchemas.tasks.shape),
  journal: baseRowSchema.extend(newRowSchemas.journal.shape),
  weightLogs: baseRowSchema.extend(newRowSchemas.weightLogs.shape),
  periodLogs: baseRowSchema.extend(newRowSchemas.periodLogs.shape),
  badHabits: baseRowSchema.extend(newRowSchemas.badHabits.shape),
  badHabitLogs: baseRowSchema.extend(newRowSchemas.badHabitLogs.shape),
  pauses: baseRowSchema.extend(newRowSchemas.pauses.shape),
  stepLogs: baseRowSchema.extend(newRowSchemas.stepLogs.shape),
  medications: baseRowSchema.extend(newRowSchemas.medications.shape),
  medLogs: baseRowSchema.extend(newRowSchemas.medLogs.shape),
  focusSessions: baseRowSchema.extend(newRowSchemas.focusSessions.shape),
  recurringExpenses: baseRowSchema.extend(newRowSchemas.recurringExpenses.shape),
  incomes: baseRowSchema.extend(newRowSchemas.incomes.shape),
  naps: baseRowSchema.extend(newRowSchemas.naps.shape),
} satisfies { [T in TableName]: z.ZodType<RowOf<T>> }

// ---- Reminders (device-local, part of settings) ----
export const reminderSchema = z.object({
  id: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  label: z.string().trim().min(1).max(40),
  body: z.string().max(120),
  time: timeSchema,
  enabled: z.boolean(),
  everyMinutes: z.number().int().min(30).max(720).optional(),
  until: timeSchema.optional(),
}) satisfies z.ZodType<Reminder>

// ---- Weather location (device-local, part of settings) ----
export const weatherLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  name: z.string().trim().min(1).max(120),
}) satisfies z.ZodType<WeatherLocation>

// ---- Health Connect choices of the first Android app (device-local, part of settings) ----
export const healthConnectSchema = z.object({
  enabled: z.boolean(),
  steps: z.boolean(),
  sleep: z.boolean(),
  weight: z.boolean(),
  lastSyncAt: z.number().int().min(0).nullable(),
}) satisfies z.ZodType<HealthConnectSettings>

// ---- Settings (partial; every field optional) ----
export const appLockSchema = z.object({
  salt: z.string().min(1).max(64),
  hash: z.string().min(1).max(128),
  iterations: z.number().int().min(100_000).max(5_000_000),
  length: z.number().int().min(4).max(6),
  lockAfterMinutes: z.union([z.literal(0), z.literal(1), z.literal(5)]),
  biometric: z.boolean(),
  failed: z.number().int().min(0).max(1_000_000),
  lockedUntil: z.number().min(0),
})

export const settingsSchema = z
  .object({
    name: z.string().max(80),
    theme: z.enum(['light', 'dark', 'system']),
    accent: categoryColorSchema,
    weekStartsOn: z.union([z.literal(0), z.literal(1)]),
    waterGoal: z.number().int().min(1).max(50),
    sleepGoalHours: z.number().min(1).max(24),
    weightUnit: z.enum(['kg', 'lb']),
    goalWeightKg: z.number().min(1).max(1000).nullable(),
    lastPulledAt: z.number().min(0),
    reminders: z.array(reminderSchema).max(3),
    medicineReminders: z.boolean(),
    skipIfLogged: z.boolean(),
    onboarded: z.boolean(),
    habitsCollapsed: z.boolean(),
    todayCards: z.object({
      order: z.array(z.string().max(80)).max(100),
      hidden: z.array(z.string().max(80)).max(100),
    }),
    gender: z.enum(['female', 'male', 'nonbinary', 'unspecified']).nullable(),
    cycleTracking: z.boolean().nullable(),
    weatherLocation: weatherLocationSchema.nullable(),
    appLock: appLockSchema.nullable(),
    focus: z.object({
      minutes: z.number().int().min(1).max(180),
      breakMinutes: z.number().int().min(1).max(60),
    }),
    stepsGoal: z.number().int().min(100).max(200_000),
    healthConnect: healthConnectSchema,
  })
  .partial() satisfies z.ZodType<Partial<Settings>>

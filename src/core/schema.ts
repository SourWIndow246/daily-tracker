import { z } from 'zod'
import type { NewRow, RowOf, Settings, TableName } from './types'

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
])

const nonEmpty = z.string().trim().min(1)
const minor = z.number().int()

// ---- New-row input schemas (what callers supply to create/update) ----
export const newRowSchemas = {
  habits: z.object({
    name: nonEmpty.max(80),
    icon: nonEmpty,
    color: categoryColorSchema,
    schedule: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('daily') }),
      z.object({ kind: z.literal('weekly'), timesPerWeek: z.number().int().min(1).max(7) }),
    ]),
    archived: z.boolean(),
    order: z.number(),
  }),
  habitLogs: z.object({ habitId: nonEmpty, date: dateKeySchema, done: z.boolean() }),
  moodLogs: z.object({
    date: dateKeySchema,
    mood: scale5,
    energy: scale5,
    tags: z.array(z.string()),
    note: z.string().optional(),
  }),
  sleepLogs: z.object({
    date: dateKeySchema,
    bedTime: timeSchema,
    wakeTime: timeSchema,
    hours: z.number().min(0).max(24),
    quality: scale5,
  }),
  waterLogs: z.object({ date: dateKeySchema, glasses: z.number().int().min(0) }),
  workouts: z.object({
    date: dateKeySchema,
    type: nonEmpty,
    minutes: z.number().int().min(1),
    intensity: scale3,
    note: z.string().optional(),
  }),
  expenses: z.object({
    date: dateKeySchema,
    amount: minor.min(0),
    category: nonEmpty,
    note: z.string().optional(),
  }),
  budgets: z.object({ category: nonEmpty, monthlyLimit: minor.min(0) }),
  tasks: z.object({
    title: nonEmpty.max(200),
    dueDate: dateKeySchema.nullable(),
    priority: scale3,
    doneAt: z.number().nullable(),
  }),
  journal: z.object({ date: dateKeySchema, body: z.string(), prompt: z.string().optional() }),
} satisfies { [T in TableName]: z.ZodType<NewRow<T>> }

// ---- Full row schemas (use on imports and rows pulled from the server) ----
const baseRowSchema = z.object({
  id: nonEmpty,
  userId: z.string().nullable(),
  createdAt: z.number(),
  updatedAt: z.number(),
  deletedAt: z.number().nullable(),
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
} satisfies { [T in TableName]: z.ZodType<RowOf<T>> }

// ---- Settings (partial; every field optional) ----
export const settingsSchema = z
  .object({
    name: z.string().max(80),
    theme: z.enum(['light', 'dark', 'system']),
    accent: categoryColorSchema,
    weekStartsOn: z.union([z.literal(0), z.literal(1)]),
    waterGoal: z.number().int().min(1).max(50),
    sleepGoalHours: z.number().min(1).max(24),
    lastPulledAt: z.number().min(0),
  })
  .partial() satisfies z.ZodType<Partial<Settings>>

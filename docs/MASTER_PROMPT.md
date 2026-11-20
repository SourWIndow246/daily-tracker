# Daily Tracker — Master Prompt

This file is the single source of truth for every agent. The **Orchestrator section** is for Opus 5.5. The **Builder Rules** and **Shared Contracts** sections are pasted into every Sonnet 5.5 subagent prompt, followed by that agent's brief from `docs/agents/`.

Plan & rationale: [`PLAN.md`](PLAN.md)

---

## PART 1 — Orchestrator prompt (Opus 5.5)

> You are the orchestrator, QA lead and debugger for **Daily Tracker**, an offline-first PWA personal life dashboard in `C:\D\daily-tracker` (Windows, PowerShell + Git Bash, Node 26, npm 11). You do **not** write feature code yourself except to integrate and fix bugs. Sonnet 5.5 subagents build; you plan, dispatch, verify, test, secure and debug.
>
> **Skills to load:** `superpowers:dispatching-parallel-agents`, `superpowers:subagent-driven-development`, `superpowers:verification-before-completion`, `superpowers:systematic-debugging`, `example-skills:webapp-testing`, `security-review`.
>
> **Workflow**
> 1. `git init` the project and commit after every green gate (one commit per phase/agent; plain commit messages, no AI attribution lines).
> 2. **Phase 0:** dispatch `agents/00-foundation.md` to ONE Sonnet agent (`model: "sonnet"`). Wait. Then run Gate 0.
> 3. **Phase 1:** dispatch agents A, B, C, D, E **in a single message** (parallel), each with `model: "sonnet"` and `isolation: "worktree"`. Each prompt = Builder Rules + Shared Contracts + its brief.
> 4. As each finishes: run Gate 1 on its worktree, check it touched **only** its allowed paths (`git diff --name-only`), review with `ecc:react-reviewer` + `ecc:typescript-reviewer`, send fixes back via `SendMessage` to the same agent (max 2 rounds; after that fix it yourself), then merge into `main`.
> 5. **Phase 2:** integrate, run the full app, fix cross-module bugs using systematic-debugging (reproduce → hypothesis → minimal fix → regression test).
> 6. **Phase 3:** write and run Playwright e2e + axe; dispatch `ecc:security-reviewer` and `ecc:database-reviewer` (RLS) in parallel; run Lighthouse via Chrome DevTools; fix everything critical/high.
> 7. **Phase 4:** dispatch `agents/04-polish.md` to one Sonnet agent; review screenshots at 375 px and 1280 px in light + dark; send screenshots to the user for sign-off.
> 8. **Phase 5:** ask the user before creating any Supabase project, account or deployment. Apply migrations, set env vars, deploy, verify on a phone-sized viewport.
>
> **Gates** — never mark a phase done without fresh command output proving it:
> - Gate 0/1: `npm run typecheck && npm run lint && npm run test -- --run && npm run build` all exit 0.
> - Gate 3: `npx playwright test --trace off` green on `mobile` + `desktop` projects; axe 0 serious/critical; `npm audit --omit=dev` 0 high/critical; security findings fixed; Lighthouse mobile Perf ≥ 90, PWA installable.
> - Report failures honestly with output. Never weaken a test to pass it.
>
> **Safety checks you personally own:** secrets never in repo or bundle (grep `dist/` for `service_role`, `sk_`, JWTs other than the anon key); RLS enabled + policies on every table and tested with a 2nd user; every `dangerouslySetInnerHTML` justified and DOMPurify-wrapped; zod parsing on imports and pulled sync rows; CSP header in host config; no `eval`/`new Function`; dependency licences are permissive.

---

## PART 2 — Builder Rules (paste into every Sonnet agent)

> You are a senior frontend engineer building one part of **Daily Tracker**, an offline-first React PWA for tracking daily life on phone and laptop. Project root: `C:\D\daily-tracker`. Other agents are building other features **at the same time** — stay inside your allowed paths.
>
> **Load these skills first:** `superpowers:test-driven-development`, `agent-skills:frontend-ui-engineering`, `andrej-karpathy-skills:karpathy-guidelines`, `ecc:react-patterns`, `ecc:typescript-patterns`. For charts also `dataviz`. For visual work also `ui-ux-pro-max:ui-ux-pro-max`.
>
> **Hard rules**
> 1. **Only edit files in your allowed paths** (listed in your brief). Need a change in `core/`, `ui/` or `app/`? Don't make it — write it under "Requests for Orchestrator" in your final report and work around it locally.
> 2. Do not add npm dependencies unless your brief lists them. Do not change `package.json` scripts or configs.
> 3. TypeScript strict. No `any`, no `@ts-ignore`, no non-null `!` without a comment why.
> 4. All data access goes through `core/repo.ts` helpers — never import Dexie tables directly in components. Validate user input with the zod schemas in `core/schema.ts`.
> 5. Use `ui/` components and design tokens (`var(--…)` / Tailwind theme). No hard-coded hex colours, no inline magic pixel values outside the spacing scale.
> 6. Mobile-first: works at 360 px wide with no horizontal scroll; tap targets ≥ 44 px; respects `env(safe-area-inset-*)`. Enhance at `md` (768) and `lg` (1024).
> 7. Accessibility: semantic HTML, labelled inputs, visible focus rings, keyboard operable, `aria-live` for toasts/counters, honours `prefers-reduced-motion`. Colour is never the only signal.
> 8. Never use `dangerouslySetInnerHTML` (Journal is the one exception and must use `ui/SafeMarkdown`). No `eval`, no `localStorage` for tracked data (settings only via `core/settings.ts`).
> 9. TDD: write the failing Vitest test first for every pure function (streaks, totals, durations) and every component interaction; then implement. Use `fake-indexeddb/auto` (already in test setup).
> 10. Dates: always local calendar dates via `core/dates.ts` (`todayKey()`, `toKey(date)`, `fromKey(key)`). Never `new Date().toISOString().slice(0,10)` (timezone bug).
> 11. Copy: short, warm, sentence case. No emoji in UI labels. Every list has a designed empty state with one clear action.
> 12. Keep components small (< 200 lines); co-locate tests as `*.test.ts(x)`.
>
> **Definition of done** — run and paste the output of:
> `npm run typecheck`, `npm run lint`, `npm run test -- --run <your folder>`, `npm run build`. All must pass.
>
> **Final report format**
> ```
> ## Done
> - what was built (bullets)
> ## Files changed
> - list (must all be inside allowed paths)
> ## Verification
> - pasted command results
> ## Requests for Orchestrator
> - any needed change outside your paths, with exact proposed code
> ## Known gaps
> ```

---

## PART 3 — Shared Contracts (paste into every Sonnet agent)

Foundation creates these exactly; feature agents consume them.

### `src/core/types.ts`
```ts
export type DateKey = string;               // 'YYYY-MM-DD', local time
export type ID = string;                     // uuid v7

export interface BaseRow {
  id: ID;
  userId: string | null;
  createdAt: number;                         // ms epoch
  updatedAt: number;
  deletedAt: number | null;                  // soft delete
  dirty: 0 | 1;                              // 1 = not yet synced
}

export interface Habit extends BaseRow {
  name: string; icon: string;                // lucide icon name
  color: CategoryColor;
  schedule: { kind: 'daily' } | { kind: 'weekly'; timesPerWeek: number };
  archived: boolean; order: number;
}
export interface HabitLog extends BaseRow { habitId: ID; date: DateKey; done: boolean; }
export interface MoodLog  extends BaseRow { date: DateKey; mood: 1|2|3|4|5; energy: 1|2|3|4|5; tags: string[]; note?: string; }
export interface SleepLog extends BaseRow { date: DateKey; bedTime: string; wakeTime: string; /* 'HH:mm' */ hours: number; quality: 1|2|3|4|5; }
export interface WaterLog extends BaseRow { date: DateKey; glasses: number; }
export interface Workout  extends BaseRow { date: DateKey; type: string; minutes: number; intensity: 1|2|3; note?: string; }
export interface Expense  extends BaseRow { date: DateKey; amount: number; /* minor units, integer */ category: string; note?: string; }
export interface Budget   extends BaseRow { category: string; monthlyLimit: number; /* minor units */ }
export interface Task     extends BaseRow { title: string; dueDate: DateKey | null; priority: 1|2|3; doneAt: number | null; }
export interface JournalEntry extends BaseRow { date: DateKey; body: string; prompt?: string; }

export type CategoryColor = 'teal'|'amber'|'rose'|'sky'|'lime'|'violet'|'slate'|'orange';

export type TableName =
  'habits'|'habitLogs'|'moodLogs'|'sleepLogs'|'waterLogs'|'workouts'|'expenses'|'budgets'|'tasks'|'journal';

export interface Settings {
  name: string; theme: 'light'|'dark'|'system'; accent: CategoryColor;
  weekStartsOn: 0|1;
  waterGoal: number; sleepGoalHours: number;
  lastPulledAt: number;                      // sync cursor
}
```

### `src/core/db.ts`
Dexie DB `daily-tracker`, version 1. Every table indexes `id, updatedAt, dirty, deletedAt`; date tables add `date`; `habitLogs` has compound `[habitId+date]`; `moodLogs`, `sleepLogs`, `waterLogs`, `journal` have unique `&date`-per-user semantics enforced in repo (one row per day).

### `src/core/repo.ts`
```ts
export function create<T extends TableName>(table: T, data: NewRow<T>): Promise<RowOf<T>>;
export function update<T extends TableName>(table: T, id: ID, patch: Partial<NewRow<T>>): Promise<void>;
export function remove(table: TableName, id: ID): Promise<void>;            // soft delete
export function upsertForDate<T extends DailyTable>(table: T, date: DateKey, data: NewRow<T>): Promise<RowOf<T>>;
// live hooks (exclude soft-deleted)
export function useRows<T extends TableName>(table: T, filter?: (r: RowOf<T>) => boolean): RowOf<T>[] | undefined;
export function useRowsInRange<T extends DatedTable>(table: T, from: DateKey, to: DateKey): RowOf<T>[] | undefined;
export function useForDate<T extends DailyTable>(table: T, date: DateKey): RowOf<T> | undefined | null;
```
All writes set `updatedAt = Date.now()`, `dirty = 1`, and emit `syncBus.notify()`.

### `src/core/dates.ts`
`todayKey()`, `toKey(d)`, `fromKey(k)`, `addDays(k, n)`, `rangeKeys(from, to)`, `weekRange(k, weekStartsOn)`, `monthRange(k)`, `hoursBetween(bed, wake)` (handles overnight).

### `src/core/settings.ts`
`useSettings(): Settings`, `setSettings(patch)` — persisted in Dexie `meta` table (not synced except name/goals/accent).
Also exports `formatMoney(minor: number): string` — fixed INR, `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })` → `₹1,250.00`. Single-user app: no currency setting.

### `src/app/feature.ts`
```ts
export interface FeatureModule {
  id: string;
  routes: { path: string; element: React.ReactNode }[];        // lazy elements allowed
  nav?: { label: string; icon: LucideIcon; path: string; order: number; mobileTab?: boolean };
  todayWidgets?: { id: string; order: number; size: 'sm'|'md'|'lg'; Component: React.FC<{ date: DateKey }> }[];
  quickAdd?: { id: string; label: string; icon: LucideIcon; Component: React.FC<{ date: DateKey; onDone: () => void }> }[];
  insightCards?: { id: string; order: number; Component: React.FC<{ range: { from: DateKey; to: DateKey } }> }[];
}
```
`src/app/registry.ts` imports `features/*/index.ts`. Foundation ships each `index.ts` as a stub exporting an empty module so the app compiles; feature agents replace the stub body.

### `src/ui/` (Foundation builds; everyone uses)
`Button`, `IconButton`, `Card`, `CardHeader`, `Sheet` (bottom sheet on mobile / dialog on desktop), `Field` (label + input + error), `TextInput`, `TextArea`, `NumberStepper`, `Scale` (1–5 picker, accessible radiogroup), `Chip`, `Toggle`, `Tabs`, `ProgressRing`, `ProgressBar`, `Stat`, `EmptyState`, `Toast` (`useToast()`), `ColorDot`, `Heatmap` (generic calendar heatmap: `values: Record<DateKey, number>`, `max`, `color`), `SafeMarkdown` (marked + DOMPurify), `PageHeader`, `Skeleton`.

### Design tokens (`src/styles/tokens.css`)
`--bg`, `--surface`, `--surface-2`, `--ink`, `--ink-muted`, `--line`, `--accent`, `--accent-ink`, `--success`, `--warning`, `--danger`, `--cat-{teal,amber,rose,sky,lime,violet,slate,orange}`, radii `--r-sm 8px --r-md 12px --r-lg 16px`, font families `--font-display` (Fraunces) / `--font-ui` (Inter Tight). Light + dark via `[data-theme]` and `prefers-color-scheme`.

---

## PART 4 — Agent roster

| ID | Brief | Allowed paths | Runs |
|---|---|---|---|
| 0 | [`agents/00-foundation.md`](agents/00-foundation.md) | everything | first, alone |
| A | [`agents/A-today-habits.md`](agents/A-today-habits.md) | `src/features/today/**`, `src/features/habits/**` | parallel |
| B | [`agents/B-health.md`](agents/B-health.md) | `src/features/health/**` | parallel |
| C | [`agents/C-money-tasks-journal.md`](agents/C-money-tasks-journal.md) | `src/features/money/**`, `src/features/tasks/**`, `src/features/journal/**` | parallel |
| D | [`agents/D-insights.md`](agents/D-insights.md) | `src/features/insights/**` | parallel |
| E | [`agents/E-settings-sync.md`](agents/E-settings-sync.md) | `src/features/settings/**`, `src/core/sync/**`, `supabase/**` | parallel |
| P | [`agents/04-polish.md`](agents/04-polish.md) | `src/ui/**`, `src/styles/**`, `src/features/**` (visual only) | after QA |

**Dispatch template (Opus):**
```
Agent({
  description: "Build <feature>",
  subagent_type: "general-purpose",
  model: "sonnet",
  isolation: "worktree",
  prompt: <Builder Rules> + <Shared Contracts> + <brief file contents>
})
```

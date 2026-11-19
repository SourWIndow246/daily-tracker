# Daily Tracker — Build Plan

**Owner:** you · **Orchestrator / QA / debugger:** Opus 5.5 · **Builders:** Sonnet 5.5 subagents
**Created:** 2026-11-19 · **Location:** `C:\D\daily-tracker`

---

## 1. What we're building

A personal daily-life dashboard that you open on your laptop and phone, log your day in under 30 seconds, and see trends over weeks and months. It installs like an app on your phone (PWA), works offline, and syncs between devices.

### Success looks like
- Logging today's habits, mood, sleep and water takes **≤ 30 s on the phone, one hand**.
- Data entered on the phone shows on the laptop within seconds (when online).
- Works with no connection; syncs later without losing anything.
- Looks designed, not generic — feels like *yours*.

### Non-goals (v1)
- Multi-user / sharing, social features
- Native app store builds
- Wearable/bank integrations (designed so they can be added later)
- AI features (later: weekly summaries into your `brainz` wiki)

### Anti-goals (would be a failure even if it "works")
- Losing data on sync conflicts or offline edits
- Slow or fiddly on mobile (tiny tap targets, horizontal scroll)
- Your private data readable by anyone else (weak auth / missing row-level security)

---

## 2. Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| **A. Offline-first PWA (React + IndexedDB) + Supabase sync** | Fast, offline, installable, free hosting; sync logic is the hardest part | ✅ **Chosen** |
| B. Server-rendered app (Next.js + Postgres only) | Simpler data, but no offline, slower on bad mobile data | ❌ |
| C. Local-only PWA with manual export/import | Zero backend, but laptop and phone never stay in sync | ❌ (kept as fallback: JSON export/import still shipped) |

**Why A:** you use it on two devices daily; offline-first + background sync is the only option that's both fast on a phone and keeps both devices current.

---

## 3. Tech stack (my calls — change any)

| Layer | Choice |
|---|---|
| Build | Vite 6 + React 19 + TypeScript (strict) |
| Styling | Tailwind CSS v4 + CSS-variable design tokens, light/dark |
| UI primitives | Radix UI primitives (accessible dialogs, sliders, tabs) + `lucide-react` icons |
| Local DB | Dexie.js (IndexedDB) + `dexie-react-hooks` (`useLiveQuery`) |
| Remote DB / auth | Supabase (Postgres + RLS, email magic-link auth) |
| Charts | Recharts (+ custom SVG calendar heatmap) |
| Dates | `date-fns` |
| Validation | `zod` (all input + sync payloads) |
| Routing | React Router v7 |
| PWA | `vite-plugin-pwa` (Workbox), web manifest, install prompt |
| Motion | `motion` — subtle only, respects reduced-motion |
| Tests | Vitest + React Testing Library + `fake-indexeddb`; Playwright e2e; `@axe-core/playwright` |
| Lint/format | ESLint (typescript-eslint, react-hooks, jsx-a11y) + Prettier |
| Hosting | Static deploy (Render static site / Vercel / Netlify — your pick at deploy time) |

---

## 4. Features (v1)

**Today (home)** — one screen, everything loggable today:
- Greeting + date, day-completion ring
- Habit check-off chips with streak counts
- Mood (1–5 face scale) + energy (1–5) + optional tags
- Sleep: bed/wake time → auto hours, quality 1–5
- Water: tap-to-add glasses, daily goal
- Quick-add sheet (FAB): expense, task, workout, journal note
- Date switcher (log yesterday you forgot)

**Habits** — create/edit/archive; daily or X-times-per-week; colour + icon; streaks, best streak, completion %; 12-week heatmap per habit.

**Health** — Sleep log & trends; Workouts (type, duration, intensity, notes); Water history; Mood/energy history with tag correlations.

**Money** — expenses with category, amount, note; monthly budget per category; month total vs budget bar.

**Tasks** — today / upcoming / done; due date; priority; carry-over of unfinished tasks.

**Journal** — one entry per day (plain text / light markdown, rendered safely), daily prompts, search.

**Insights** — weekly & monthly dashboard: mood trend, sleep vs mood, habit completion year heatmap, spend by category, streak leaderboard, best-day-of-week stats; weekly review card.

**Settings** — name, goals (water, sleep, budget), theme (light/dark/system), accent colour, week start day, export JSON/CSV, import JSON, sign in / out, sync status, delete-all-data (double confirm).

**Cross-cutting** — offline-first, background sync with status indicator, installable PWA, responsive (mobile bottom tab bar ↔ desktop sidebar + bento dashboard), desktop keyboard shortcuts, WCAG 2.2 AA.

---

## 5. Design direction ("accents")

- **Personality:** calm, warm, journal-like — a well-made notebook, not a SaaS admin panel.
- **Palette:** warm off-white paper / deep ink dark mode; ONE user-selectable accent (default deep teal `#0F766E`), plus muted category colours for charts. No purple gradients, glows, or gradient text.
- **Type:** characterful serif for headings (*Fraunces*), clean sans for UI (*Inter Tight*), tabular numerals for stats. Self-hosted via `@fontsource`.
- **Shape:** 12–16 px card radii, 4/8 px spacing scale, hairline borders over heavy shadows.
- **Motion:** micro-feedback only (check-off pop, ring fill, sheet slide); disabled under `prefers-reduced-motion`.
- **Mobile:** thumb-zone layout, ≥ 44 px tap targets, bottom tab bar (Today · Habits · Insights · Journal · More), FAB quick-add, safe-area insets.
- **Desktop:** left sidebar, Today becomes a 3-column bento dashboard, `Ctrl/⌘+K` quick-add.

---

## 6. Architecture

```
src/
  app/            # shell, router, layout, registry, providers   (Foundation)
  core/           # types.ts, schema.ts (zod), db.ts (Dexie), repo.ts, dates.ts,
                  # settings.ts, sync/ (interface + adapters)     (Foundation; sync/ = Agent E)
  ui/             # design-system components                     (Foundation)
  features/
    today/        # Agent A
    habits/       # Agent A
    health/       # Agent B  (mood, sleep, water, workouts)
    money/        # Agent C
    tasks/        # Agent C
    journal/      # Agent C
    insights/     # Agent D
    settings/     # Agent E
  styles/         # tokens.css, globals.css
tests/e2e/        # Playwright (Opus)
supabase/         # migrations + RLS policies (Agent E, reviewed by Opus)
```

**Data rules (every synced table):** `id` (uuid v7), `userId` (nullable until sign-in), `date` (local `YYYY-MM-DD` where relevant), `createdAt`, `updatedAt` (ms epoch), `deletedAt` (soft delete), `dirty` (0/1, local only).

**Sync:** push dirty rows → pull rows with `updatedAt > lastPulledAt` → last-write-wins on `updatedAt` per row; soft deletes propagate. Runs on start, on reconnect, every 60 s while visible, and debounced after writes.

**Feature contract:** each feature exports a `FeatureModule` (`id`, `routes`, `nav?`, `todayWidgets?`, `quickAdd?`, `insightCards?`). The registry imports them all; agents only touch their own folders → **no file conflicts in parallel**.

---

## 7. Execution phases

| Phase | Who | Output | Gate (run by Opus) |
|---|---|---|---|
| **0. Foundation** | 1 Sonnet agent | Scaffold, tooling, tokens, `ui/` kit, `core/` types + DB + repo, app shell, stub feature modules | build, lint, typecheck, test green; contract review |
| **1. Features** | 5 Sonnet agents **in parallel** (A–E) | Each feature folder complete + unit tests | per-agent tests, review, file-boundary check |
| **2. Integration** | Opus | Wire everything, fix cross-module bugs | app runs end-to-end |
| **3. QA & safety** | Opus (+ reviewer subagents) | E2E mobile + desktop, axe, security review, RLS tests, Lighthouse, offline/conflict tests | all green, findings fixed |
| **4. Polish** | 1 Sonnet agent + Opus review | Design pass, empty states, copy | your visual sign-off |
| **5. Deploy** | Opus, with your confirmation | Supabase project, env vars, static host, install on phone | you confirm accounts/hosting |

Prompts for every phase: [`docs/MASTER_PROMPT.md`](MASTER_PROMPT.md) and [`docs/agents/`](agents/).

---

## 8. Skills, agents & plugins

| Purpose | Skill / agent |
|---|---|
| Orchestration (Opus) | `superpowers:dispatching-parallel-agents`, `superpowers:subagent-driven-development` |
| Building (Sonnet) | `superpowers:test-driven-development`, `agent-skills:frontend-ui-engineering`, `agent-skills:incremental-implementation`, `ecc:react-patterns`, `ecc:typescript-patterns`, `ecc:vite-patterns`, `andrej-karpathy-skills:karpathy-guidelines` |
| Design | `ui-ux-pro-max:ui-ux-pro-max`, `example-skills:frontend-design`, `dataviz`, `unslop:unslop`, `impeccable:impeccable`, `ecc:make-interfaces-feel-better` |
| QA (Opus) | `example-skills:webapp-testing`, `ecc:e2e-testing`, `ecc:accessibility`, `agent-skills:browser-testing-with-devtools`, `superpowers:verification-before-completion` |
| Safety (Opus) | `security-review`, `ecc:security-review`; agents `ecc:security-reviewer`, `agent-skills:security-auditor`, `ecc:database-reviewer` |
| Review (Opus) | agents `ecc:typescript-reviewer`, `ecc:react-reviewer`, `ecc:a11y-architect`; `code-review` skill |
| Debugging (Opus) | `superpowers:systematic-debugging`; agent `ecc:react-build-resolver` |
| Performance | agent `agent-skills:web-performance-auditor`, Chrome DevTools Lighthouse |

**npm packages:** `vite-plugin-pwa`, `tailwindcss` + `@tailwindcss/vite`, `dexie`, `dexie-react-hooks`, `@supabase/supabase-js`, `recharts`, `date-fns`, `zod`, `react-router`, `@radix-ui/react-*`, `lucide-react`, `motion`, `uuid`, `marked` + `dompurify`, `@fontsource-variable/fraunces`, `@fontsource-variable/inter-tight`; dev: `vitest`, `@vitest/coverage-v8`, `@testing-library/react`, `@testing-library/user-event`, `jsdom`, `fake-indexeddb`, `@playwright/test`, `@axe-core/playwright`, `eslint` + plugins, `prettier`.

---

## 9. Safety & quality gates (Opus runs all)

1. **Static:** `tsc --noEmit` strict, ESLint (incl. jsx-a11y) zero errors, `npm audit --omit=dev` no high/critical.
2. **Unit:** Vitest ≥ 80 % coverage on `core/` and feature logic (streaks, sleep hours, budgets, sync merge).
3. **E2E:** Playwright at 375×812 and 1280×800: first run → log a full day → reload → persists; offline log → reconnect → synced; export → wipe → import.
4. **Security:** no secrets in client bundle (only Supabase anon key); RLS on every table `user_id = auth.uid()`, verified with a second test user; no raw HTML except DOMPurify-sanitised journal; zod on all inputs, imports and pulled rows; CSP + security headers on host.
5. **A11y:** axe zero serious/critical; keyboard-only run of every flow; AA contrast in both themes.
6. **Perf/PWA:** Lighthouse mobile Performance ≥ 90, installable, initial JS ≤ 250 KB gzip (route-split Insights/charts).
7. **Data safety:** conflict tests (same row edited on two "devices"), soft-delete propagation, import rejects malformed files.

---

## 10. Needs your input later
- Supabase project + hosting choice (Phase 5 — I'll ask before creating anything).
- Visual sign-off after Phase 4.
- Extra trackers (meds, reading, screen time, cycle…) — the feature contract makes these easy to add.

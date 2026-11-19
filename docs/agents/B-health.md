# Agent B — Health (mood, sleep, water, workouts)

**Allowed paths:** `src/features/health/**`
**Extra skills:** `dataviz` (read before chart code), `ui-ux-pro-max:ui-ux-pro-max`

## Logic (`health.logic.ts`, TDD first)
`averageMood(logs)`, `avgSleep(logs)`, `sleepDebt(logs, goalHours)`, `waterStreak(logs, goal)`, `workoutMinutesByWeek(logs, weekStartsOn)`, `tagMoodImpact(logs)` → per tag, mean mood with vs without (only tags with ≥ 3 occurrences).

## Today widgets
- **MoodWidget** (`md`, order 20): two `Scale`s — Mood (Rough, Low, Okay, Good, Great — drawn SVG faces, no emoji) and Energy; tag chips (defaults: work, family, exercise, social, sick, stressed, outdoors; user can add); optional note. Saves via `upsertForDate('moodLogs')`, debounced 400 ms, "Saved" via `aria-live`.
- **SleepWidget** (`sm`, order 30): bed/wake `type="time"` inputs (defaults 23:00 / 07:00), computed hours (overnight-safe `hoursBetween`), quality `Scale`, compare to goal.
- **WaterWidget** (`sm`, order 40): large +/− buttons, `ProgressRing` vs `waterGoal`, never below 0.

## Quick add
"Log workout": type (Walk, Run, Gym, Yoga, Cycle, Sport, Other — remembers last used), minutes `NumberStepper`, intensity 1–3, note.

## Pages
- `/health` with `Tabs`: Mood · Sleep · Water · Workouts. Each tab: range (7d / 30d / 90d), a Recharts chart (token colours; `<figure>` + `<figcaption>` text summary + visually-hidden data table), reverse-chronological list with edit/delete (soft delete + Undo toast).
- Mood tab: tag impact list ("You feel about 0.8 better on days tagged outdoors").
- **Nav:** Health, mobileTab false, order 7, icon `HeartPulse`.

## Insight cards (shown on Agent D's dashboard)
`MoodTrendCard` (order 10), `SleepVsMoodCard` (order 20, scatter), `WorkoutWeekCard` (order 40). Lazy-load chart code.

## Tests
Logic ≥ 95 % branch coverage; mood upsert = one row per day; overnight sleep hours; water floor 0; workout form validation.

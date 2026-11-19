# Agent A — Today screen + Habits

**Allowed paths:** `src/features/today/**`, `src/features/habits/**`
**Extra skills:** `ui-ux-pro-max:ui-ux-pro-max`, `ecc:make-interfaces-feel-better`

## Habits (`features/habits`)
- **Logic (`habits.logic.ts`, TDD first):** `currentStreak(habit, logs, today, weekStartsOn)`, `bestStreak(...)`, `completionRate(habit, logs, from, to)`, `isDueOn(habit, date, logsThisWeek)`. Daily: consecutive done days ending today or yesterday (today not yet done doesn't break the streak). Weekly X/week: streak counted in weeks meeting target. Edge cases: archived, created mid-range, gaps, deleted logs.
- **Pages:** `/habits` list (reorder via up/down buttons, archived section collapsed), `/habits/new` and `/habits/:id` edit form (name, icon picker from ~24 curated lucide icons, colour from `CategoryColor`, schedule), `/habits/:id/stats` (current/best streak, completion %, 12-week `Heatmap`).
- **Today widget** `HabitsToday` (size `lg`, order 10): chips for each due habit; tap toggles done for the selected date (upsert HabitLog by `[habitId+date]`), check-off micro-animation, streak count, `navigator.vibrate?.(10)` where supported. Shows "x of y done".
- **Quick add:** "New habit".
- **Nav:** Habits, mobileTab true, order 2, icon `Repeat`.

## Today (`features/today`)
- Route `/`. Header: serif greeting by time of day + name from settings, formatted date, `ProgressRing` = share of today complete (habits done ratio, mood logged, sleep logged, water ≥ goal).
- **Date switcher:** prev/next + "Today" reset; can't go into the future; uses `useSelectedDate()` (updates `?date=`). Swipe left/right on mobile (pointer events) with button fallback.
- **Widget grid:** collect `todayWidgets` from every module in the registry (read-only import), sort by `order`. 1 column < md; 2 columns md; 3-column bento ≥ lg where `lg` widgets span 2.
- First-run state: welcome card with "Add your first habit" and "Set your name" (→ `/settings`).
- **Nav:** Today, mobileTab true, order 1, icon `Sun`.

## Tests
`habits.logic.ts` ≥ 95 % branch coverage; components: toggling a habit creates/updates one log, streak updates, date switcher blocks future, grid renders widgets from a mocked registry.

# Agent D — Insights dashboard

**Allowed paths:** `src/features/insights/**`
**Extra skills:** `dataviz` (read BEFORE writing chart code), `ui-ux-pro-max:ui-ux-pro-max`

## Page `/insights` (lazy route — keep Recharts out of the initial bundle)
- Range: This week · Last week · This month · Last 3 months · This year (respects `weekStartsOn`).
- **Headline stats** (`Stat`): avg mood, avg sleep, habit completion %, workouts, total spend — each with delta vs previous equal-length period (arrow + text, not colour only).
- **Year heatmap:** daily score 0–1 = mean of available parts (habit completion ratio, mood/5, sleep ÷ goal capped 1, water ÷ goal capped 1); `ui/Heatmap`; focus/hover shows breakdown; click → `/?date=YYYY-MM-DD`.
- **Cards grid:** render `insightCards` from every registry module (read-only import), sorted by `order`; 1 col mobile / 2 md / 3 lg.
- **Own cards:** `StreakLeaderboardCard` (top 5 current streaks), `BestDayOfWeekCard`, `WeeklyReviewCard` — 3–5 plain-language sentences from the numbers ("You slept 6.4 h on average — 1.1 h under your goal.").
- **Logic (`insights.logic.ts`, TDD first):** `dailyScore(date, data, settings)`, `periodStats(range, data)`, `previousRange(range)`, `bestWeekday(scores)`, `weeklyReview(stats, settings) → string[]`.
- Data: one `useRowsInRange` per table; memoise derived stats; skeletons while loading.
- Charts: CSS-variable colours, legible in both themes, `<figure>` + text summary + hidden data table, no animation under reduced-motion.
- **Nav:** Insights, mobileTab true, order 3, icon `ChartLine`.

## Tests
All logic incl. empty data, partial days, range boundaries over month/year ends; grid renders mocked registry cards; heatmap click navigates.

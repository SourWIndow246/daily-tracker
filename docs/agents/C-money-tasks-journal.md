# Agent C — Money, Tasks, Journal

**Allowed paths:** `src/features/money/**`, `src/features/tasks/**`, `src/features/journal/**`

## Money (`features/money`)
- Amounts are **integer minor units**. Always INR — format with `formatMoney()` from `core/settings.ts`; no currency choice anywhere. TDD: `parseAmount('12.50') → 1250`; rejects negatives, NaN, > 10,000,000.00.
- Default categories: Food, Groceries, Transport, Bills, Shopping, Health, Fun, Other (user can add).
- Logic: `monthTotal`, `totalsByCategory`, `budgetStatus(budget, spent)` → `ok | near (≥ 80 %) | over`.
- Quick add "Expense": amount (`inputMode="decimal"`), category chips, note, date = selected date.
- Today widget `SpendToday` (`sm`, order 50): today's total + month total vs overall budget `ProgressBar`.
- Page `/money`: month switcher, total, per-category budget bars (status shown with text + icon, not colour only), expenses grouped by day, edit/delete with Undo; `/money/budgets` to set limits.
- Insight card `SpendByCategoryCard` (order 50).
- **Nav:** Money, order 5, icon `Wallet`.

## Tasks (`features/tasks`)
- Logic: `bucket(task, today)` → `overdue | today | upcoming | someday | done`; unfinished past tasks surface as Overdue (carry-over).
- Quick add "Task": title (required, ≤ 140 chars), due (Today / Tomorrow / pick / none), priority 1–3.
- Today widget `TasksToday` (`md`, order 15): overdue + today tasks, checkbox completes (sets `doneAt`), inline add input.
- Page `/tasks`: sections by bucket, complete/uncomplete, edit, delete with Undo, "Clear done older than 30 days".
- **Nav:** Tasks, order 4, icon `ListChecks`.

## Journal (`features/journal`)
- One entry per day (`upsertForDate('journal')`), autosave debounced 800 ms with "Saved" indicator; auto-growing `TextArea`.
- Deterministic daily prompt from ~30 (e.g. "What went well today?", "What drained you?"); "Use prompt" inserts it as a heading.
- Render with **`ui/SafeMarkdown` only**. Edit/preview toggle.
- Page `/journal`: today's editor on top, then past entries (20 per page), case-insensitive search with highlight via text splitting (no HTML injection).
- Today widget `JournalToday` (`md`, order 60): first 2 lines of today's entry or "Write a line about today".
- **Nav:** Journal, mobileTab true, order 6, icon `NotebookPen`.

## Tests
Amount parse/format, budget status, task buckets across midnight, journal one-per-day + autosave, search, and XSS: body `<img src=x onerror=alert(1)>` renders inert.

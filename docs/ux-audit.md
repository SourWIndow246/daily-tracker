# Daily Tracker UX audit and fix plan

Method: drove the production build (`dist/` on :4173) with Playwright (Edge) at 390x844 touch and 1440x900. Pass A was a first-run user with empty data. Pass B was a lived-in user with 60 days of seeded data. Screenshots are in `docs/ux-audit/`. Code references are to `src/`. Motion is judged from code plus observed behaviour, not recorded video.

## Diagnosis in one paragraph

The app is visually calm and already has a motion vocabulary (`ui/motionTokens.ts`, layoutId tab indicators, route fade). It feels "confusing" because of structure, not styling:

1. Today is a flat stack of 8 equal-weight cards with no "what do I do next" cue.
2. Controls look pre-filled, so users cannot tell what is logged.
3. Habits, Health and Insights show overlapping stats.
4. Quick-add has four items that do not match what Today logs.
5. Several controls look like text or icons instead of buttons.
6. The first run is one Welcome card sitting above the same wall of widgets.

The current motion is mostly entrance and indicator polish. List changes, widget state changes and sheet content swaps are abrupt, and native haptics are absent.

---

## Top 10 problems (ranked)

### 1. Today is an undifferentiated wall of 8 cards with no focus
**What happens.** On a phone, Today is about 2000px tall: Welcome, Tasks, Mood (with Energy and 7 tags plus a free-text "Add a tag" field), Sleep, Water, Spend, Journal. Every card has the same border, radius and title weight, so nothing draws the eye. Above the fold at 390x844 there is only the greeting, ring, date and 1.5 cards. Mood, sleep and water, the daily core, need 2 to 3 screens of scrolling.
**Why it confuses.** There is no visual priority and no sense of "done with this card, next". Tasks (order 15) sits above Mood (order 20) in the registry, so a new user's first big card is a task input. Spend and Journal are one-line cards with the same visual weight as Mood.
**Screens.** `docs/ux-audit/p1-first-run-today-full.png`, `docs/ux-audit/ph-l-today.png`, `docs/ux-audit/lp-l-today.png`
**Fix.**
- Group Today into 3 labelled bands: "Check-in" (Mood, Sleep, Water), "Do" (Habits, Tasks) and "Capture" (Spend, Journal). Each band has a small section label.
- Make Mood, Sleep and Water a compact single "Check-in" card on phone. Mood is a face row only. Energy, tags and note live behind "Add details" (collapsed). Sleep is a single row, "Slept 11:10 PM to 6:50 AM, 7.7 h" with a tap-to-edit sheet. Water is a one-line stepper.
- Collapse a card to a one-line summary once it is complete (see #3).
- Order: Habits, Check-in, Tasks, Spend and Journal as a single "Capture" strip.

### 2. Inputs look filled in when nothing has been logged
**What happens.** On a brand-new install, Energy shows "3" selected, Sleep shows 11:00 PM to 07:00 AM, "8 h Right on your 8 h goal" and Quality 3 selected. I checked IndexedDB: zero sleep or mood rows exist (`UNTOUCHED rows {"sleep":0,"mood":0}`). The 0% ring is the only hint that nothing is saved. The sleep widget even congratulates a goal match that never happened.
**Why it confuses.** Users cannot tell "I logged this" from "this is a placeholder". This is the strongest "is this app broken?" moment.
**Screens.** `docs/ux-audit/p1-first-run-today-full.png`, `docs/ux-audit/ph-l-today.png`
**Fix.**
- Unlogged state is visibly different: scales with nothing selected, and placeholder times shown as "-- : --" with an "Add sleep" button.
- Preselect nothing. Show defaults only as muted suggestion chips ("Usual: 11 PM to 7 AM", one tap to accept).
- The success copy ("Right on your 8 h goal") appears only for saved data.
- Show a "Saved" check microinteraction on autosave (`health/SaveStatus.tsx` exists but is not visible on Today).

### 3. The day ring and "35%" are unexplained, and it ignores half the app
**What happens.** The ring (`today/TodayPage.tsx` + `today.logic.ts dayProgress`) counts only mood, sleep, water (goal reached) and habit ratio. It ignores tasks, spend and journal. It is labelled only "Day complete" for screen readers. Visually it is a bare "35%". Because sleep and mood controls look pre-filled (#2), it can read 0% with a screen that looks done.
**Why it confuses.** Users do not know what 35% means, what would move it, or why finishing all tasks does nothing.
**Screens.** `docs/ux-audit/ph-l-today.png`, `docs/ux-audit/lp-l-today.png`
**Fix.**
- Replace the ring with a "n of 5 logged" segmented ring: one segment each for Habits, Mood, Sleep, Water and Tasks (or Journal).
- Tapping it opens a popover with 5 rows, each with its own tick, that scroll to the matching card. That makes it a "what's left" control.
- Copy under the greeting: "3 of 5 done. Next: Water".
- On laptop, put it next to the heading, not at the far right of a 1440px page (see `lp-l-today.png`, where it floats about 600px from the title).

### 4. Quick-add (FAB) offers the wrong four things and hides what people log most
**What happens.** The sheet offers New habit, Task, Expense, Log workout. It does not offer Mood, Water, Sleep or Journal. The things done most often (a water glass, mood) are absent. "New habit" (rare, setup) is the first item. The FAB also overlaps content: on Today it covers the 5th mood face (`p1-first-run-today.png`) and the 5th energy button (`f3-today-with-habit.png`). On Health it duplicates the "+ Workout" button (`p7-health-empty.png`). It is labelled with only "+" and has a "Ctrl+K" title that no one sees on a phone.
**Why it confuses.** The FAB is the primary "add" affordance but its menu does not match the user's mental list. Two paths exist for the same action (inline widget and FAB), and they are inconsistent.
**Screens.** `docs/ux-audit/p2-quickadd-menu.png`, `docs/ux-audit/p1-first-run-today.png`, `docs/ux-audit/p7-health-empty.png`
**Fix.**
- FAB menu, in order: Water glass (one tap, no sheet, toast "+1 glass, 5/8" with Undo), Mood, Expense, Task, Journal note, Workout. Move "New habit" to the Habits page header and the habits empty state only.
- Open as a 3x2 grid of icon buttons with one-line labels.
- Replace the floating FAB with a centre "+" tab (see IA) so it never covers content.
- Hide it, or let the page header button be the only one, on routes that already have a primary add (Health, Tasks, Money, Habits).
- Add a first-run coach tooltip: "Tap + to log anything fast".

### 5. Habit chips do not look tappable, and the Habits page has no completion state
**What happens.** On Today, an undone habit is a white pill with a coloured dot, an icon and a name (`f3-today-with-habit.png`). Nothing says "tap to check off". A new habit shows no streak or hint. The Habits page lists habits with a bar-chart icon, up arrow and down arrow (reorder) and no check, streak or progress (`ph-l-habits.png`). Reorder arrows take the place where a checkbox would be expected. Four of five seeded habits (and every default habit) use the identical Repeat glyph, so rows look like copies.
**Why it confuses.** The most important interaction in the app (check off a habit) has weak affordance. The Habits tab is a manage screen, not a habits screen, so the tab and the Today card disagree about what a habit row is.
**Screens.** `docs/ux-audit/f3-today-with-habit.png`, `docs/ux-audit/ph-l-habits.png`
**Fix.**
- Today habit row: full-width 56px rows with a leading empty circle (checkbox), the name, and a streak flame on the right. Tap the whole row to complete. Done state fills the circle and fades the row to 70%.
- Habits tab: each row shows a 7-day dot strip, the current streak and a check button for today. Move reorder to an "Edit order" mode (drag handle) instead of permanent up/down arrows. Tapping the row opens stats.
- Suggest a distinct icon from the name as the user types.

### 6. Health, Insights and Habits duplicate each other
**What happens.** Mood trend appears on Health ("Mood over time") and Insights ("Mood trend"). Sleep vs mood, workouts and streaks appear in two places. Health has its own range chips (7/30/90 days), Insights has a different set (This week/Last week/This month/Last 3 months/This year, which overflows the phone width), and the Habits stats page has a third. The Health page ends in an unbounded history list (30+ rows, each with an edit pencil and a red trash icon, `ph-l-health.png`). Health lives under "More" while Insights is a main tab, yet half of Insights is health data.
**Why it confuses.** Users cannot predict where a chart lives. Two range systems with different vocabularies make comparison impossible. Red delete icons on every row feel dangerous and noisy.
**Screens.** `docs/ux-audit/ph-l-health.png`, `docs/ux-audit/ph-l-insights.png`, `docs/ux-audit/p6-insights-empty.png`
**Fix.**
- One section named "Trends" (replacing Insights) with sub-views: Overview, Mood, Sleep, Habits, Money. Health charts move into the Mood and Sleep sub-views. Remove standalone Health from nav (keep `/health` redirecting).
- One shared range control (7d / 30d / 90d / Year), same on every sub-view and persisted.
- History lists show 7 rows then "Show more". Delete lives in the edit sheet, not as a red icon on every row.
- Do not draw charts from 3 data points (Mood trend, "Sleep and mood" scatter); show a "needs 7 days" placeholder with progress ("3 of 7 days").

### 7. Navigation is split four ways and puts daily features behind "More"
**What happens.** Bottom tabs are Today, Habits, Insights, Journal, More. "More" hides Tasks, Money, Health, Settings (`p3-more-sheet.png`). Tasks and Money are used daily; Journal is already a Today widget. A sheet is used for navigation, so Settings is 2 taps. The laptop sidebar shows all 8, so phone and laptop differ. The sync pill says "Local only" with no way to tap it to find sign-in. Settings is one long page and sign-in and reminders need scrolling.
**Why it confuses.** The structure shifts between devices, and the fifth tab is a junk drawer. Sign-in and reminders are 3 or more steps deep with no visible entry point.
**Screens.** `docs/ux-audit/p3-more-sheet.png`, `docs/ux-audit/p11-settings.png`
**Fix.** See "Information architecture" below. In short: Today, Habits, +, Trends, Me. Make the "Local only" pill a button that opens Settings at Account and sync.

### 8. Empty states describe but do not guide, and first run has no path
**What happens.** The only onboarding is a "Welcome" card with two buttons. The habit form asks for Name, Icon, Colour and How often, then "Save" and lands on the Habits list (URL `/habits`), not Today. Each page has its own empty state with a different tone and a different CTA ("Add your first task", "Log today's mood", "Add expense"). Insights empty shows 4 stat tiles of "–" and "No earlier data" plus 5 more empty cards (`p6-insights-empty.png`).
**Why it confuses.** A new user does not know what to start with; the two CTAs sit on top of all the other cards. After saving a habit the user is dropped somewhere other than where they started.
**Screens.** `docs/ux-audit/p1-first-run-today.png`, `docs/ux-audit/p6-insights-empty.png`, `docs/ux-audit/p5-habit-form.png`
**Fix.** See "Guided first run". The habit save should return to where the user came from with the new row animating in.

### 9. Controls that look like text or icons, plus small targets
**What happens.**
- "All tasks", "Details", "Set a budget" and "Write a line about today" are underlined links; "Set a budget" measures 77x17.
- Mood tag chips are 36px high.
- The tag input "Add a tag" with an "Add" button invites free text for an optional field.
- "Details" on Spend and "All tasks" on Tasks look identical but go to different pages.
- The Journal card is a lone underlined sentence, which does not read as an input.
- Edit (pencil) and delete (red trash) icons sit permanently on every Health row.
**Why it confuses.** Underlined text is the only affordance for entering whole sections. It is easy to miss and below the 44px minimum.
**Screens.** `docs/ux-audit/ph-l-today.png` (Journal, Spend), `docs/ux-audit/ph-l-health.png`
**Fix.**
- Card header links become a 44px chevron button ("Tasks >", "Money >").
- Tag chips get min-height 44px or move behind "Add details".
- Journal card becomes a real 2-line text area, "How was today?", that expands on focus and autosaves.

### 10. Motion is polished on entry but missing where state changes (feels abrupt, not premium)
**What happens (from code and use).**
- Route change is one fade and 8px rise (`Layout.tsx`) with no exit, so content swaps instantly then fades in, and the Suspense skeleton can flash on lazy routes.
- `AnimatePresence` is used only in Toast, TickNumber, Chip, Scale and the Health and Insights tabs. Today widgets, task rows, habit rows, expense rows, history rows and quick-add steps (menu to form) have no enter, exit or reorder animation. Completing a task or habit does not move or fade the row.
- Today widgets switch from `Skeleton` to content with no crossfade. Empty to filled (first habit added) is a hard swap.
- The Quick-add menu to form step is a hard content swap and "Back" appears instantly.
- Haptics are `navigator.vibrate(10)` only in `HabitsToday.tsx`; there is no Capacitor Haptics on the native app.
- Date switching (prev/next, swipe) swaps every widget at once with no direction cue.
**Why it matters.** The owner asked for "fluid and premium". The gap is continuity (things move to where they go) rather than more decoration.
**Fix.** See the Motion plan.

---

## Information architecture proposal

### Bottom tabs (phone, 5 slots)

| Slot | Tab | Content |
|---|---|---|
| 1 | Today | Today screen (default) |
| 2 | Habits | Habit list with today check, streaks, 7-day strip; heatmap and per-habit stats |
| 3 | + (centre, raised) | Quick add; replaces the floating FAB |
| 4 | Trends | Overview, Mood, Sleep, Habits, Money sub-views (merges Insights and Health) |
| 5 | Me | Settings, sign-in/sync, reminders, backup, plus links to Tasks, Money and Journal pages |

Tasks and Money are used often but mostly through Today cards and Quick-add. Keep their full pages reachable from:
1. The Today card header chevron ("Tasks >", "Money >").
2. The "Me" tab list under "Your logs": Tasks, Money, Journal.
3. The laptop sidebar, as first-class items.

Journal stays a Today card and a "Me" entry; it is no longer a main tab. If you would rather keep Tasks as a tab, fold Trends into Me, but Trends is the screen a new user opens least.

### Laptop sidebar

Today, Habits, Tasks, Money, Journal, Trends, then Settings at the bottom with a Sync status button. Add a visible "+ Quick add  Ctrl K" button at the top of the sidebar (the FAB floats alone at the far right of a 1440px screen in `lp-l-today.png`).

### Quick-add (+) menu

Water +1 (instant), Mood, Expense, Task, Journal, Workout. Habit creation lives on Habits.

### Today layout, phone (above the fold)

```
+---------------------------------+
| Good evening, Surya      [3/5]  |  <- greeting + tappable checklist ring
| Thu 19 Nov  <  Today  >         |  <- compact date strip, 1 line
+---------------------------------+
| HABITS            2 of 5   >    |
| (o) Read 20 pages       5d      |  <- whole row tap = done
| (o) Meditate            2d      |
| ( ) Walk 8k steps       5d      |
|   + 2 more  (expand)            |
+---------------------------------+
| CHECK-IN                        |
| Mood   :(  :|  :)  :D  :D      |
| Slept 7.7 h  edit    Water 5/8 [-][+]
|   Add details v                 |
+---------------------------------+
| TASKS (2)   >                   |
| ( ) Call mom                    |
| ( ) Pay electricity bill  late  |
| + Add a task                    |
+---------------------------------+
| Spent today 340  >  | Journal > |
+---------------------------------+
| Today  Habits  (+)  Trends  Me  |
+---------------------------------+
```

Collapse rules:
- Habits show at most 4 rows, then "+ n more".
- A completed Check-in card collapses to one line: "Mood Good, Slept 7.7 h, Water 8/8".
- Tasks show at most 3, and the add input appears after tapping "+ Add a task".
- Spend and Journal are one two-up row.

Above the fold at 390x844: greeting, ring, date, Habits and the Mood row.

### Today layout, laptop (1440)

```
+-------------+---------------------------------------------------+
| Daily       | Good evening, Surya  [3/5]      < Thu 19 Nov >     |
| [+ Add ^K]  +--------------------------+------------------------+
| Today       | HABITS (2/5)             | TASKS (2)              |
| Habits      |  rows, 2 columns         |  rows + add            |
| Tasks       +--------------------------+------------------------+
| Money       | CHECK-IN                 | Spent today  >         |
| Journal     |  Mood / Sleep / Water    | Journal (textarea)     |
| Trends      |  side by side            |                        |
|             |                          |                        |
| Settings    |                          |                        |
| (Synced)    |                          |                        |
+-------------+--------------------------+------------------------+
```

Put the ring and date switcher in one header row. Use a 2-column grid with equal-height rows (`items-stretch`) so there are no ragged holes like the empty space under Tasks and Water in `lp-l-today.png`.

---

## Guided first run proposal

Trigger: no habits, no logs and no `onboarded` flag in settings. This becomes a full-screen 3-step flow replacing the Welcome card.

1. **"What should we call you?"** One text field with a "Skip" link. Below it: "Everything stays on this device until you choose to sync."
2. **"Pick a few things to track."** Starter habit chips, multi-select: Drink water, Read, Walk, Meditate, Stretch, Sleep by 11. Selecting creates habits with a sensible icon and colour. "Add my own" opens the form. Skip allowed.
3. **"Want a nudge?"** Two optional rows: Daily reminder (time picker on Android, otherwise "Available in the Android app") and "Sync across devices" (sign-in). Both have "Not now". Finish button: "Go to Today".

Empty states teach one thing each and point at the quickest action:
- Today, no habits: no Welcome card. Show a single template row, "Tap to add a habit, then tap here to check it off".
- Mood and sleep unlogged: face row with nothing selected and a helper line "Takes 5 seconds".
- Insights and Trends before 7 days: replace the grid of empty cards with one progress card, "Log 7 days to unlock trends. 2/7" and a 7-dot strip.
- Habit form: save returns to the previous screen and the new row animates in.
- Coach marks (shown once, dismissible): the "+" button ("Log anything fast") and the Check-in card ("Tap a face to log mood").

---

## Motion plan

All motion stays ease-out or critically damped spring, roughly 120 to 320ms, with `MotionConfig reducedMotion="user"` (already in `App.tsx`). Use transform and opacity only. Tokens: `DURATION.fast .16`, `.base .24`, `.slow .4`; `spring.snappy`, `spring.gentle`; `EASE_OUT`.

| Interaction | Animation | Duration / easing | Why it helps |
|---|---|---|---|
| Route change | `AnimatePresence mode="popLayout"`: outgoing fade, incoming fade + 8px rise. Direction-aware 16px slide between tabs by tab index | 160ms out, 240ms in, `EASE_OUT` | Shows where you moved in the tab order |
| Skeleton to content | Crossfade; skeletons match the final card height | 200ms ease-out | Removes the layout jump |
| Today card completion (card to summary) | `layout` + `AnimatePresence` height collapse to a one-line summary; summary text slides up 6px | `spring.gentle` | Communicates "done, move on" |
| Habit check-off | Circle fills with scale pop 0.85, 1.08, 1; check draws via path length (reuse `AnimatedCheck`); row fades to .7; streak ticks up (`TickNumber`) | 220ms `spring.snappy` | The most-repeated action should feel good |
| Habit/task row reorder, complete, delete | `layout` on rows inside `AnimatePresence initial={false}`. Completed tasks travel to the "Done" group via `layoutId`; deleted rows exit `x:-24, opacity 0, height 0` | `spring.snappy`; exit 180ms | Rows travel instead of teleporting |
| New list item (first habit, expense, task) | Enter `opacity 0, y 8, scale .98` to rest; the empty state fades out as the list fades in | 240ms | Empty to filled feels earned |
| Progress ring change | Animate stroke offset with a spring; centre value via `TickNumber`; at 100% a single soft pulse (scale 1 to 1.04 to 1) and a "Day complete" label fades in | `spring.gentle`; pulse 400ms | Reward without confetti |
| Ring popover (checklist) | Shared element: ring `layoutId="day-ring"` expands into the popover header | `spring.snappy` | Links ring to its explanation |
| Quick-add open | Bottom sheet on phone; scale-from-origin on desktop; grid tiles stagger 30ms | sheet `spring.gentle`; stagger 30ms | The + feels like the source |
| Quick-add menu to form | Tile shares `layoutId` with the form header; grid fades, form slides in 24px from the right; Back reverses | 240ms `EASE_OUT` | Keeps the step relationship |
| Water +1 | Number via `TickNumber`; ring arc eases; a drop rises 10px and fades; toast "+1 glass" with Undo | 200ms; toast 2.5s | Instant feedback without a sheet |
| Mood face select | Selected face scales 1.12 on spring; others dim to .6; caption cross-fades ("Good") | `spring.snappy` | Confirms what was recorded |
| 1-to-5 scale selection | Selected background slides between options with a shared `layoutId` | `spring.snappy` | Reuses the nav indicator pattern |
| Autosave | Tiny "Saved" check fades in for 1.2s at card top-right | 160ms in/out | Answers "did that save?" |
| Date switch | Content slides 20px in the direction of travel with a 120ms cross-fade; date label ticks vertically | 200ms `EASE_OUT` | Matches swipe direction |
| Tabs and segmented controls (Trends) | Underline or pill with `layoutId`; panels cross-fade with `AnimatePresence mode="wait"` | `spring.snappy` / 160ms | Already used in Health and Insights; unify via `ui/Tabs.tsx` |
| Charts on first view | Lines draw left to right (`pathLength`), bars grow from the baseline with 30ms stagger, once, when scrolled into view | 500ms `EASE_OUT` | Draws the eye without looping |
| Number tickers (stats, spend, streaks) | `TickNumber`/`CountUp` on change only, not again on remount | 400ms `EASE_OUT` | Shows direction of change |
| Button and row press | `whileTap={{ scale: .97 }}`; 44px minimum targets | 100ms | Tactile |
| Me page sections | Groups stagger in (24ms) | 200ms | Orients a long page |
| Haptics (native only) | Add `@capacitor/haptics`: `impact({style:'light'})` on habit check, water +1 and mood select; `notification({type:'success'})` on day complete; `selectionChanged()` on scale change. Gate with `Capacitor.isNativePlatform()`; keep the `navigator.vibrate` fallback for PWA | n/a | Replaces unreliable WebView vibrate |
| Reduced motion | Keep opacity fades; drop translate, scale and layout animation; haptics stay | n/a | Accessibility |

Do not add: looping pulses, parallax, confetti, glows or gradient shimmer (PLAN section 5 bans glows). Keep the skeleton shimmer as the only idle animation.

---

## Copy fixes

| Current | Better |
|---|---|
| Local only (sync pill) | Saved on this device (tap to sync across devices) |
| Welcome / "This is your day at a glance..." | Removed; replaced by the first-run flow |
| Add your first habit | Pick your first habit |
| Day complete (ring label, screen-reader only) | 3 of 5 done today |
| 35% (ring centre) | 3/5 |
| Quick add (FAB aria-label) | Add to today |
| Log workout | Workout |
| Expense | Spent money |
| Task | New task |
| New habit (in quick-add) | Moved to the Habits page |
| All tasks | Tasks > |
| Details (Spend) | Money > |
| Set a budget | Set a monthly budget |
| Write a line about today | How was today? (inline field) |
| Add a note (Mood) | Add details |
| Add a tag (placeholder) | Your own tag |
| Last night (Sleep) | Sleep last night |
| Right on your 8 h goal | Hit your 8 h goal (only after saved) |
| 0.33 h under your 8 h goal | 20 min short of 8 h |
| 7.67 h | 7 h 40 m |
| Overdue since 18 Nov - Low priority | Late (due 18 Nov) |
| Nothing due. Add something or enjoy the quiet. | No tasks for today |
| Habits done (Insights) | Habit completion |
| Spent (Insights) | Money spent |
| Insights | Trends |
| This week / Last week / This month / Last 3 months / This year | 7 days / 30 days / 90 days / Year (one shared set) |
| Your review - In plain words | This week in words |
| Longest streaks - Habits you are keeping up right now | Current streaks |
| Best day of the week - Average day score, last 90 days | Your best weekday |
| What shifts your mood | Mood and your tags |
| Health (nav) | Merged into Trends (Mood, Sleep) |
| More (nav) | Me |
| Your data (Settings) | Backup and export |
| Account and sync | Sign in and sync |
| Email me a sign-in link | Send sign-in link |
| Restore from a backup | Import backup |
| Spreadsheet export | Export as CSV |
| Make it yours, and keep your data safe. | Settings |
| Match device (theme) | System |
| Small things, done often. (Habits subtitle) | Your habits |

---

## Workstreams (independent, non-overlapping file ownership)

Every shared file is assigned to exactly one workstream. Other workstreams only import from it and must not edit it. If a stream needs a change in a file it does not own, it records a request to the owner in its PR description.

### WS-A: App shell, navigation, quick-add, Me/Settings (owner of `src/app/*` and `src/features/settings/*`)
Goal: new tabs (Today, Habits, +, Trends, Me), centre + button replacing the FAB, tappable sync pill, route transitions with AnimatePresence, Quick-add menu to form transition, haptics helper, Settings reorganised as the "Me" page with sign-in and reminders at the top.
Owns:
- `src/app/**` (Layout.tsx, QuickAddFab.tsx, registry.ts, feature.ts, SyncIndicator.tsx, App.tsx, NotFound.tsx, UpdatePrompt.tsx, selectedDate.ts, NativeEvents.tsx, backAction.ts, Placeholder.tsx and their tests)
- `src/features/settings/**`
- New `src/core/haptics.ts` (Capacitor Haptics wrapper exporting `tap()`, `success()`, `select()`)
- `package.json`, `package-lock.json` (add `@capacitor/haptics`), `android/**` sync output
Shared files edited: all of `src/app/*`, `src/core/haptics.ts`, `package.json`.
Nav placement: `feature.ts` gains an optional `nav.placement` field (`'tab' | 'me' | 'sidebar-only'`). WS-A also makes the one-line nav edit in each feature `index.ts` (nav entry only) as its first, tiny commit; other streams rebase onto it and must not touch the `nav:` line afterwards.
Quick-add entries (Water, Mood, Journal, Workout) are registered by the owning features in their own `index.ts` (WS-C and WS-D); WS-A only changes how the menu lays out and sequences them.

### WS-B: Today screen and first run (owner of `src/features/today/*`)
Goal: Today bands and collapse rules, tappable checklist ring, compact date strip, laptop 2-column layout, 3-step first-run flow, onboarding flag.
Owns:
- `src/features/today/**` (TodayPage, TodayGrid, DateSwitcher, WelcomeCard replaced by new `FirstRun/**`, today.logic and tests)
- `src/core/settings.ts` (add `onboarded: boolean`; sole owner)
- `src/ui/ProgressRing.tsx` and `src/ui/CountUp.tsx` (segmented ring and popover; sole owner, carved out of WS-E)
Shared files edited: `src/core/settings.ts`, `src/ui/ProgressRing.tsx`, `src/ui/CountUp.tsx`.
Widget grouping: WS-B keeps the id-to-band lookup inside `TodayGrid.tsx` (`{ habits:'do', 'tasks-today':'do', 'health-mood':'checkin', 'health-sleep':'checkin', 'health-water':'checkin', 'money-spend-today':'capture', 'journal-today':'capture' }`), so no feature `index.ts` needs a new field.

### WS-C: Check-in widgets and Trends (owner of `src/features/health/*` and `src/features/insights/*`)
Goal: unlogged states with no preselection, compact Mood, Sleep and Water widgets that collapse to a summary, Health merged into Trends with a shared range control, "7 days to unlock" empty state, paged history with delete inside the edit sheet, chart draw-in.
Owns:
- `src/features/health/**` (MoodWidget, SleepWidget, WaterWidget, HealthPage, HistoryList, EditSheets, SaveStatus, useAutosave, charts, InsightCards, index.ts apart from the `nav:` line)
- `src/features/insights/**` (InsightsPage becomes TrendsPage with Mood, Sleep, Habits and Money sub-views; `/insights` stays the route and `/health` redirects via a route entry in `health/index.ts`)
- New `src/features/health/water.actions.ts` exposing an instant "+1 glass" action, and a Water and Mood entry in its own `quickAdd` list.
Shared files edited: none outside its folders.
Dependency: consumes `src/ui/Tabs.tsx` and `src/ui/Scale.tsx` from WS-E.

### WS-D: Habits, Tasks, Journal, Money (owner of four feature folders)
Goal: habit rows as large checkboxes with 7-day strip and streak, "Edit order" mode, save returning to origin, inline Journal textarea card, row enter/exit/complete animations on tasks and expenses, chevron headers, 44px targets.
Owns:
- `src/features/habits/**`
- `src/features/tasks/**`
- `src/features/journal/**`
- `src/features/money/**`
Shared files edited: none. It consumes WS-E primitives (`AnimatedList`, `SectionHeader`) and WS-A's `haptics`. The Today cards for these features (HabitsToday, TasksToday, JournalToday, SpendToday) live in these folders, so WS-D owns them; WS-B owns only the layout around them.

### WS-E: Design system primitives and motion (owner of `src/ui/*` minus two files, and `src/styles/*`)
Goal: shared components and tokens others import: `AnimatedList` (AnimatePresence + layout wrapper), `Skeleton` crossfade, `Sheet` shared-origin, `Tabs` with layoutId and animated panels, `SectionHeader`, `SummaryRow`, `Toast` with Undo, `Chip` 44px, `Scale` with unselected state and sliding indicator, collapsible `Card`, press feedback utilities.
Owns:
- `src/ui/**` except `ProgressRing.tsx` and `CountUp.tsx` (WS-B)
- `src/ui/motionTokens.ts` (add `EASE_IN`, `STAGGER`, `PRESS`, `DURATION.instant`)
- `src/styles/tokens.css`, `src/styles/globals.css`
Shared files edited: `src/ui/*`, `src/styles/*`.
Sequencing: WS-E publishes stub components with final prop types first so WS-B, C and D can code against them. Changes are backward compatible; no existing prop is renamed.

### Conflict matrix

| Folder / file | Owner |
|---|---|
| `src/app/**`, `src/features/settings/**`, `src/core/haptics.ts`, `package.json`, `android/**` | WS-A |
| `src/features/today/**`, `src/core/settings.ts`, `src/ui/ProgressRing.tsx`, `src/ui/CountUp.tsx` | WS-B |
| `src/features/health/**`, `src/features/insights/**` | WS-C |
| `src/features/habits/**`, `tasks/**`, `journal/**`, `money/**` | WS-D |
| `src/ui/**` (rest), `src/styles/**` | WS-E |
| `src/core/**` (rest: db, repo, sync, dates, reminders) | nobody; read-only for this effort |

Merge order: WS-E stubs, then WS-A (nav, haptics, nav-line edits), then WS-B, C and D in parallel, then a polish pass.

### Priority order across the plan

1. #2 unlogged states, #1 Today grouping, #4 quick-add contents (WS-C, WS-B, WS-A)
2. #5 habit rows, #3 ring (WS-D, WS-B)
3. #7 nav and #6 Trends merge (WS-A, WS-C)
4. #8 first run (WS-B)
5. Motion plan rows, #9 and #10 (WS-E and everyone)

## Appendix: first-run task counts (phone)

| Task | Taps / steps found | Notes |
|---|---|---|
| Understand the app | Read the Welcome card, scroll | Card says "day at a glance" but sits above Tasks |
| Add a habit | 3 taps + typing (Add your first habit, Name, Save); lands on Habits list | Needs a tab tap to see it on Today |
| Check off a habit | 1 tap (not obvious) | Chip looks like a label |
| Log mood | 1 tap (face) | Energy already looks selected |
| Log sleep | 0 to 4 taps | Defaults shown but not saved; native time pickers |
| Water | 1 tap per glass | Fine, small + in a 3-part widget |
| Add an expense | FAB, Expense, amount, category, Add = 4 taps + typing | Eight category buttons plus "New category" |
| Add a task | Type in the inline field, Add = 1 tap + typing | Good |
| Journal line | Tap underlined link, lands on Journal page, type | 2 screens |
| Log yesterday | 1 tap on "<" in the date chip | Not obvious; swipe works but is undocumented |
| Find insights | Tab 3 | Empty state is a wall of dashes |
| Change theme | More, Settings, scroll, Theme (3 taps + scroll) | |
| Sign in / sync | More, Settings, scroll to Account | "Local only" pill does nothing |
| Set a reminder | More, Settings, scroll to Reminders | Text says Android app only; dead end in the browser |

Screenshot index (all in `docs/ux-audit/`): `p1-first-run-today*.png`, `p2-quickadd-menu.png`, `p3-more-sheet.png`, `p4-habits-empty.png`, `p5-habit-form.png`, `p6-insights-empty.png`, `p7-health-empty.png`, `p8-tasks-empty.png`, `p9-money-empty.png`, `p10-journal-empty.png`, `p11-settings.png`, `f1` to `f4` (habit and expense flow), `ph-l-*.png` (phone, seeded), `lp-l-*.png` (laptop, seeded).

# Daily, the native Android app

A Kotlin and Jetpack Compose rewrite of the Android app, built one screen at a time. The web app in
`../src` stays the version for laptops. The Capacitor app in `../android` stays the one to release
until this one covers every screen.

It has its own app id (`com.dailytracker.nativeapp`), so it installs next to the current app and
cannot touch that app's data. Needs Android 8 or newer.

## Build and test

Needs JDK 17 and the Android 35 SDK (path in `local.properties`).

    ./gradlew testDebugUnitTest assembleDebug

Sync needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the environment, as for the web build.
Without them everything stays on the phone.

## Where things are

- `core/`: storage. Rows keep the web app's JSON shape, so all 22 tables are stored, checked, synced
  and restored, including those without a screen yet. `Schema.kt` mirrors `src/core/schema.ts`.
- `sync/`: a port of `src/core/sync`. Same rules: last write wins, one cursor per table.
- `logic/`: the rules behind each screen, with no Android code. Mirrors `src/features`: `habits`,
  `badHabits`, `tasks`, `money` and `today`.
- `ui/`: Compose screens.

## Status

Done: Today, Habits (daily, weekly, quitting, statistics, pauses), Tasks, Money (expenses, income,
flow, recurring, budgets), backup import and export, sync.

Differences from the web app so far: the Habits screen logs today only (use Today for earlier days),
and there is no focus timer, streak medals or habit reminders. A reminder set on the web is kept.

Next: Trends, Weight, Medicines, Cycle, Workouts, Steps, Focus, reminders, widgets, Health Connect,
app lock, Google sign-in, release signing.

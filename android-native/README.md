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
- `logic/`: streaks, due habits and the day's totals. Mirrors `src/features/habits` and `today`.
- `ui/`: Compose screens.

## Status

Done: Today (mood, habits, tasks, water, sleep with naps, journal), backup import and export, sync.
Next: Habits, Tasks, Money, Trends, Weight, Medicines, Cycle, Focus, reminders, widgets, Health
Connect, app lock, Google sign-in, release signing.

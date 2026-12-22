# Daily Tracker for Android

A Kotlin and Jetpack Compose app. The web app in `../src` is the version for laptops; the two share one data
shape and sync with each other. This replaced the earlier shell around the web page in version 1.0: it updates
that version in place and brings its data over (`core/Move.kt`, `phone/OldVersion.kt`). Needs Android 8 or newer.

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
- `ui/`: Compose screens. `Glass.kt` is the look (backdrop and frosted cards), `Scene.kt` the garden behind
  the greeting, `Delight.kt` the water glass, faces, slider and confetti, `Press.kt` the soft press.
- `phone/`: reminders, the widget, step counting and Health Connect.

## Release build

    ./gradlew assembleRelease

It is signed when `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_ALIAS` are set, as in
`.github/workflows/android.yml`. Judge smoothness only on this build: debug builds stutter.

## Status

Done: Today, Habits, Trends, Tasks, Money, Journal, Weight, Medicines, Cycle, workouts, focus timer, quick
add, reminders, app lock, four home-screen widgets, Google sign-in, phone steps, Health Connect, backup, sync by email code.

In the old version but not here yet: weather, weight file import and chart zoom, the month recap and "what affects what" cards,
streak medals, choosing what the big widget shows, and logging earlier days from the Habits screen.

Never tried on real hardware: the step counter, reading from Health Connect, fingerprint unlock, and sync with
the real server.

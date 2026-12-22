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
- `ui/`: Compose screens. `Glass.kt` is the look (backdrop and frosted cards), `Scene.kt` the garden behind
  the greeting, `Delight.kt` the water glass, faces, slider and confetti, `Press.kt` the soft press.
- `phone/`: reminders, the widget, step counting and Health Connect.

## Release build

    ./gradlew assembleRelease

It is signed when `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_ALIAS` are set, as for
the current app. Judge smoothness only on this build: debug builds stutter.

## Status

Done: Today, Habits, Trends, Tasks, Money, Journal, Weight, Medicines, Cycle, workouts, focus timer, quick
add, reminders, app lock, one home-screen widget, phone steps, Health Connect, backup, sync by email code.

Not here yet: Google sign-in (its return link would clash with the current app while both are installed),
weather, weight file import and chart zoom, the month recap and "what affects what" cards, mood tags and notes
when logging, streak medals, the extra widgets, and logging earlier days from the Habits screen.

Never tried on real hardware: the step counter, reading from Health Connect, fingerprint unlock, and sync with
the real server.

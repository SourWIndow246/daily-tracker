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
- `ui/`: Compose screens. `Theme.kt` is the look (the web app's colours and type), `Glass.kt` the cards over the sky, `SkyHeader.kt` the sky on
  Today, `IslandBar.kt` the floating bar at the bottom, `Lines.kt` the line icons, `Delight.kt` the 1 to 5 scale and the small celebration, `Medal.kt` the streak medals.
- Trends and the money analysis: `logic/Areas.kt` and `logic/MoneyStudy.kt` work out the numbers, `logic/Tips.kt` the suggestions,
  `ui/StudyViews.kt` and `ui/MoneyStudyView.kt` draw them. Periods are compared only when the earlier one was logged from its start.
- `phone/`: reminders, the widgets, weather, step counting and Health Connect. `Widget.kt` lays out each widget for the size it has, `WidgetArt.kt` draws
  its pictures and big numbers (a home screen cannot use the app's fonts), and `logic/WidgetRows.kt` decides what they say. The pictures in the
  launcher's widget list are `res/drawable-nodpi/preview_*.webp`, with dark ones in `drawable-night-nodpi`.
- Mockset, the exam practice app: `phone/Mockset.kt` reads its finished tests and exam dates each time the app is opened, if the person
  switched sharing on there, and `logic/Mockset.kt` turns them into focus sessions and tasks. Mockset only answers an app with this
  app's id and signature, so a debug build talks to a debug build.
- `widget/`: the widget class names of the old app. Never rename them, or widgets already on a home screen disappear.

## Release build

    ./gradlew assembleRelease

It is signed when `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_ALIAS` are set, as in
`.github/workflows/android.yml`. Judge smoothness only on this build: debug builds stutter.

## Status

Done: Today, Habits, Trends, Tasks, Money, Journal, Weight, Medicines, Cycle, workouts, focus timer, quick
add, reminders, app lock, eight home-screen widgets (Today, Habits, Your day, Water, Spending, Steps, Mood, Quick add), Google sign-in, phone steps, Health Connect, backup, sync by email code.

Also done: weather, weight file import, chart zoom, the month recap, "what affects what", streak medals, choosing what
the Your day widget shows, and logging earlier days from the Habits screen.

`ParityTest.kt` compares the weight file import, "what affects what", the month recap, the weather, the sky and the medals with
`golden.json`, which `src/parity.test.ts` checks against the web app. The other shared rules have tests of their own on each side.
Reminders, measured steps and sleep, and the widgets exist only in this app and are tested only here.

Never tried on real hardware: the step counter, reading from Health Connect, fingerprint unlock, and sync with
the real server.

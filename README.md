# Daily Tracker

An offline-first PWA (with an Android app) for logging your day (habits, mood, sleep, water, money, tasks, journal) on phone and laptop. See [docs/PLAN.md](docs/PLAN.md) for the plan and [docs/MASTER_PROMPT.md](docs/MASTER_PROMPT.md) for the build contracts.

## Setup

```bash
npm install
cp .env.example .env.local   # optional: Supabase URL + anon key (sync is added later)
npm run dev
```

## Scripts

| Script              | What it does                                         |
| ------------------- | ---------------------------------------------------- |
| `npm run dev`       | Vite dev server                                      |
| `npm run build`     | Type-check, then production build + service worker   |
| `npm run preview`   | Serve `dist/` on http://localhost:4173               |
| `npm run typecheck` | `tsc -b --noEmit` (strict)                           |
| `npm run lint`      | ESLint (typescript-eslint, react-hooks, jsx-a11y)    |
| `npm run format`    | Prettier                                             |
| `npm test`          | Vitest (watch); add `-- --run` for one pass          |
| `npm run coverage`  | Vitest with v8 coverage                              |
| `npm run e2e`       | Playwright (`mobile` 375x812 and `desktop` 1280x800) |

## Folder map

```
src/
  app/        shell: App, Layout, registry, providers, quick-add, sync indicator
  core/       types, zod schema, Dexie db, repo (all data access), dates, settings, sync bus/status
  ui/         design-system components (Button, Sheet, Scale, Heatmap, Toast, ...)
  features/   one folder per feature; each exports `module: FeatureModule` from index.ts
  styles/     tokens.css (design tokens), globals.css (Tailwind v4 theme + base)
  test/       Vitest setup (jest-dom, fake-indexeddb)
tests/e2e/    Playwright specs
scripts/      make-icons.mjs (PWA icons), make-android-icons.mjs (launcher icons and splash)
android/      Capacitor Android project (committed; build outputs are ignored)
docs/         plan, master prompt, per-agent briefs
```

## Conventions

- Data goes through `src/core/repo.ts` only; dates are local `YYYY-MM-DD` keys from `src/core/dates.ts`.
- Use `ui/` components and the CSS tokens; no hard-coded colours.
- A feature plugs in by exporting a `FeatureModule` (routes, nav, today widgets, quick-add, insight cards) from `src/features/<id>/index.ts`.

## Android app

A native Android shell (Capacitor 8) around the same web app: it ships its own copy of the files, works offline, syncs through the same Supabase project, and adds daily reminders. The APK is built in the cloud by GitHub Actions; you do not need Java or the Android SDK on your PC.

### Phone step tracking

On a phone with a step counter or step detector, open **Me → Goals and units → Phone step tracking** and choose **Start counting steps**. Allow physical activity when Android asks. Carry the phone to record steps, including while the screen is off. The daily total appears on **Today**. Stop tracking from the same settings screen. After restarting the phone, reopen Daily Tracker to resume counting.

The tracker works offline. Before releasing a build with cloud sync, apply [the phone step migration](supabase/migrations/0008_phone_sensor_steps.sql) to the target Supabase project.

### Cut a release

```bash
# bump "version" in package.json if you like, commit, then:
git tag v0.2.0 && git push --tags
```

The **Android APK** workflow (`.github/workflows/android.yml`) runs the unit tests, builds the web app, builds and signs the APK, verifies the signature and attaches `daily-tracker-0.2.0.apk` to a GitHub Release. You can also run it from the Actions tab ("Run workflow") and download the `daily-tracker-apk` artifact. `versionName` comes from the tag, `versionCode` from the run number.

### Install on your phone

1. Open the repo's **Releases** page on your phone and download the newest `daily-tracker-x.y.z.apk`.
2. Open the file. Android asks to allow installs from this source (Chrome, Files, ...): allow it once, then install. Updating later is the same steps; it installs over the old version because every release uses the same signing key.

### One-time repo setup

| Kind     | Name                        | Value                                                  |
| -------- | --------------------------- | ------------------------------------------------------ |
| Secret   | `ANDROID_KEYSTORE_BASE64`   | the keystore file, base64-encoded (one line)           |
| Secret   | `ANDROID_KEYSTORE_PASSWORD` | the keystore password (also used for the key)          |
| Secret   | `ANDROID_KEY_ALIAS`         | the key alias                                          |
| Variable | `VITE_SUPABASE_URL`         | same public values as the web deploy                   |
| Variable | `VITE_SUPABASE_ANON_KEY`    | the publishable (anon) key, never a secret/service key |

The build also sets `VITE_PUBLIC_SITE_URL=https://daily-tracker-527.pages.dev`, which is where emailed sign-in links point (the app itself runs on `https://localhost` inside the phone).

**The signing key lives outside the repo, at `C:\Users\surya\daily-tracker-signing`. Back it up** (password manager plus a second copy). It is a PKCS12 keystore (`.p12`). If it is lost you can never update the installed app; you would have to uninstall and reinstall, and the local data on the phone would be lost unless it had synced. The repo's ignore rules keep `*.jks`, `*.keystore` and `*.p12` out of git. To make the base64 secret on Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\Users\surya\daily-tracker-signing\<file>.p12")) | Set-Clipboard`.

### Sign in with the code from the email (web and app)

Signing in sends an email. On the web you can still click the link. In the Android app the link would open the browser, not the app, so after sending it you type the code from the same email into **Or enter the code from the email** (6 to 10 digits are accepted). In the Supabase dashboard go to Authentication, Email Templates, **Magic Link** and make sure the template includes `{{ .Token }}`, for example:

```html
<h2>Your Daily Tracker sign-in</h2>
<p>Your code: <strong>{{ .Token }}</strong></p>
<p>Or <a href="{{ .ConfirmationURL }}">click here to sign in</a> in your browser.</p>
```

Also check Authentication, URL Configuration: `https://daily-tracker-527.pages.dev` must be in the Redirect URLs list.

### Reminders

Settings, **Reminders** (Android app only; the web shows a note): up to three daily reminders, each with a name, a time and an on/off switch. They start off. Turning one on asks for notification permission (Android 13+); if you refuse, the switch stays off and the app tells you where to enable it. Reminders are stored on the phone only (they are not synced or included in exports) and are re-armed every time the app starts and after a reboot. They are inexact daily alarms: Android may deliver one a few minutes late in battery-saver mode. The app deliberately does not request the exact-alarm permission. Tapping a reminder opens the app on Today.

### Local development

```bash
npm run cap:sync                      # build the web app and copy it into android/
node scripts/make-android-icons.mjs   # regenerate launcher icons and splash screens
```

Open `android/` in Android Studio to run on a device or emulator. Without the `ANDROID_KEYSTORE_*` variables a release build is simply left unsigned, so debug builds need no setup.

## Deploy

Live at **https://daily-tracker-527.pages.dev** (Cloudflare Pages project `daily-tracker`).

1. Put the public Supabase config in `.env.production.local` (gitignored):
   `VITE_SUPABASE_URL=...` and `VITE_SUPABASE_ANON_KEY=sb_publishable_...` (never a secret/service-role key).
2. `npx wrangler@4 login` once, then `npm run deploy` (builds and uploads `dist/`, including `_headers`).

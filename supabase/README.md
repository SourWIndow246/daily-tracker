# Supabase setup (optional cloud sync)

The app works fully offline without any of this. Do these steps only if you want your data on more than one device.

## 1. Create a project

1. Sign in at [supabase.com](https://supabase.com) and create a new project. Pick a region near you and save the database password in your password manager.
2. Wait for the project to finish provisioning.

## 2. Create the tables

Open **SQL editor** and run every file in [`migrations/`](migrations/) in order, from `0001_init.sql` to the last one, each once. Together they create one table per synced table, turn on row-level security with owner-only policies, and add a small trigger that stamps a server-side sync cursor and keeps the newer copy when a stale write arrives (the stale device then re-pulls the winner).

With the Supabase CLI instead: `supabase link --project-ref <ref>` then `supabase db push`, which applies only the ones still missing.

After an update of the app, run the migrations it added **before** using it. Until then the new tracker stays on each device and the sync status says "Partly synced"; the rest keeps syncing.

## 3. Allow email sign-in, then lock sign-up

1. **Authentication > Providers > Email**: keep it enabled. The app uses a magic link (one-time email link), so no password is stored.
2. **Authentication > URL configuration**:
   - **Site URL**: your production address, for example `https://daily.example.com`.
   - **Redirect URLs**: exactly your production origin plus `http://localhost:4173` and `http://localhost:5173` (preview and dev), and `dailytracker://auth-callback`, which Google sign-in in the Android app comes back to. No wildcards. The app sends the sign-in link back to the page you are on, so every address you use must be listed, and nothing else should be.
3. The built-in mail sender is rate limited (a few emails per hour). Fine for one person; configure your own SMTP if you hit the limit.

> **IMPORTANT, do this right after you have signed in once.** This is a personal app, and the public anon key in the bundle lets anyone who finds your project URL ask for a sign-up link.
>
> 1. Sign in once with your own email so your account exists.
> 2. **Authentication > Sign In / Providers**: turn **OFF** "Allow new users to sign up".
> 3. Keep **"Allow anonymous sign-ins" OFF**.
>
> Row-level security already stops other accounts reading your rows, but closing sign-up stops strangers creating accounts and storing data in your project at all.

## 4. Point the app at it

In **Project settings > API**, copy the **Project URL** and the **anon / publishable key** into `.env.local` at the repo root:

```bash
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon or publishable key>
```

Restart `npm run dev`. Without these two variables the app stays in local-only mode (the status chip says "Local only") and nothing breaks.

> **Never** put the service-role (secret) key in `.env.local`, in client code, or in a `VITE_` variable. Anything starting with `VITE_` is baked into the public bundle. The anon key is meant to be public because row-level security, not secrecy, protects the data. The app refuses to start sync if it is handed a secret-looking key.

## 5. Check the security model

`tests/rls.sql` proves that user B cannot read, change, delete or hijack user A's rows (expenses, journal and mood logs), that A cannot hand a row to B, that the anonymous role gets nothing, that every table has forced RLS and exactly four policies, that `sync_guard` is not `security definer`, and that a stale write keeps the stored content while still bumping `synced_at`.

Run it on a **scratch or local** project (it creates two throwaway users and ends with `ROLLBACK`). It must run as the Supabase `postgres` role (the one the CLI and the SQL editor use: it bypasses RLS and may write to `auth.users`); an ordinary app role will fail on the fixtures.

```bash
supabase db reset                                   # local stack only
psql -v ON_ERROR_STOP=1 "$(supabase status -o env | grep DB_URL | cut -d= -f2- | tr -d '"')" -f supabase/tests/rls.sql
```

`-v ON_ERROR_STOP=1` makes psql stop at the first failed assertion. Seeing `NOTICE: RLS checks passed` means every assertion held.

## How sync maps to the database

| Local table       | Postgres table       |
| ----------------- | -------------------- |
| habits            | `habits`             |
| habitLogs         | `habit_logs`         |
| moodLogs          | `mood_logs`          |
| sleepLogs         | `sleep_logs`         |
| waterLogs         | `water_logs`         |
| workouts          | `workouts`           |
| expenses          | `expenses`           |
| budgets           | `budgets`            |
| tasks             | `tasks`              |
| journal           | `journal`            |
| weightLogs        | `weight_logs`        |
| periodLogs        | `period_logs`        |
| badHabits         | `bad_habits`         |
| badHabitLogs      | `bad_habit_logs`     |
| pauses            | `pauses`             |
| stepLogs          | `step_logs`          |
| medications       | `medications`        |
| medLogs           | `med_logs`           |
| focusSessions     | `focus_sessions`     |
| recurringExpenses | `recurring_expenses` |
| incomes           | `incomes`            |
| naps              | `naps`               |

Column names are snake_case versions of the app's field names (`createdAt` becomes `created_at`); `order` is stored as `sort_order` and a pause's `from` as `from_date`, because both are reserved words. Money is stored in paise (integer minor units), always INR.

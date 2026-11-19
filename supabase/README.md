# Supabase setup (optional cloud sync)

The app works fully offline without any of this. Do these steps only if you want your data on more than one device.

## 1. Create a project

1. Sign in at [supabase.com](https://supabase.com) and create a new project. Pick a region near you and save the database password in your password manager.
2. Wait for the project to finish provisioning.

## 2. Create the tables

Open **SQL editor**, paste the contents of [`migrations/0001_init.sql`](migrations/0001_init.sql), and run it. It creates one table per synced table, turns on row-level security with owner-only policies, and adds a small trigger that stamps a server-side sync cursor and ignores stale writes.

With the Supabase CLI instead: `supabase link --project-ref <ref>` then `supabase db push`.

## 3. Allow email sign-in

1. **Authentication > Providers > Email**: keep it enabled. The app uses a magic link (one-time email link), so no password is stored.
2. **Authentication > URL configuration**:
   - **Site URL**: your production address, for example `https://daily.example.com`.
   - **Redirect URLs**: add `http://localhost:5173` (dev) and your production address. The app sends the sign-in link back to the page you are on, so every address you use must be listed.
3. The built-in mail sender is rate limited (a few emails per hour). Fine for one person; configure your own SMTP if you hit the limit.

## 4. Point the app at it

In **Project settings > API**, copy the **Project URL** and the **anon / publishable key** into `.env.local` at the repo root:

```bash
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon or publishable key>
```

Restart `npm run dev`. Without these two variables the app stays in local-only mode (the status chip says "Local only") and nothing breaks.

> **Never** put the service-role (secret) key in `.env.local`, in client code, or in a `VITE_` variable. Anything starting with `VITE_` is baked into the public bundle. The anon key is meant to be public because row-level security, not secrecy, protects the data. The app refuses to start sync if it is handed a secret-looking key.

## 5. Check the security model

`tests/rls.sql` proves that user B cannot read, change, delete or hijack user A's rows and that the anonymous role gets nothing. Run it on a **scratch or local** project (it creates two throwaway users and ends with `ROLLBACK`):

```bash
supabase db reset                                   # local stack only
psql "$(supabase status -o env | grep DB_URL | cut -d= -f2- | tr -d '"')" -f supabase/tests/rls.sql
```

Seeing `NOTICE: RLS checks passed` means every assertion held.

## How sync maps to the database

| Local table | Postgres table |
| ----------- | -------------- |
| habits      | `habits`       |
| habitLogs   | `habit_logs`   |
| moodLogs    | `mood_logs`    |
| sleepLogs   | `sleep_logs`   |
| waterLogs   | `water_logs`   |
| workouts    | `workouts`     |
| expenses    | `expenses`     |
| budgets     | `budgets`      |
| tasks       | `tasks`        |
| journal     | `journal`      |

Column names are snake_case versions of the app's field names (`createdAt` becomes `created_at`); `order` is stored as `sort_order` because `order` is a reserved word. Money is stored in paise (integer minor units), always INR.

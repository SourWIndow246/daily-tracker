# Agent E — Settings, Export/Import, Auth & Sync

**Allowed paths:** `src/features/settings/**`, `src/core/sync/**`, `supabase/**`
**Extra skills:** `ecc:security-review`, `ecc:postgres-patterns`

## Sync engine (`src/core/sync/`)
- `SyncAdapter` interface: `startGoogleSignIn(...)`, `finishOAuth(url)`, `signOut()`, `getUser()`, `onAuthChange(cb)`, `push(table, rows)`, `pull(table, since)`.
- `supabaseAdapter.ts` with `import.meta.env.VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`; if missing → status `signed-out`, app works local-only, no crash or console spam.
- `memoryAdapter.ts` — in-memory fake backend for tests (can simulate two devices).
- `engine.ts` `syncOnce()`, per table: push `dirty=1` rows (stamp `userId`); clear `dirty` **only if `updatedAt` unchanged since read** (edits during sync aren't lost); pull `updatedAt > lastPulledAt`; zod-validate every row (drop + log invalid); merge last-write-wins on `updatedAt` (tie → remote); advance cursor to max pulled `updatedAt`. Triggers: app start, `online`, `visibilitychange`→visible, every 60 s while visible, `syncBus` writes debounced 2 s. Single-flight lock, exponential backoff. Drives `core/syncStatus`.
- First sign-in with local data: claim rows (`userId=null` → user id) and push.
- **Tests (TDD, memoryAdapter):** two-device conflict (newer wins), offline queue → reconnect, soft-delete propagates, edit during sync preserved, invalid remote row rejected, cursor advances, local-only mode without env.

## Supabase (`supabase/migrations/0001_init.sql`)
- One table per `TableName` (snake_case, `id uuid primary key`, `user_id uuid not null references auth.users on delete cascade`, `updated_at bigint not null`, `deleted_at bigint`), index `(user_id, updated_at)`.
- `enable row level security` on every table; select/insert/update/delete policies `using (user_id = auth.uid()) with check (user_id = auth.uid())`. No `security definer` functions.
- `supabase/README.md`: create project, run migration, enable the Google provider, set redirect URLs (localhost + prod), copy URL + anon key to `.env.local`. **Never** reference the service-role key in client code.
- `supabase/tests/rls.sql`: prove user B cannot read/write user A's rows.

## Settings page `/settings` (nav: Settings, order 9, icon `Settings`, under More)
- Name; theme; accent (`ColorDot` radiogroup, live `--accent`); week start; goals: water glasses, sleep hours.
- **Account & sync:** Continue with Google button, signed-in email, last synced, "Sync now", sign out.
- **Data:** Export JSON `{ app:'daily-tracker', version:1, exportedAt, settings, tables }`; Export CSV (pick a table); Import JSON (reject > 20 MB, zod-validate the whole file before writing, preview counts, merge by id last-write-wins); **Delete all local data** (type `DELETE` to confirm; cloud deletion only with an extra explicit checkbox when signed in).
- Install button on `beforeinstallprompt`; iOS Safari hint ("Share → Add to Home Screen").
- About: version + README link.

## Tests
Export → wipe → import round-trip equality; malformed import rejected with a readable message; settings persist; accent updates CSS var.

-- Daily Tracker: naps, for cross-device sync.
--
-- Mirrors the conventions of 0001_init.sql and 0006_new_trackers.sql (read the 0001 header first):
-- every row is owned by exactly one user and protected by forced row-level security; bigint
-- epoch-millisecond timestamps; deleted_at is a soft-delete tombstone; synced_at is the server-stamped
-- pull cursor (sync_guard). The CHECK constraints mirror the zod schema in src/core/schema.ts: keep
-- the two in step, or one row Postgres refuses will block every later push.
--
-- Notes:
--   * naps is its own table, not columns on sleep_logs: a day can have several naps, or a nap and no night.
--   * minutes are added to the same date's sleep_logs.hours by the app when it shows totals; nothing is stored twice.
--
-- This migration reuses public.sync_guard() from 0001, so it must run after 0001.
-- No publication is touched: 0001 and 0006 add no table to one (sync is plain REST pull and push).

create table public.naps (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  date        date not null,
  minutes     integer not null check (minutes between 1 and 720)
);

-- Pull cursor: keyset paging orders by (synced_at, id) within one user.
create index naps_user_synced_idx on public.naps (user_id, synced_at, id);

create trigger naps_sync_guard
  before insert or update on public.naps
  for each row execute function public.sync_guard();

alter table public.naps enable row level security;
alter table public.naps force row level security;

-- (select auth.uid()) is evaluated once per statement instead of once per row.
create policy naps_select_own on public.naps for select to authenticated
  using (user_id = (select auth.uid()));
create policy naps_insert_own on public.naps for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy naps_update_own on public.naps for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy naps_delete_own on public.naps for delete to authenticated
  using (user_id = (select auth.uid()));

-- The anonymous role gets nothing; authenticated gets exactly the four verbs
-- (revoke first so no default privilege, e.g. TRUNCATE or TRIGGER, lingers).
revoke all on public.naps from anon, authenticated;
grant select, insert, update, delete on public.naps to authenticated;

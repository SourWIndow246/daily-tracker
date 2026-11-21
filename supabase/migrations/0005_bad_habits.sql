-- Daily Tracker: bad habits (things the person is trying to stop) and their clean-day log, for
-- cross-device sync.
--
-- Mirrors the conventions of 0001_init.sql and 0004_period_logs.sql (read the 0001 header first):
-- every row is owned by exactly one user and protected by forced row-level security; bigint
-- epoch-millisecond timestamps; deleted_at is a soft-delete tombstone; synced_at is the server-stamped
-- pull cursor (sync_guard).
--
-- A bad_habit_logs row with clean = true means "I stayed clean on this day". The app keeps one live
-- row per habit and day (like habit_logs), so there is no unique constraint on
-- (user_id, bad_habit_id, date): devices that logged the same day before they met are merged by the
-- app. bad_habit_id is not a foreign key, for the same reason habit_logs.habit_id is not: rows
-- arrive in any order and a habit may be deleted before its logs are pruned.
--
-- This migration reuses public.sync_guard() from 0001, so it must run after 0001.

create table public.bad_habits (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  name        text not null check (char_length(name) between 1 and 80),
  note        text check (char_length(note) <= 5000),
  archived    boolean not null default false,
  sort_order  double precision not null default 0
);

create table public.bad_habit_logs (
  id            uuid primary key,
  user_id       uuid not null references auth.users on delete cascade,
  created_at    bigint not null,
  updated_at    bigint not null,
  deleted_at    bigint,
  synced_at     bigint not null default 0,
  bad_habit_id  uuid not null,
  date          date not null,
  clean         boolean not null
);

-- Pull cursor: keyset paging orders by (synced_at, id) within one user.
create index bad_habits_user_synced_idx on public.bad_habits (user_id, synced_at, id);
create index bad_habit_logs_user_synced_idx on public.bad_habit_logs (user_id, synced_at, id);

create trigger bad_habits_sync_guard
  before insert or update on public.bad_habits
  for each row execute function public.sync_guard();
create trigger bad_habit_logs_sync_guard
  before insert or update on public.bad_habit_logs
  for each row execute function public.sync_guard();

alter table public.bad_habits enable row level security;
alter table public.bad_habits force row level security;
alter table public.bad_habit_logs enable row level security;
alter table public.bad_habit_logs force row level security;

-- (select auth.uid()) is evaluated once per statement instead of once per row.
create policy bad_habits_select_own on public.bad_habits for select to authenticated
  using (user_id = (select auth.uid()));
create policy bad_habits_insert_own on public.bad_habits for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy bad_habits_update_own on public.bad_habits for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy bad_habits_delete_own on public.bad_habits for delete to authenticated
  using (user_id = (select auth.uid()));

create policy bad_habit_logs_select_own on public.bad_habit_logs for select to authenticated
  using (user_id = (select auth.uid()));
create policy bad_habit_logs_insert_own on public.bad_habit_logs for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy bad_habit_logs_update_own on public.bad_habit_logs for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy bad_habit_logs_delete_own on public.bad_habit_logs for delete to authenticated
  using (user_id = (select auth.uid()));

-- The anonymous role gets nothing; authenticated gets exactly the four verbs
-- (revoke first so no default privilege, e.g. TRUNCATE or TRIGGER, lingers).
revoke all on public.bad_habits from anon, authenticated;
grant select, insert, update, delete on public.bad_habits to authenticated;
revoke all on public.bad_habit_logs from anon, authenticated;
grant select, insert, update, delete on public.bad_habit_logs to authenticated;

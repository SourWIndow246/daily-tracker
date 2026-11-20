-- Daily Tracker: body-weight log for cross-device sync.
--
-- Mirrors the conventions of 0001_init.sql (read its header first): one row per weighing, owned by
-- exactly one user, protected by forced row-level security; bigint epoch-millisecond timestamps;
-- deleted_at is a soft-delete tombstone; synced_at is the server-stamped pull cursor (sync_guard).
-- Several rows per day are allowed (the app shows the latest as the day's value), so there is no
-- unique constraint on (user_id, date).
--
-- Weights are always stored in kilograms; the app converts to the viewer's unit (kg or lb) for display.
-- This migration reuses public.sync_guard() from 0001, so it must run after 0001.

create table public.weight_logs (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  date        date not null,
  time        text check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  weight_kg   double precision not null check (weight_kg between 1 and 1000),
  note        text check (char_length(note) <= 5000),
  source      text check (source in ('manual', 'import'))
);

-- Pull cursor: keyset paging orders by (synced_at, id) within one user.
create index weight_logs_user_synced_idx on public.weight_logs (user_id, synced_at, id);

create trigger weight_logs_sync_guard
  before insert or update on public.weight_logs
  for each row execute function public.sync_guard();

alter table public.weight_logs enable row level security;
alter table public.weight_logs force row level security;

-- (select auth.uid()) is evaluated once per statement instead of once per row.
create policy weight_logs_select_own on public.weight_logs for select to authenticated
  using (user_id = (select auth.uid()));
create policy weight_logs_insert_own on public.weight_logs for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy weight_logs_update_own on public.weight_logs for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy weight_logs_delete_own on public.weight_logs for delete to authenticated
  using (user_id = (select auth.uid()));

-- The anonymous role gets nothing; authenticated gets exactly the four verbs
-- (revoke first so no default privilege, e.g. TRUNCATE or TRIGGER, lingers).
revoke all on public.weight_logs from anon, authenticated;
grant select, insert, update, delete on public.weight_logs to authenticated;

-- Daily Tracker: menstrual-cycle log for cross-device sync.
--
-- Mirrors the conventions of 0001_init.sql and 0002_weight.sql (read the 0001 header first): one row
-- per logged day, owned by exactly one user, protected by forced row-level security; bigint
-- epoch-millisecond timestamps; deleted_at is a soft-delete tombstone; synced_at is the server-stamped
-- pull cursor (sync_guard).
--
-- This is sensitive health data. It only reaches this table when the person has signed in to sync;
-- row-level security means nobody else, including other signed-in users, can read it.
--
-- The app keeps one live row per day (like mood_logs), so there is no unique constraint on
-- (user_id, date): devices that logged the same day before they met are merged by the app on pull.
--
-- Flow and symptoms are fixed lists, checked here so a bad value cannot block later pushes.
-- This migration reuses public.sync_guard() from 0001, so it must run after 0001.

create table public.period_logs (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  date        date not null,
  flow        text not null check (flow in ('spotting', 'light', 'medium', 'heavy')),
  symptoms    jsonb not null default '[]'::jsonb
              check (
                jsonb_typeof(symptoms) = 'array'
                and jsonb_array_length(symptoms) <= 7
                and symptoms <@ '["cramps","headache","bloating","mood_swings","tender_breasts","acne","tired"]'::jsonb
              ),
  note        text check (char_length(note) <= 5000)
);

-- Pull cursor: keyset paging orders by (synced_at, id) within one user.
create index period_logs_user_synced_idx on public.period_logs (user_id, synced_at, id);

create trigger period_logs_sync_guard
  before insert or update on public.period_logs
  for each row execute function public.sync_guard();

alter table public.period_logs enable row level security;
alter table public.period_logs force row level security;

-- (select auth.uid()) is evaluated once per statement instead of once per row.
create policy period_logs_select_own on public.period_logs for select to authenticated
  using (user_id = (select auth.uid()));
create policy period_logs_insert_own on public.period_logs for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy period_logs_update_own on public.period_logs for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy period_logs_delete_own on public.period_logs for delete to authenticated
  using (user_id = (select auth.uid()));

-- The anonymous role gets nothing; authenticated gets exactly the four verbs
-- (revoke first so no default privilege, e.g. TRUNCATE or TRIGGER, lingers).
revoke all on public.period_logs from anon, authenticated;
grant select, insert, update, delete on public.period_logs to authenticated;

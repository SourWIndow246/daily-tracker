-- Daily Tracker: new trackers (pauses, steps, medications and their dose log, focus sessions,
-- recurring expenses) plus new optional columns on habits, habit_logs, sleep_logs, weight_logs and
-- expenses, for cross-device sync.
--
-- Mirrors the conventions of 0001_init.sql and 0005_bad_habits.sql (read the 0001 header first):
-- every row is owned by exactly one user and protected by forced row-level security; bigint
-- epoch-millisecond timestamps; deleted_at is a soft-delete tombstone; synced_at is the server-stamped
-- pull cursor (sync_guard). The CHECK constraints mirror the zod schemas in src/core/schema.ts: keep
-- the two in step, or one row Postgres refuses will block every later push.
--
-- Notes on the tables:
--   * pauses: days in [from_date, until] are neutral for habit streaks; until null = still paused.
--     The app field `from` is stored as from_date because FROM is a reserved word.
--   * step_logs: the app keeps one live row per day (like water_logs), so there is no unique
--     constraint on (user_id, date): devices that logged the same day before they met are merged by
--     the app.
--   * med_logs: one live row per medication, date and slot, kept by the app like habit_logs.
--     medication_id is not a foreign key, for the same reason habit_logs.habit_id is not: rows arrive
--     in any order and a medication may be deleted before its logs are pruned. slot indexes
--     medications.times.
--   * focus_sessions.task_id and expenses.recurring_id are not foreign keys either.
--   * expenses.recurring_id: at most one live expense per recurring expense per calendar month is
--     enforced by the app's posting code, not here.
--
-- This migration reuses public.sync_guard() from 0001, so it must run after 0001 (and 0002 and 0005).

-- ---------------------------------------------------------------------------------------------
-- Helpers for the array CHECK constraints (pure, not security definer)
-- ---------------------------------------------------------------------------------------------

-- True when no element repeats.
create function public.smallints_distinct(a smallint[]) returns boolean
  language sql immutable parallel safe set search_path = ''
  as $$ select (select count(distinct x) from unnest(a) as x) = coalesce(cardinality(a), 0) $$;

-- True for 1 to 6 valid HH:mm strings in strictly ascending order.
create function public.med_times_valid(t text[]) returns boolean
  language sql immutable parallel safe set search_path = ''
  as $$
    select coalesce(array_ndims(t) = 1 and cardinality(t) between 1 and 6, false)
      and not exists (
        select 1 from unnest(t) as u(v) where u.v !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      )
      and not exists (
        select 1
        from unnest(t) with ordinality as a(v, i)
        join unnest(t) with ordinality as b(v, i) on b.i = a.i + 1
        where b.v collate "C" <= a.v collate "C"
      )
  $$;

-- ---------------------------------------------------------------------------------------------
-- New optional columns on existing tables (all nullable, so old rows and old app versions keep working)
-- ---------------------------------------------------------------------------------------------

alter table public.habits
  add column target        integer check (target between 2 and 100000),
  add column unit          text check (char_length(unit) between 1 and 24),
  add column rest_days     smallint[] check (
                             array_ndims(rest_days) = 1
                             and cardinality(rest_days) <= 7
                             and rest_days <@ array[0,1,2,3,4,5,6]::smallint[]
                             and public.smallints_distinct(rest_days)
                           ),
  add column reminder_time text check (reminder_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

alter table public.habit_logs
  add column count   integer check (count between 0 and 1000000),
  add column skipped boolean;

alter table public.sleep_logs
  add column source text check (source in ('manual', 'health-connect'));

-- weight_logs.source gains 'health-connect' (the 0002 inline constraint carries Postgres's default name).
alter table public.weight_logs drop constraint weight_logs_source_check;
alter table public.weight_logs add constraint weight_logs_source_check
  check (source in ('manual', 'import', 'health-connect'));

alter table public.expenses
  add column recurring_id uuid;

-- ---------------------------------------------------------------------------------------------
-- New tables
-- ---------------------------------------------------------------------------------------------

create table public.pauses (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  from_date   date not null,
  until       date,
  note        text check (char_length(note) <= 5000)
);

create table public.step_logs (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  date        date not null,
  steps       integer not null check (steps between 0 and 200000),
  source      text not null check (source in ('manual', 'health-connect'))
);

create table public.medications (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  name        text not null check (char_length(name) between 1 and 80),
  dose        text check (char_length(dose) <= 40),
  times       text[] not null check (public.med_times_valid(times)),
  archived    boolean not null default false,
  sort_order  double precision not null default 0,
  note        text check (char_length(note) <= 5000)
);

create table public.med_logs (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  medication_id uuid not null,
  date          date not null,
  slot          smallint not null check (slot between 0 and 5),
  taken         boolean not null
);

create table public.focus_sessions (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  date        date not null,
  started_at  bigint not null check (started_at >= 0),
  minutes     integer not null check (minutes between 1 and 600),
  task_id     uuid,
  label       text check (char_length(label) <= 80)
);

create table public.recurring_expenses (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  amount        bigint not null check (amount > 0),   -- minor units (paise)
  category      text not null check (char_length(category) between 1 and 80),
  note          text check (char_length(note) <= 5000),
  day_of_month  smallint not null check (day_of_month between 1 and 31),
  start_month   text not null check (start_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  active        boolean not null
);

-- Pull cursor: keyset paging orders by (synced_at, id) within one user.
create index pauses_user_synced_idx on public.pauses (user_id, synced_at, id);
create index step_logs_user_synced_idx on public.step_logs (user_id, synced_at, id);
create index medications_user_synced_idx on public.medications (user_id, synced_at, id);
create index med_logs_user_synced_idx on public.med_logs (user_id, synced_at, id);
create index focus_sessions_user_synced_idx on public.focus_sessions (user_id, synced_at, id);
create index recurring_expenses_user_synced_idx on public.recurring_expenses (user_id, synced_at, id);

create trigger pauses_sync_guard
  before insert or update on public.pauses
  for each row execute function public.sync_guard();
create trigger step_logs_sync_guard
  before insert or update on public.step_logs
  for each row execute function public.sync_guard();
create trigger medications_sync_guard
  before insert or update on public.medications
  for each row execute function public.sync_guard();
create trigger med_logs_sync_guard
  before insert or update on public.med_logs
  for each row execute function public.sync_guard();
create trigger focus_sessions_sync_guard
  before insert or update on public.focus_sessions
  for each row execute function public.sync_guard();
create trigger recurring_expenses_sync_guard
  before insert or update on public.recurring_expenses
  for each row execute function public.sync_guard();

alter table public.pauses enable row level security;
alter table public.pauses force row level security;
alter table public.step_logs enable row level security;
alter table public.step_logs force row level security;
alter table public.medications enable row level security;
alter table public.medications force row level security;
alter table public.med_logs enable row level security;
alter table public.med_logs force row level security;
alter table public.focus_sessions enable row level security;
alter table public.focus_sessions force row level security;
alter table public.recurring_expenses enable row level security;
alter table public.recurring_expenses force row level security;

-- (select auth.uid()) is evaluated once per statement instead of once per row.
create policy pauses_select_own on public.pauses for select to authenticated
  using (user_id = (select auth.uid()));
create policy pauses_insert_own on public.pauses for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy pauses_update_own on public.pauses for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy pauses_delete_own on public.pauses for delete to authenticated
  using (user_id = (select auth.uid()));

create policy step_logs_select_own on public.step_logs for select to authenticated
  using (user_id = (select auth.uid()));
create policy step_logs_insert_own on public.step_logs for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy step_logs_update_own on public.step_logs for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy step_logs_delete_own on public.step_logs for delete to authenticated
  using (user_id = (select auth.uid()));

create policy medications_select_own on public.medications for select to authenticated
  using (user_id = (select auth.uid()));
create policy medications_insert_own on public.medications for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy medications_update_own on public.medications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy medications_delete_own on public.medications for delete to authenticated
  using (user_id = (select auth.uid()));

create policy med_logs_select_own on public.med_logs for select to authenticated
  using (user_id = (select auth.uid()));
create policy med_logs_insert_own on public.med_logs for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy med_logs_update_own on public.med_logs for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy med_logs_delete_own on public.med_logs for delete to authenticated
  using (user_id = (select auth.uid()));

create policy focus_sessions_select_own on public.focus_sessions for select to authenticated
  using (user_id = (select auth.uid()));
create policy focus_sessions_insert_own on public.focus_sessions for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy focus_sessions_update_own on public.focus_sessions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy focus_sessions_delete_own on public.focus_sessions for delete to authenticated
  using (user_id = (select auth.uid()));

create policy recurring_expenses_select_own on public.recurring_expenses for select to authenticated
  using (user_id = (select auth.uid()));
create policy recurring_expenses_insert_own on public.recurring_expenses for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy recurring_expenses_update_own on public.recurring_expenses for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy recurring_expenses_delete_own on public.recurring_expenses for delete to authenticated
  using (user_id = (select auth.uid()));

-- The anonymous role gets nothing; authenticated gets exactly the four verbs
-- (revoke first so no default privilege, e.g. TRUNCATE or TRIGGER, lingers).
revoke all on public.pauses from anon, authenticated;
grant select, insert, update, delete on public.pauses to authenticated;
revoke all on public.step_logs from anon, authenticated;
grant select, insert, update, delete on public.step_logs to authenticated;
revoke all on public.medications from anon, authenticated;
grant select, insert, update, delete on public.medications to authenticated;
revoke all on public.med_logs from anon, authenticated;
grant select, insert, update, delete on public.med_logs to authenticated;
revoke all on public.focus_sessions from anon, authenticated;
grant select, insert, update, delete on public.focus_sessions to authenticated;
revoke all on public.recurring_expenses from anon, authenticated;
grant select, insert, update, delete on public.recurring_expenses to authenticated;

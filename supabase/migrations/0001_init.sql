-- Daily Tracker: schema for cross-device sync.
--
-- One table per local table. Every row belongs to exactly one user and is protected by row-level
-- security, so the public anon key in the browser bundle can only ever reach the signed-in user's rows.
--
-- Conventions
--   * Timestamps (created_at, updated_at, deleted_at, synced_at) are bigint epoch milliseconds, the
--     same numbers the app stores locally.
--   * deleted_at is a soft-delete tombstone; rows are never removed so deletions can sync.
--   * synced_at is stamped by the server (see sync_guard) and is the pull cursor. It is separate from
--     updated_at because updated_at comes from the client clock: a device that was offline for a week
--     pushes rows with old updated_at values that other devices must still receive.
--   * No security definer functions. sync_guard runs with the caller's privileges.

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------

create table public.habits (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  name        text not null check (char_length(name) between 1 and 80),
  icon        text not null check (char_length(icon) between 1 and 64),
  color       text not null check (color in ('teal','amber','rose','sky','lime','violet','slate','orange')),
  schedule    jsonb not null check (
                jsonb_typeof(schedule) = 'object' and schedule->>'kind' in ('daily','weekly')
              ),
  archived    boolean not null default false,
  sort_order  double precision not null default 0
);

create table public.habit_logs (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  habit_id    uuid not null,
  date        date not null,
  done        boolean not null
);

create table public.mood_logs (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  date        date not null,
  mood        smallint not null check (mood between 1 and 5),
  energy      smallint not null check (energy between 1 and 5),
  tags        jsonb not null default '[]'::jsonb check (jsonb_typeof(tags) = 'array'),
  note        text check (char_length(note) <= 5000)
);

create table public.sleep_logs (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  date        date not null,
  bed_time    text not null check (bed_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  wake_time   text not null check (wake_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  hours       double precision not null check (hours between 0 and 24),
  quality     smallint not null check (quality between 1 and 5)
);

create table public.water_logs (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  date        date not null,
  glasses     integer not null check (glasses >= 0)
);

create table public.workouts (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  date        date not null,
  type        text not null check (char_length(type) between 1 and 80),
  minutes     integer not null check (minutes >= 1),
  intensity   smallint not null check (intensity between 1 and 3),
  note        text check (char_length(note) <= 5000)
);

create table public.expenses (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  date        date not null,
  amount      bigint not null check (amount >= 0),   -- minor units (paise)
  category    text not null check (char_length(category) between 1 and 80),
  note        text check (char_length(note) <= 5000)
);

create table public.budgets (
  id            uuid primary key,
  user_id       uuid not null references auth.users on delete cascade,
  created_at    bigint not null,
  updated_at    bigint not null,
  deleted_at    bigint,
  synced_at     bigint not null default 0,
  category      text not null check (char_length(category) between 1 and 80),
  monthly_limit bigint not null check (monthly_limit >= 0)   -- minor units (paise)
);

create table public.tasks (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  title       text not null check (char_length(title) between 1 and 200),
  due_date    date,
  priority    smallint not null check (priority between 1 and 3),
  done_at     bigint
);

create table public.journal (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  date        date not null,
  body        text not null check (char_length(body) <= 200000),
  prompt      text check (char_length(prompt) <= 1000)
);

-- ---------------------------------------------------------------------------------------------
-- Server-side sync rules (plain trigger function, runs as the caller)
-- ---------------------------------------------------------------------------------------------

create function public.sync_guard() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  if tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id then
      raise exception 'user_id cannot be changed';
    end if;
    -- Last write wins: a stale copy pushed by a device that was offline keeps the stored content
    -- (new := old) but still counts as a change, so the stale device's next pull receives the winner
    -- instead of silently believing its own push landed.
    if new.updated_at < old.updated_at then
      new := old;
    end if;
    -- Server-assigned pull cursor: strictly increasing per row; clients never choose it.
    new.synced_at := greatest(now_ms, old.synced_at + 1);
  else
    new.synced_at := now_ms;
  end if;
  return new;
end;
$$;

-- Trigger functions are never called directly; nobody needs EXECUTE.
revoke all on function public.sync_guard() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Per-table: index, trigger, row-level security, privileges
-- ---------------------------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'habits','habit_logs','mood_logs','sleep_logs','water_logs',
    'workouts','expenses','budgets','tasks','journal'
  ]
  loop
    -- Pull cursor: keyset paging orders by (synced_at, id) within one user.
    execute format('create index %I on public.%I (user_id, synced_at, id)', t || '_user_synced_idx', t);

    execute format(
      'create trigger %I before insert or update on public.%I
         for each row execute function public.sync_guard()',
      t || '_sync_guard', t);

    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);

    -- (select auth.uid()) is evaluated once per statement instead of once per row.
    execute format(
      'create policy %I on public.%I for select to authenticated
         using (user_id = (select auth.uid()))', t || '_select_own', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated
         with check (user_id = (select auth.uid()))', t || '_insert_own', t);
    execute format(
      'create policy %I on public.%I for update to authenticated
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()))', t || '_update_own', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated
         using (user_id = (select auth.uid()))', t || '_delete_own', t);

    -- The anonymous role has no business here at all; authenticated gets exactly the four verbs
    -- (revoke first so no default privilege, e.g. TRUNCATE or TRIGGER, lingers).
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end;
$$;

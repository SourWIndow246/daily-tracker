-- Daily Tracker: incomes (money credited), for cross-device sync.
--
-- Mirrors the conventions of 0001_init.sql and 0006_new_trackers.sql (read the 0001 header first):
-- every row is owned by exactly one user and protected by forced row-level security; bigint
-- epoch-millisecond timestamps; deleted_at is a soft-delete tombstone; synced_at is the server-stamped
-- pull cursor (sync_guard). The CHECK constraints mirror the zod schema in src/core/schema.ts: keep
-- the two in step, or one row Postgres refuses will block every later push.
--
-- Notes:
--   * incomes is its own table, not a flag on expenses, so no spending total or budget can ever count it.
--   * amount is in paise (minor units, INR), always positive: a credit is a credit, never a negative expense.
--   * source is the free-text origin (Salary, Refund, ...), like an expense category.
--
-- This migration reuses public.sync_guard() from 0001, so it must run after 0001.
-- No publication is touched: 0001 and 0006 add no table to one (sync is plain REST pull and push).

create table public.incomes (
  id          uuid primary key,
  user_id     uuid not null references auth.users on delete cascade,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint,
  synced_at   bigint not null default 0,
  date        date not null,
  amount      bigint not null check (amount > 0),   -- minor units (paise)
  source      text not null check (char_length(source) between 1 and 80),
  note        text check (char_length(note) <= 5000)
);

-- Pull cursor: keyset paging orders by (synced_at, id) within one user.
create index incomes_user_synced_idx on public.incomes (user_id, synced_at, id);

create trigger incomes_sync_guard
  before insert or update on public.incomes
  for each row execute function public.sync_guard();

alter table public.incomes enable row level security;
alter table public.incomes force row level security;

-- (select auth.uid()) is evaluated once per statement instead of once per row.
create policy incomes_select_own on public.incomes for select to authenticated
  using (user_id = (select auth.uid()));
create policy incomes_insert_own on public.incomes for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy incomes_update_own on public.incomes for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy incomes_delete_own on public.incomes for delete to authenticated
  using (user_id = (select auth.uid()));

-- The anonymous role gets nothing; authenticated gets exactly the four verbs
-- (revoke first so no default privilege, e.g. TRUNCATE or TRIGGER, lingers).
revoke all on public.incomes from anon, authenticated;
grant select, insert, update, delete on public.incomes to authenticated;

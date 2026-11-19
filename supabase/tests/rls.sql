-- Row-level-security proof: user B cannot read or write user A's rows; the anon role gets nothing.
--
-- Run against a scratch or local project (for example `supabase db reset` then `supabase db query
-- --file supabase/tests/rls.sql`, or paste it into the SQL editor). It creates two throwaway users,
-- runs its checks, and ends with ROLLBACK, so it leaves no data behind. Any failed check raises an
-- exception and aborts the script; reaching the final NOTICE means every check passed.
--
-- Do NOT run it against a project holding real data you cannot afford to lose: although it rolls
-- back, it is a privileged script and belongs on a throwaway database.

begin;

-- Fixtures, created as the privileged owner role.
insert into auth.users (id, aud, role, email)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'authenticated', 'authenticated', 'a@example.test'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'authenticated', 'authenticated', 'b@example.test');

-- To act as a user: set the JWT claims Supabase would set, then drop to the authenticated role.
-- To go back to the owner role: reset role.

-- 1. User A can insert and read their own row ------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}', true);
set local role authenticated;

insert into public.expenses (id, user_id, created_at, updated_at, date, amount, category)
values ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        1000, 1000, '2026-01-01', 12500, 'Food');

do $$
begin
  assert (select count(*) from public.expenses) = 1, 'A should see their own expense';
  assert (select synced_at from public.expenses) > 0, 'server should stamp synced_at';
end;
$$;

-- 2. User B sees nothing and cannot touch A's row ----------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}', true);
set local role authenticated;

do $$
declare
  n integer;
begin
  assert (select count(*) from public.expenses) = 0, 'B must not read A''s rows';

  update public.expenses set amount = 1 where id = '11111111-1111-4111-8111-111111111111';
  get diagnostics n = row_count;
  assert n = 0, 'B must not update A''s row';

  delete from public.expenses where id = '11111111-1111-4111-8111-111111111111';
  get diagnostics n = row_count;
  assert n = 0, 'B must not delete A''s row';

  -- Writing a row that claims to belong to A is refused outright.
  begin
    insert into public.expenses (id, user_id, created_at, updated_at, date, amount, category)
    values ('22222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            1, 1, '2026-01-01', 1, 'Spoof');
    raise exception 'B inserted a row as A';
  exception when insufficient_privilege then
    null; -- expected: new row violates row-level security policy
  end;

  -- Upserting over A's id (the sync engine's call) must not hijack the row either.
  begin
    insert into public.expenses (id, user_id, created_at, updated_at, date, amount, category)
    values ('11111111-1111-4111-8111-111111111111', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            1, 9999, '2026-01-01', 1, 'Hijack')
    on conflict (id) do update set amount = excluded.amount, user_id = excluded.user_id;
    raise exception 'B overwrote A''s row via upsert';
  exception when insufficient_privilege or unique_violation or raise_exception then
    if sqlerrm like 'B overwrote%' then raise; end if;
  end;
end;
$$;

-- 3. The owner view confirms A's row is untouched ---------------------------------------------
reset role;
do $$
begin
  assert (select amount from public.expenses
          where id = '11111111-1111-4111-8111-111111111111') = 12500, 'A''s row must be unchanged';
  assert (select count(*) from public.expenses) = 1, 'exactly one expense should exist';
end;
$$;

-- 4. The server keeps the newer write (last-write-wins guard) ----------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}', true);
set local role authenticated;
do $$
begin
  -- A stale copy (updated_at 500 < stored 1000) is ignored...
  insert into public.expenses (id, user_id, created_at, updated_at, date, amount, category)
  values ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          1000, 500, '2026-01-01', 1, 'Stale')
  on conflict (id) do update set amount = excluded.amount, updated_at = excluded.updated_at;
  assert (select amount from public.expenses) = 12500, 'stale write must be ignored';

  -- ...and a newer one is applied.
  insert into public.expenses (id, user_id, created_at, updated_at, date, amount, category)
  values ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          1000, 2000, '2026-01-01', 99, 'Fresh')
  on conflict (id) do update set amount = excluded.amount, updated_at = excluded.updated_at;
  assert (select amount from public.expenses) = 99, 'newer write must win';
end;
$$;

-- 5. The anonymous role (the public key with no session) gets nothing -------------------------
reset role;
do $$
begin
  execute 'set local role anon';
  begin
    perform count(*) from public.expenses;
    raise exception 'anon could read expenses';
  exception when insufficient_privilege then
    null; -- expected: permission denied
  end;
  execute 'reset role';
end;
$$;

-- 6. Every synced table has RLS switched on ---------------------------------------------------
reset role;
do $$
declare
  missing text;
begin
  select string_agg(c.relname, ', ') into missing
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname in ('habits','habit_logs','mood_logs','sleep_logs','water_logs',
                      'workouts','expenses','budgets','tasks','journal')
    and not c.relrowsecurity;
  assert missing is null, format('RLS is off for: %s', missing);
end;
$$;

do $$ begin raise notice 'RLS checks passed'; end; $$;

rollback;

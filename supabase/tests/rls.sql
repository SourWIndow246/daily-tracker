-- Row-level-security proof: user B cannot read or write user A's rows; the anon role gets nothing.
--
-- Run against a scratch or local project as the Supabase `postgres` role (it needs to insert into
-- auth.users and to switch roles), for example:
--   psql -v ON_ERROR_STOP=1 "$DB_URL" -f supabase/tests/rls.sql
-- or paste it into the SQL editor. It creates two throwaway users, runs its checks, and ends with
-- ROLLBACK, so it leaves no data behind. Any failed check raises an exception and aborts the script;
-- reaching the final NOTICE means every check passed.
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
-- To go back to the owner role: reset role AND clear the claims, so nothing leaks into owner checks.

-- 1. User A can insert and read their own row ------------------------------------------------
reset role;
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
select set_config('request.jwt.claims', '', true);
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
select set_config('request.jwt.claims', '', true);
do $$
begin
  assert (select amount from public.expenses
          where id = '11111111-1111-4111-8111-111111111111') = 12500, 'A''s row must be unchanged';
  assert (select count(*) from public.expenses) = 1, 'exactly one expense should exist';
end;
$$;

-- 3b. A cannot hand their own row to B ---------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}', true);
set local role authenticated;
do $$
begin
  begin
    update public.expenses set user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
    where id = '11111111-1111-4111-8111-111111111111';
    raise exception 'A reassigned a row to B';
  exception when insufficient_privilege or raise_exception then
    if sqlerrm like 'A reassigned%' then raise; end if; -- expected: policy or trigger refusal
  end;
end;
$$;

-- 4. The server keeps the newer write (last-write-wins guard) ----------------------------------
-- (still acting as A)
do $$
declare
  before_sync bigint;
  stale_sync  bigint;
begin
  select synced_at into before_sync from public.expenses
  where id = '11111111-1111-4111-8111-111111111111';

  -- A stale copy (updated_at 500 < stored 1000) keeps the stored content but still bumps synced_at,
  -- so the device that pushed it pulls the winner on its next pass instead of assuming it won.
  insert into public.expenses (id, user_id, created_at, updated_at, date, amount, category)
  values ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          1000, 500, '2026-01-01', 1, 'Stale')
  on conflict (id) do update set amount = excluded.amount, updated_at = excluded.updated_at,
                                 category = excluded.category;
  select synced_at into stale_sync from public.expenses
  where id = '11111111-1111-4111-8111-111111111111';
  assert (select amount from public.expenses) = 12500, 'stale write must not change the content';
  assert (select updated_at from public.expenses) = 1000, 'stale write must keep the stored updated_at';
  assert (select category from public.expenses) = 'Food', 'stale write must keep the stored category';
  assert stale_sync > before_sync, 'stale write must still bump synced_at';

  -- ...and a newer one is applied.
  insert into public.expenses (id, user_id, created_at, updated_at, date, amount, category)
  values ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          1000, 2000, '2026-01-01', 99, 'Fresh')
  on conflict (id) do update set amount = excluded.amount, updated_at = excluded.updated_at;
  assert (select amount from public.expenses) = 99, 'newer write must win';
  assert (select synced_at from public.expenses) > stale_sync, 'synced_at must keep growing';
end;
$$;

-- 4b. Journal and mood_logs are isolated the same way ------------------------------------------
-- (still acting as A)
insert into public.journal (id, user_id, created_at, updated_at, date, body)
values ('33333333-3333-4333-8333-333333333333', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        1, 1, '2026-01-01', 'private words');
insert into public.mood_logs (id, user_id, created_at, updated_at, date, mood, energy, note)
values ('44444444-4444-4444-8444-444444444444', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        1, 1, '2026-01-01', 4, 3, 'private mood');

do $$
begin
  assert (select count(*) from public.journal) = 1, 'A should see their journal entry';
  assert (select count(*) from public.mood_logs) = 1, 'A should see their mood log';
end;
$$;

reset role;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}', true);
set local role authenticated;
do $$
declare
  n integer;
begin
  assert (select count(*) from public.journal) = 0, 'B must not read A''s journal';
  assert (select count(*) from public.mood_logs) = 0, 'B must not read A''s mood logs';

  update public.journal set body = 'x' where id = '33333333-3333-4333-8333-333333333333';
  get diagnostics n = row_count;
  assert n = 0, 'B must not update A''s journal';
  delete from public.journal where id = '33333333-3333-4333-8333-333333333333';
  get diagnostics n = row_count;
  assert n = 0, 'B must not delete A''s journal';

  update public.mood_logs set note = 'x' where id = '44444444-4444-4444-8444-444444444444';
  get diagnostics n = row_count;
  assert n = 0, 'B must not update A''s mood log';
  delete from public.mood_logs where id = '44444444-4444-4444-8444-444444444444';
  get diagnostics n = row_count;
  assert n = 0, 'B must not delete A''s mood log';

  begin
    insert into public.journal (id, user_id, created_at, updated_at, date, body)
    values ('55555555-5555-4555-8555-555555555555', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            1, 1, '2026-01-01', 'spoof');
    raise exception 'B inserted a journal entry as A';
  exception when insufficient_privilege then
    null; -- expected: row-level security refusal
  end;
  begin
    insert into public.mood_logs (id, user_id, created_at, updated_at, date, mood, energy)
    values ('66666666-6666-4666-8666-666666666666', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            1, 1, '2026-01-01', 3, 3);
    raise exception 'B inserted a mood log as A';
  exception when insufficient_privilege then
    null; -- expected: row-level security refusal
  end;
end;
$$;

reset role;
select set_config('request.jwt.claims', '', true);
do $$
begin
  assert (select body from public.journal
          where id = '33333333-3333-4333-8333-333333333333') = 'private words', 'journal unchanged';
  assert (select note from public.mood_logs
          where id = '44444444-4444-4444-8444-444444444444') = 'private mood', 'mood log unchanged';
end;
$$;

-- 4c. weight_logs is isolated the same way (0002_weight.sql) -----------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}', true);
set local role authenticated;
insert into public.weight_logs (id, user_id, created_at, updated_at, date, time, weight_kg, source)
values ('77777777-7777-4777-8777-777777777777', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        1, 1, '2026-01-01', '07:30', 72.4, 'manual');

do $$
begin
  assert (select count(*) from public.weight_logs) = 1, 'A should see their weight log';
  assert (select synced_at from public.weight_logs) > 0, 'server should stamp synced_at on weight_logs';
  -- Check constraints: an impossible weight, a malformed time and an unknown source are all refused.
  begin
    insert into public.weight_logs (id, user_id, created_at, updated_at, date, weight_kg)
    values ('77777777-7777-4777-8777-777777777771', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            1, 1, '2026-01-01', 0);
    raise exception 'zero weight was accepted';
  exception when check_violation then
    null; -- expected
  end;
  begin
    insert into public.weight_logs (id, user_id, created_at, updated_at, date, time, weight_kg)
    values ('77777777-7777-4777-8777-777777777772', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            1, 1, '2026-01-01', '25:99', 70);
    raise exception 'malformed time was accepted';
  exception when check_violation then
    null; -- expected
  end;
  begin
    insert into public.weight_logs (id, user_id, created_at, updated_at, date, weight_kg, source)
    values ('77777777-7777-4777-8777-777777777773', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            1, 1, '2026-01-01', 70, 'scraped');
    raise exception 'unknown source was accepted';
  exception when check_violation then
    null; -- expected
  end;
end;
$$;

reset role;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}', true);
set local role authenticated;
do $$
declare
  n integer;
begin
  assert (select count(*) from public.weight_logs) = 0, 'B must not read A''s weight logs';

  update public.weight_logs set weight_kg = 1 where id = '77777777-7777-4777-8777-777777777777';
  get diagnostics n = row_count;
  assert n = 0, 'B must not update A''s weight log';
  delete from public.weight_logs where id = '77777777-7777-4777-8777-777777777777';
  get diagnostics n = row_count;
  assert n = 0, 'B must not delete A''s weight log';

  begin
    insert into public.weight_logs (id, user_id, created_at, updated_at, date, weight_kg)
    values ('77777777-7777-4777-8777-777777777774', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            1, 1, '2026-01-01', 70);
    raise exception 'B inserted a weight log as A';
  exception when insufficient_privilege then
    null; -- expected: row-level security refusal
  end;
end;
$$;

reset role;
select set_config('request.jwt.claims', '', true);
do $$
begin
  assert (select weight_kg from public.weight_logs
          where id = '77777777-7777-4777-8777-777777777777') = 72.4, 'weight log unchanged';
end;
$$;

-- 4d. period_logs is isolated the same way (0004_period_logs.sql) -------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}', true);
set local role authenticated;
insert into public.period_logs (id, user_id, created_at, updated_at, date, flow, symptoms, note)
values ('88888888-8888-4888-8888-888888888888', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        1, 1, '2026-01-01', 'medium', '["cramps","tired"]'::jsonb, 'private');

do $$
begin
  assert (select count(*) from public.period_logs) = 1, 'A should see their period log';
  assert (select synced_at from public.period_logs) > 0, 'server should stamp synced_at on period_logs';
  -- Check constraints: an unknown flow, an unknown symptom, a non-array and an over-long note are refused.
  begin
    insert into public.period_logs (id, user_id, created_at, updated_at, date, flow)
    values ('88888888-8888-4888-8888-888888888881', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            1, 1, '2026-01-02', 'torrential');
    raise exception 'unknown flow was accepted';
  exception when check_violation then
    null; -- expected
  end;
  begin
    insert into public.period_logs (id, user_id, created_at, updated_at, date, flow, symptoms)
    values ('88888888-8888-4888-8888-888888888882', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            1, 1, '2026-01-02', 'light', '["cramps","hiccups"]'::jsonb);
    raise exception 'unknown symptom was accepted';
  exception when check_violation then
    null; -- expected
  end;
  begin
    insert into public.period_logs (id, user_id, created_at, updated_at, date, flow, symptoms)
    values ('88888888-8888-4888-8888-888888888883', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            1, 1, '2026-01-02', 'light', '{"cramps":true}'::jsonb);
    raise exception 'non-array symptoms were accepted';
  exception when check_violation then
    null; -- expected
  end;
  begin
    insert into public.period_logs (id, user_id, created_at, updated_at, date, flow, note)
    values ('88888888-8888-4888-8888-888888888884', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            1, 1, '2026-01-02', 'light', repeat('x', 5001));
    raise exception 'over-long note was accepted';
  exception when check_violation then
    null; -- expected
  end;
end;
$$;

reset role;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}', true);
set local role authenticated;
do $$
declare
  n integer;
begin
  assert (select count(*) from public.period_logs) = 0, 'B must not read A''s period logs';

  update public.period_logs set flow = 'heavy' where id = '88888888-8888-4888-8888-888888888888';
  get diagnostics n = row_count;
  assert n = 0, 'B must not update A''s period log';
  delete from public.period_logs where id = '88888888-8888-4888-8888-888888888888';
  get diagnostics n = row_count;
  assert n = 0, 'B must not delete A''s period log';

  begin
    insert into public.period_logs (id, user_id, created_at, updated_at, date, flow)
    values ('88888888-8888-4888-8888-888888888885', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            1, 1, '2026-01-02', 'light');
    raise exception 'B inserted a period log as A';
  exception when insufficient_privilege then
    null; -- expected: row-level security refusal
  end;
end;
$$;

reset role;
select set_config('request.jwt.claims', '', true);
do $$
begin
  assert (select flow from public.period_logs
          where id = '88888888-8888-4888-8888-888888888888') = 'medium', 'period log unchanged';
end;
$$;

-- 4e. bad_habits and bad_habit_logs are isolated the same way (0005_bad_habits.sql) ------------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}', true);
set local role authenticated;
insert into public.bad_habits (id, user_id, created_at, updated_at, name, note, sort_order)
values ('99999999-9999-4999-8999-999999999999', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        1, 1, 'Doomscrolling', 'private', 0);
insert into public.bad_habit_logs (id, user_id, created_at, updated_at, bad_habit_id, date, clean)
values ('99999999-9999-4999-8999-999999999998', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        1, 1, '99999999-9999-4999-8999-999999999999', '2026-01-01', true);

do $$
begin
  assert (select count(*) from public.bad_habits) = 1, 'A should see their bad habit';
  assert (select count(*) from public.bad_habit_logs) = 1, 'A should see their bad habit log';
  assert (select synced_at from public.bad_habits) > 0, 'server should stamp synced_at on bad_habits';
  assert (select synced_at from public.bad_habit_logs) > 0, 'server should stamp synced_at on bad_habit_logs';
  -- Check constraints: an empty name and an over-long note are refused.
  begin
    insert into public.bad_habits (id, user_id, created_at, updated_at, name)
    values ('99999999-9999-4999-8999-999999999991', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, 1, '');
    raise exception 'empty bad habit name was accepted';
  exception when check_violation then
    null; -- expected
  end;
  begin
    insert into public.bad_habits (id, user_id, created_at, updated_at, name, note)
    values ('99999999-9999-4999-8999-999999999992', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            1, 1, 'Snacking', repeat('x', 5001));
    raise exception 'over-long bad habit note was accepted';
  exception when check_violation then
    null; -- expected
  end;
end;
$$;

reset role;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}', true);
set local role authenticated;
do $$
declare
  n integer;
begin
  assert (select count(*) from public.bad_habits) = 0, 'B must not read A''s bad habits';
  assert (select count(*) from public.bad_habit_logs) = 0, 'B must not read A''s bad habit logs';

  update public.bad_habits set name = 'hijacked' where id = '99999999-9999-4999-8999-999999999999';
  get diagnostics n = row_count;
  assert n = 0, 'B must not update A''s bad habit';
  update public.bad_habit_logs set clean = false where id = '99999999-9999-4999-8999-999999999998';
  get diagnostics n = row_count;
  assert n = 0, 'B must not update A''s bad habit log';
  delete from public.bad_habits where id = '99999999-9999-4999-8999-999999999999';
  get diagnostics n = row_count;
  assert n = 0, 'B must not delete A''s bad habit';
  delete from public.bad_habit_logs where id = '99999999-9999-4999-8999-999999999998';
  get diagnostics n = row_count;
  assert n = 0, 'B must not delete A''s bad habit log';

  begin
    insert into public.bad_habits (id, user_id, created_at, updated_at, name)
    values ('99999999-9999-4999-8999-999999999993', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, 1, 'Snacking');
    raise exception 'B inserted a bad habit as A';
  exception when insufficient_privilege then
    null; -- expected: row-level security refusal
  end;
  begin
    insert into public.bad_habit_logs (id, user_id, created_at, updated_at, bad_habit_id, date, clean)
    values ('99999999-9999-4999-8999-999999999994', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            1, 1, '99999999-9999-4999-8999-999999999999', '2026-01-02', true);
    raise exception 'B inserted a bad habit log as A';
  exception when insufficient_privilege then
    null; -- expected: row-level security refusal
  end;
end;
$$;

reset role;
select set_config('request.jwt.claims', '', true);
do $$
begin
  assert (select name from public.bad_habits
          where id = '99999999-9999-4999-8999-999999999999') = 'Doomscrolling', 'bad habit unchanged';
  assert (select clean from public.bad_habit_logs
          where id = '99999999-9999-4999-8999-999999999998'), 'bad habit log unchanged';
end;
$$;

-- 4f. The 0006 tables are isolated the same way, and their (and the new columns') CHECKs hold --------
reset role;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}', true);
set local role authenticated;

insert into public.pauses (id, user_id, created_at, updated_at, from_date, until, note)
values ('a0000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        1, 1, '2026-01-01', null, 'private');
insert into public.step_logs (id, user_id, created_at, updated_at, date, steps, source)
values ('a0000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        1, 1, '2026-01-01', 8000, 'manual');
insert into public.medications (id, user_id, created_at, updated_at, name, dose, times)
values ('a0000000-0000-4000-8000-000000000003', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        1, 1, 'Private med', '500 mg', array['08:00', '20:00']);
insert into public.med_logs (id, user_id, created_at, updated_at, medication_id, date, slot, taken)
values ('a0000000-0000-4000-8000-000000000004', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        1, 1, 'a0000000-0000-4000-8000-000000000003', '2026-01-01', 1, true);
insert into public.focus_sessions (id, user_id, created_at, updated_at, date, started_at, minutes, label)
values ('a0000000-0000-4000-8000-000000000005', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        1, 1, '2026-01-01', 1700000000000, 25, 'private');
insert into public.recurring_expenses (id, user_id, created_at, updated_at, amount, category, day_of_month, start_month, active)
values ('a0000000-0000-4000-8000-000000000006', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        1, 1, 150000, 'Rent', 31, '2026-01', true);

do $$
declare
  tbl text;
  tables text[] := array['pauses','step_logs','medications','med_logs','focus_sessions','recurring_expenses'];
  n_rows bigint;
begin
  foreach tbl in array tables loop
    execute format('select count(*) from public.%I', tbl) into strict n_rows;
    assert n_rows = 1, format('A should see their own %s row', tbl);
    execute format('select min(synced_at) from public.%I', tbl) into strict n_rows;
    assert n_rows > 0, format('server should stamp synced_at on %s', tbl);
  end loop;
end;
$$;

-- Check constraints mirror the zod schemas: each of these must be refused.
do $$
declare
  me constant text := '''aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa''';
  bad text[] := array[
    -- habits.target, unit, rest_days, reminder_time
    'insert into public.habits (id,user_id,created_at,updated_at,name,icon,color,schedule,target) values (gen_random_uuid(),' || me || ',1,1,''h'',''i'',''teal'',''{"kind":"daily"}'',1)',
    'insert into public.habits (id,user_id,created_at,updated_at,name,icon,color,schedule,unit) values (gen_random_uuid(),' || me || ',1,1,''h'',''i'',''teal'',''{"kind":"daily"}'','''')',
    'insert into public.habits (id,user_id,created_at,updated_at,name,icon,color,schedule,rest_days) values (gen_random_uuid(),' || me || ',1,1,''h'',''i'',''teal'',''{"kind":"daily"}'',''{1,1}'')',
    'insert into public.habits (id,user_id,created_at,updated_at,name,icon,color,schedule,rest_days) values (gen_random_uuid(),' || me || ',1,1,''h'',''i'',''teal'',''{"kind":"daily"}'',''{7}'')',
    'insert into public.habits (id,user_id,created_at,updated_at,name,icon,color,schedule,reminder_time) values (gen_random_uuid(),' || me || ',1,1,''h'',''i'',''teal'',''{"kind":"daily"}'',''24:00'')',
    -- habit_logs.count
    'insert into public.habit_logs (id,user_id,created_at,updated_at,habit_id,date,done,count) values (gen_random_uuid(),' || me || ',1,1,gen_random_uuid(),''2026-01-01'',false,-1)',
    -- sleep_logs.source, weight_logs.source
    'insert into public.sleep_logs (id,user_id,created_at,updated_at,date,bed_time,wake_time,hours,quality,source) values (gen_random_uuid(),' || me || ',1,1,''2026-01-01'',''23:00'',''07:00'',8,3,''import'')',
    'insert into public.weight_logs (id,user_id,created_at,updated_at,date,weight_kg,source) values (gen_random_uuid(),' || me || ',1,1,''2026-01-01'',70,''scraped'')',
    -- step_logs
    'insert into public.step_logs (id,user_id,created_at,updated_at,date,steps,source) values (gen_random_uuid(),' || me || ',1,1,''2026-01-02'',200001,''manual'')',
    'insert into public.step_logs (id,user_id,created_at,updated_at,date,steps,source) values (gen_random_uuid(),' || me || ',1,1,''2026-01-02'',1,''fitbit'')',
    -- medications.times: empty, unsorted, duplicated, malformed, too many
    'insert into public.medications (id,user_id,created_at,updated_at,name,times) values (gen_random_uuid(),' || me || ',1,1,''m'',''{}'')',
    'insert into public.medications (id,user_id,created_at,updated_at,name,times) values (gen_random_uuid(),' || me || ',1,1,''m'',''{09:00,08:00}'')',
    'insert into public.medications (id,user_id,created_at,updated_at,name,times) values (gen_random_uuid(),' || me || ',1,1,''m'',''{08:00,08:00}'')',
    'insert into public.medications (id,user_id,created_at,updated_at,name,times) values (gen_random_uuid(),' || me || ',1,1,''m'',''{25:00}'')',
    'insert into public.medications (id,user_id,created_at,updated_at,name,times) values (gen_random_uuid(),' || me || ',1,1,''m'',''{01:00,02:00,03:00,04:00,05:00,06:00,07:00}'')',
    -- med_logs.slot, focus_sessions.minutes, recurring_expenses
    'insert into public.med_logs (id,user_id,created_at,updated_at,medication_id,date,slot,taken) values (gen_random_uuid(),' || me || ',1,1,gen_random_uuid(),''2026-01-01'',6,true)',
    'insert into public.focus_sessions (id,user_id,created_at,updated_at,date,started_at,minutes) values (gen_random_uuid(),' || me || ',1,1,''2026-01-01'',1,601)',
    'insert into public.recurring_expenses (id,user_id,created_at,updated_at,amount,category,day_of_month,start_month,active) values (gen_random_uuid(),' || me || ',1,1,0,''Rent'',1,''2026-01'',true)',
    'insert into public.recurring_expenses (id,user_id,created_at,updated_at,amount,category,day_of_month,start_month,active) values (gen_random_uuid(),' || me || ',1,1,1,''Rent'',32,''2026-01'',true)',
    'insert into public.recurring_expenses (id,user_id,created_at,updated_at,amount,category,day_of_month,start_month,active) values (gen_random_uuid(),' || me || ',1,1,1,''Rent'',1,''2026-13'',true)'
  ];
  stmt text;
begin
  foreach stmt in array bad loop
    begin
      execute stmt;
      raise exception 'constraint did not refuse: %', stmt;
    exception when check_violation then
      null; -- expected
    end;
  end loop;
  -- The widened weight source and the new optional columns are accepted.
  insert into public.weight_logs (id, user_id, created_at, updated_at, date, weight_kg, source)
  values (gen_random_uuid(), 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, 1, '2026-01-03', 70, 'health-connect');
  insert into public.habits (id, user_id, created_at, updated_at, name, icon, color, schedule,
                             target, unit, rest_days, reminder_time)
  values (gen_random_uuid(), 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, 1, 'Read', 'Book', 'teal',
          '{"kind":"daily"}', 20, 'pages', '{0,6}', '07:30');
end;
$$;

reset role;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}', true);
set local role authenticated;
do $$
declare
  tbl text;
  tables text[] := array['pauses','step_logs','medications','med_logs','focus_sessions','recurring_expenses'];
  n integer;
begin
  foreach tbl in array tables loop
    execute format('select count(*) from public.%I', tbl) into n;
    assert n = 0, format('B must not read A''s %s rows', tbl);
    execute format('update public.%I set updated_at = 99 where id::text like ''a0000000-%%''', tbl);
    get diagnostics n = row_count;
    assert n = 0, format('B must not update A''s %s rows', tbl);
    execute format('delete from public.%I where id::text like ''a0000000-%%''', tbl);
    get diagnostics n = row_count;
    assert n = 0, format('B must not delete A''s %s rows', tbl);
  end loop;

  begin
    insert into public.step_logs (id, user_id, created_at, updated_at, date, steps, source)
    values (gen_random_uuid(), 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, 1, '2026-01-02', 1, 'manual');
    raise exception 'B inserted a step log as A';
  exception when insufficient_privilege then
    null; -- expected: row-level security refusal
  end;
  begin
    insert into public.medications (id, user_id, created_at, updated_at, name, times)
    values (gen_random_uuid(), 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, 1, 'Spoof', array['08:00']);
    raise exception 'B inserted a medication as A';
  exception when insufficient_privilege then
    null; -- expected: row-level security refusal
  end;
end;
$$;

reset role;
select set_config('request.jwt.claims', '', true);
do $$
begin
  assert (select steps from public.step_logs
          where id = 'a0000000-0000-4000-8000-000000000002') = 8000, 'step log unchanged';
  assert (select name from public.medications
          where id = 'a0000000-0000-4000-8000-000000000003') = 'Private med', 'medication unchanged';
  assert (select until from public.pauses
          where id = 'a0000000-0000-4000-8000-000000000001') is null, 'open-ended pause unchanged';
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

-- 6. Every synced table: RLS on and forced, exactly four policies; trigger function not definer -
reset role;
select set_config('request.jwt.claims', '', true);
do $$
declare
  tbl text;
  tables text[] := array['habits','habit_logs','mood_logs','sleep_logs','water_logs',
                         'workouts','expenses','budgets','tasks','journal','weight_logs','period_logs',
                         'bad_habits','bad_habit_logs','pauses','step_logs','medications','med_logs',
                         'focus_sessions','recurring_expenses'];
  n integer;
begin
  foreach tbl in array tables loop
    assert (select c.relrowsecurity from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
            where ns.nspname = 'public' and c.relname = tbl), format('RLS is off for %s', tbl);
    assert (select c.relforcerowsecurity from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
            where ns.nspname = 'public' and c.relname = tbl), format('RLS is not forced for %s', tbl);
    select count(*) into n from pg_policies where schemaname = 'public' and tablename = tbl;
    assert n = 4, format('%s should have exactly 4 policies, found %s', tbl, n);
    assert not has_table_privilege('anon', format('public.%I', tbl), 'select'),
      format('anon must have no access to %s', tbl);
  end loop;

  assert (select not p.prosecdef from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
          where ns.nspname = 'public' and p.proname = 'sync_guard'),
    'sync_guard must not be security definer';
end;
$$;

do $$ begin raise notice 'RLS checks passed'; end; $$;

rollback;

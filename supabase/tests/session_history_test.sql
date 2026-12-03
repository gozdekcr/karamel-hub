-- P2-07 Session history (DATABASE.md §5.2; UI_UX.md §2.4; task 044): get_sessions (range in
-- the saved timezone, finished only, pages, study seconds), local times → instants with the
-- daylight-saving rules of task 044-v2 (Europe/Berlin), add_manual_session_local and
-- edit_session_local (times and links in one transaction), grants and auth.uid() checks.
-- now() is fixed inside this transaction. Rolled back at the end.
begin;
select plan(63);

-- A: Istanbul (no daylight saving). B: another user. D: Berlin (daylight saving).
insert into auth.users (id, email, raw_user_meta_data) values
  ('44000000-0000-0000-0000-0000000000a1', 'p207_a@example.com', '{"username": "p207_a", "timezone": "Europe/Istanbul"}'),
  ('44000000-0000-0000-0000-0000000000b1', 'p207_b@example.com', '{"username": "p207_b", "timezone": "Europe/Istanbul"}'),
  ('44000000-0000-0000-0000-0000000000d1', 'p207_d@example.com', '{"username": "p207_d", "timezone": "Europe/Berlin"}');
insert into public.courses (id, user_id, name) values
  ('44c00000-0000-0000-0000-000000000001', '44000000-0000-0000-0000-0000000000a1', 'Calculus'),
  ('44c00000-0000-0000-0000-000000000002', '44000000-0000-0000-0000-0000000000a1', 'Physics'),
  ('44c00000-0000-0000-0000-000000000003', '44000000-0000-0000-0000-0000000000b1', 'B course');
insert into public.tasks (id, user_id, course_id, title) values
  ('44d00000-0000-0000-0000-000000000001', '44000000-0000-0000-0000-0000000000a1', '44c00000-0000-0000-0000-000000000001', 'Calculus task'),
  ('44d00000-0000-0000-0000-000000000002', '44000000-0000-0000-0000-0000000000a1', '44c00000-0000-0000-0000-000000000002', 'Physics task'),
  ('44d00000-0000-0000-0000-000000000004', '44000000-0000-0000-0000-0000000000b1', '44c00000-0000-0000-0000-000000000003', 'B task');

-- A's sessions in Istanbul time. S0 ends exactly at midnight before 9 Nov; S1 has a 5-minute
-- pause; S2 crosses midnight 10→11 Nov and is manual; S5 is active (never listed).
insert into public.sessions (id, user_id, started_at, ended_at, is_manual) values
  ('44500000-0000-0000-0000-000000000000', '44000000-0000-0000-0000-0000000000a1',
   timestamp '2026-11-08 23:00' at time zone 'Europe/Istanbul', timestamp '2026-11-09 00:00' at time zone 'Europe/Istanbul', false),
  ('44500000-0000-0000-0000-000000000001', '44000000-0000-0000-0000-0000000000a1',
   timestamp '2026-11-09 10:00' at time zone 'Europe/Istanbul', timestamp '2026-11-09 10:30' at time zone 'Europe/Istanbul', false),
  ('44500000-0000-0000-0000-000000000002', '44000000-0000-0000-0000-0000000000a1',
   timestamp '2026-11-10 23:30' at time zone 'Europe/Istanbul', timestamp '2026-11-11 00:40' at time zone 'Europe/Istanbul', true),
  ('44500000-0000-0000-0000-000000000003', '44000000-0000-0000-0000-0000000000a1',
   timestamp '2026-11-11 10:00' at time zone 'Europe/Istanbul', timestamp '2026-11-11 11:00' at time zone 'Europe/Istanbul', false),
  ('44500000-0000-0000-0000-000000000004', '44000000-0000-0000-0000-0000000000a1',
   timestamp '2026-11-12 09:00' at time zone 'Europe/Istanbul', timestamp '2026-11-12 09:30' at time zone 'Europe/Istanbul', false),
  ('44500000-0000-0000-0000-000000000005', '44000000-0000-0000-0000-0000000000a1', now() - interval '10 minutes', null, false),
  ('44500000-0000-0000-0000-0000000000b1', '44000000-0000-0000-0000-0000000000b1',
   timestamp '2026-11-11 12:00' at time zone 'Europe/Istanbul', timestamp '2026-11-11 13:00' at time zone 'Europe/Istanbul', false);
insert into public.session_details (session_id, user_id, mode, course_id, task_id) values
  ('44500000-0000-0000-0000-000000000000', '44000000-0000-0000-0000-0000000000a1', 'free', null, null),
  ('44500000-0000-0000-0000-000000000001', '44000000-0000-0000-0000-0000000000a1', 'pomodoro', '44c00000-0000-0000-0000-000000000001', '44d00000-0000-0000-0000-000000000001'),
  ('44500000-0000-0000-0000-000000000002', '44000000-0000-0000-0000-0000000000a1', 'free', null, null),
  ('44500000-0000-0000-0000-000000000003', '44000000-0000-0000-0000-0000000000a1', 'free', null, null),
  ('44500000-0000-0000-0000-000000000004', '44000000-0000-0000-0000-0000000000a1', 'free', null, null),
  ('44500000-0000-0000-0000-000000000005', '44000000-0000-0000-0000-0000000000a1', 'free', null, null),
  ('44500000-0000-0000-0000-0000000000b1', '44000000-0000-0000-0000-0000000000b1', 'free', null, null);
insert into public.session_pauses (session_id, user_id, started_at, ended_at) values
  ('44500000-0000-0000-0000-000000000001', '44000000-0000-0000-0000-0000000000a1',
   timestamp '2026-11-09 10:10' at time zone 'Europe/Istanbul', timestamp '2026-11-09 10:15' at time zone 'Europe/Istanbul');

-- 1. Structure and grants (F2, F3, F4) ------------------------------------------------------------
select has_function('public', 'get_sessions', array['date', 'date', 'timestamp with time zone', 'integer'], 'get_sessions exists');
select has_function('public', 'add_manual_session_local',
  array['timestamp without time zone', 'timestamp without time zone', 'uuid', 'uuid'], 'add_manual_session_local exists');
select has_function('public', 'edit_session_local',
  array['uuid', 'timestamp without time zone', 'timestamp without time zone', 'uuid', 'uuid'], 'edit_session_local exists');
select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('get_sessions', 'add_manual_session_local', 'edit_session_local')
    and not (p.prosecdef and p.proconfig @> array['search_path=""'])
$$, 'the three functions are security definer with an empty search_path (F2)');
select ok(
  has_function_privilege('authenticated', 'public.get_sessions(date, date, timestamptz, integer)', 'execute')
  and has_function_privilege('authenticated', 'public.add_manual_session_local(timestamp, timestamp, uuid, uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.edit_session_local(uuid, timestamp, timestamp, uuid, uuid)', 'execute'),
  'authenticated can execute them');
select ok(
  not has_function_privilege('anon', 'public.get_sessions(date, date, timestamptz, integer)', 'execute')
  and not has_function_privilege('anon', 'public.add_manual_session_local(timestamp, timestamp, uuid, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.edit_session_local(uuid, timestamp, timestamp, uuid, uuid)', 'execute'),
  'anon cannot (F3)');
select is_empty($$
  select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('get_sessions', 'add_manual_session_local', 'edit_session_local')
    and exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE')
$$, 'PUBLIC cannot (F3)');
select ok(
  not has_function_privilege('authenticated', 'private.local_instants(text, timestamp)', 'execute')
  and not has_function_privilege('authenticated', 'private.local_range(uuid, timestamp, timestamp)', 'execute'),
  'the private helpers are not executable by authenticated (F4)');

-- 2. Local time → instants (Europe/Berlin: clocks forward 29 Mar 2026 02:00, back 25 Oct 03:00) --
select results_eq($$select * from private.local_instants('Europe/Berlin', '2026-03-29 02:30')$$,
  $$values (null::timestamptz, null::timestamptz)$$, 'a time in the spring gap has no instant');
select results_eq($$select * from private.local_instants('Europe/Berlin', '2026-03-29 03:00')$$,
  $$values ('2026-03-29 01:00+00'::timestamptz, '2026-03-29 01:00+00'::timestamptz)$$, 'the first time after the gap has one');
select results_eq($$select * from private.local_instants('Europe/Berlin', '2026-10-25 02:30')$$,
  $$values ('2026-10-25 00:30+00'::timestamptz, '2026-10-25 01:30+00'::timestamptz)$$, 'a time in the autumn fold has two');
select results_eq($$select * from private.local_instants('Europe/Berlin', '2026-10-25 03:00')$$,
  $$values ('2026-10-25 02:00+00'::timestamptz, '2026-10-25 02:00+00'::timestamptz)$$, 'the first time after the fold has one');
select results_eq($$select * from private.local_instants('Europe/Istanbul', '2026-11-11 23:30')$$,
  $$values ('2026-11-11 20:30+00'::timestamptz, '2026-11-11 20:30+00'::timestamptz)$$, 'Istanbul: one instant (UTC+3)');

-- 3. Not signed in --------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
select throws_ok($$select * from public.get_sessions('2026-11-09', '2026-11-12')$$, 'P0001', 'not_signed_in', 'get_sessions: not_signed_in');
select throws_ok($$select public.add_manual_session_local('2026-11-01 10:00', '2026-11-01 11:00')$$, 'P0001', 'not_signed_in', 'add local: not_signed_in');
select throws_ok($$select public.edit_session_local('44500000-0000-0000-0000-000000000003', '2026-11-11 10:00', '2026-11-11 11:00')$$,
  'P0001', 'not_signed_in', 'edit local: not_signed_in');

-- 4. get_sessions (as A) --------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "44000000-0000-0000-0000-0000000000a1", "role": "authenticated"}', true);
select results_eq(
  $$select id from public.get_sessions('2026-11-11', '2026-11-11')$$,
  $$values ('44500000-0000-0000-0000-000000000003'::uuid), ('44500000-0000-0000-0000-000000000002'::uuid)$$,
  'one day: its sessions newest first, the one from the night before included; B''s not');
select results_eq(
  $$select start_local, end_local from public.get_sessions('2026-11-11', '2026-11-11') where id = '44500000-0000-0000-0000-000000000002'$$,
  $$values ('2026-11-10 23:30'::timestamp, '2026-11-11 00:40'::timestamp)$$,
  'local start and end in the saved timezone');
select results_eq(
  $$select id from public.get_sessions('2026-11-09', '2026-11-09')$$,
  $$values ('44500000-0000-0000-0000-000000000001'::uuid)$$,
  'a session ending exactly at the range''s midnight is not in it');
select results_eq(
  $$select id from public.get_sessions('2026-11-08', '2026-11-08')$$,
  $$values ('44500000-0000-0000-0000-000000000000'::uuid)$$,
  '… but in the day before');
select results_eq(
  $$select study_seconds, is_manual, mode, course_id, task_id from public.get_sessions('2026-11-09', '2026-11-09')$$,
  $$values (1500, false, 'pomodoro'::text, '44c00000-0000-0000-0000-000000000001'::uuid, '44d00000-0000-0000-0000-000000000001'::uuid)$$,
  'study seconds without the pause, mode, course and task');
select is((select is_manual from public.get_sessions('2026-11-10', '2026-11-10')), true, 'the manual mark');
select is(
  (select count(*) from public.get_sessions(((now() at time zone 'Europe/Istanbul')::date), ((now() at time zone 'Europe/Istanbul')::date))),
  0::bigint, 'the active session is never listed');
-- Pages of two over 8–12 Nov: S4 S3 | S2 S1 | S0 | nothing.
select results_eq(
  $$select id from public.get_sessions('2026-11-08', '2026-11-12', null, 2)$$,
  $$values ('44500000-0000-0000-0000-000000000004'::uuid), ('44500000-0000-0000-0000-000000000003'::uuid)$$,
  'page 1');
select results_eq(
  $$select id from public.get_sessions('2026-11-08', '2026-11-12',
      (select started_at from public.sessions where id = '44500000-0000-0000-0000-000000000003'), 2)$$,
  $$values ('44500000-0000-0000-0000-000000000002'::uuid), ('44500000-0000-0000-0000-000000000001'::uuid)$$,
  'page 2 starts after the last row of page 1');
select results_eq(
  $$select id from public.get_sessions('2026-11-08', '2026-11-12',
      (select started_at from public.sessions where id = '44500000-0000-0000-0000-000000000001'), 2)$$,
  $$values ('44500000-0000-0000-0000-000000000000'::uuid)$$,
  'page 3');
select is_empty($$select id from public.get_sessions('2026-11-08', '2026-11-12',
    (select started_at from public.sessions where id = '44500000-0000-0000-0000-000000000000'), 2)$$,
  'no page 4');
select throws_ok($$select * from public.get_sessions('2026-11-12', '2026-11-11')$$, 'P0001', 'invalid_date_range', 'from after to');
select throws_ok($$select * from public.get_sessions(null, '2026-11-11')$$, 'P0001', 'invalid_date_range', 'a missing date');
select lives_ok($$select * from public.get_sessions('2026-01-01', '2027-01-01')$$, '366 days are allowed');
select throws_ok($$select * from public.get_sessions('2026-01-01', '2027-01-02')$$, 'P0001', 'date_range_too_long', '367 days are not');
select throws_ok($$select * from public.get_sessions('2026-11-11', '2026-11-11', null, 0)$$, 'P0001', 'invalid_limit', 'limit 0');
select throws_ok($$select * from public.get_sessions('2026-11-11', '2026-11-11', null, 101)$$, 'P0001', 'invalid_limit', 'limit 101');
select lives_ok($$select * from public.get_sessions('2026-11-11', '2026-11-11', null, 100)$$, 'limit 100');

-- 5. add_manual_session_local -----------------------------------------------------------------------
select results_eq(
  $$select started_at, ended_at, is_manual from public.add_manual_session_local('2026-11-13 22:00', '2026-11-14 01:00')$$,
  $$values ('2026-11-13 19:00+00'::timestamptz, '2026-11-13 22:00+00'::timestamptz, true)$$,
  'Istanbul local times are stored as instants (UTC+3), across midnight');
select is(
  (select mode from public.get_sessions('2026-11-14', '2026-11-14')), 'free', 'the manual session is free');
select throws_ok($$select public.add_manual_session_local('2026-11-15 10:00', '2026-11-15 09:00')$$,
  'P0001', 'invalid_session_time', 'end before start');
select throws_ok($$select public.add_manual_session_local(null, '2026-11-15 09:00')$$,
  'P0001', 'invalid_session_time', 'a missing start');
select throws_ok($$select public.add_manual_session_local('2026-11-10 23:00', '2026-11-10 23:40')$$,
  'P0001', 'session_overlap', 'overlapping S2');
select throws_ok($$select public.add_manual_session_local('2099-01-01 10:00', '2099-01-01 11:00')$$,
  'P0001', 'session_in_future', 'in the future');
select throws_ok($$select public.add_manual_session_local('2026-11-15 10:00', '2026-11-15 11:00',
    '44c00000-0000-0000-0000-000000000001', '44d00000-0000-0000-0000-000000000002')$$,
  'P0001', 'task_course_mismatch', 'a task of another course');

-- Daylight saving, as D (Berlin).
select set_config('request.jwt.claims', '{"sub": "44000000-0000-0000-0000-0000000000d1", "role": "authenticated"}', true);
select throws_ok($$select public.add_manual_session_local('2026-03-29 02:30', '2026-03-29 04:00')$$,
  'P0001', 'invalid_local_time', 'a start in the spring gap → invalid_local_time');
select throws_ok($$select public.add_manual_session_local('2026-03-29 01:00', '2026-03-29 02:59')$$,
  'P0001', 'invalid_local_time', 'an end in the spring gap → invalid_local_time');
select results_eq(
  $$select started_at, ended_at from public.add_manual_session_local('2026-03-29 01:30', '2026-03-29 03:30')$$,
  $$values ('2026-03-29 00:30+00'::timestamptz, '2026-03-29 01:30+00'::timestamptz)$$,
  'across the spring gap: two local hours are one real hour');
select results_eq(
  $$select started_at, ended_at from public.add_manual_session_local('2026-10-25 02:10', '2026-10-25 02:40')$$,
  $$values ('2026-10-25 00:10+00'::timestamptz, '2026-10-25 00:40+00'::timestamptz)$$,
  'in the autumn fold: both times are their first occurrence');
select results_eq(
  $$select started_at, ended_at from public.add_manual_session_local('2026-10-25 02:50', '2026-10-25 02:20')$$,
  $$values ('2026-10-25 00:50+00'::timestamptz, '2026-10-25 01:20+00'::timestamptz)$$,
  'in the fold, an end before the start is its second occurrence (30 min)');
select results_eq(
  $$select started_at, ended_at from public.add_manual_session_local('2025-10-26 01:30', '2025-10-26 03:30')$$,
  $$values ('2025-10-25 23:30+00'::timestamptz, '2025-10-26 02:30+00'::timestamptz)$$,
  'across the autumn fold (2025): two local hours are three real hours');
select throws_ok($$select public.add_manual_session_local('2026-10-25 02:30', '2026-10-25 02:30')$$,
  'P0001', 'session_overlap', 'start = end in the fold: the end''s second occurrence is used, which overlaps the 30-min session');
select throws_ok($$select public.add_manual_session_local('2026-11-20 10:00', '2026-11-20 10:00')$$,
  'P0001', 'invalid_session_time', 'start = end outside a fold → invalid_session_time');

-- 6. edit_session_local (as A) ---------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "44000000-0000-0000-0000-0000000000a1", "role": "authenticated"}', true);
select results_eq(
  $$select started_at, ended_at from public.edit_session_local('44500000-0000-0000-0000-000000000003',
      '2026-11-11 10:00', '2026-11-11 10:45', '44c00000-0000-0000-0000-000000000001', '44d00000-0000-0000-0000-000000000001')$$,
  $$values ('2026-11-11 07:00+00'::timestamptz, '2026-11-11 07:45+00'::timestamptz)$$,
  'edit: new local times stored as instants');
select results_eq(
  $$select course_id, task_id from public.session_details where session_id = '44500000-0000-0000-0000-000000000003'$$,
  $$values ('44c00000-0000-0000-0000-000000000001'::uuid, '44d00000-0000-0000-0000-000000000001'::uuid)$$,
  'edit: course and task saved in the same call');
select throws_ok($$select public.edit_session_local('44500000-0000-0000-0000-000000000003',
    '2026-11-11 00:00', '2026-11-11 10:45', '44c00000-0000-0000-0000-000000000002', '44d00000-0000-0000-0000-000000000002')$$,
  'P0001', 'session_overlap', 'edit: an overlap is refused …');
select results_eq(
  $$select s.started_at, d.course_id, d.task_id from public.sessions s join public.session_details d on d.session_id = s.id
    where s.id = '44500000-0000-0000-0000-000000000003'$$,
  $$values ('2026-11-11 07:00+00'::timestamptz, '44c00000-0000-0000-0000-000000000001'::uuid, '44d00000-0000-0000-0000-000000000001'::uuid)$$,
  '… and neither the times nor the course and task changed (one transaction)');
select throws_ok($$select public.edit_session_local('44500000-0000-0000-0000-000000000003',
    '2026-11-11 10:00', '2026-11-11 10:30', '44c00000-0000-0000-0000-000000000001', '44d00000-0000-0000-0000-000000000002')$$,
  'P0001', 'task_course_mismatch', 'edit: a task of another course is refused …');
select is((select ended_at from public.sessions where id = '44500000-0000-0000-0000-000000000003'),
  '2026-11-11 07:45+00'::timestamptz, '… and the new times were not kept');
select throws_ok($$select public.edit_session_local('44500000-0000-0000-0000-000000000003',
    '2026-11-11 10:00', '2026-11-11 10:30', '44c00000-0000-0000-0000-000000000003')$$,
  'P0001', 'course_not_found', 'edit: another user''s course');
select throws_ok($$select public.edit_session_local('44500000-0000-0000-0000-000000000003',
    '2026-11-11 10:00', '2026-11-11 10:30', null, '44d00000-0000-0000-0000-000000000004')$$,
  'P0001', 'task_not_found', 'edit: another user''s task');
select throws_ok($$select public.edit_session_local('44500000-0000-0000-0000-0000000000b1', null, null)$$,
  'P0001', 'session_not_found', 'edit: another user''s session, checked before the times');
select throws_ok($$select public.edit_session_local('44500000-0000-0000-0000-000000000005', '2026-11-11 10:00', '2026-11-11 10:30')$$,
  'P0001', 'session_active', 'edit: the active session');
select lives_ok($$select public.edit_session_local('44500000-0000-0000-0000-000000000003', '2026-11-11 10:00', '2026-11-11 10:45')$$,
  'edit: without course and task …');
select results_eq(
  $$select course_id, task_id from public.session_details where session_id = '44500000-0000-0000-0000-000000000003'$$,
  $$values (null::uuid, null::uuid)$$, '… clears them');
-- A task moved to another course later: saving the old pair unchanged is allowed (task 042-v3).
reset role;
update public.tasks set course_id = '44c00000-0000-0000-0000-000000000002' where id = '44d00000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "44000000-0000-0000-0000-0000000000a1", "role": "authenticated"}', true);
select lives_ok($$select public.edit_session_local('44500000-0000-0000-0000-000000000001',
    '2026-11-09 10:00', '2026-11-09 10:20', '44c00000-0000-0000-0000-000000000001', '44d00000-0000-0000-0000-000000000001')$$,
  'edit: an old pair whose task moved is kept when it is not changed');
select results_eq(
  $$select study_seconds from public.get_sessions('2026-11-09', '2026-11-09')$$,
  $$values (900)$$, 'edit: the pause (10:10–10:15) stays inside; 20 min − 5 min');

reset role;
select * from finish();
rollback;

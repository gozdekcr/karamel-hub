-- P2-06 Edit functions (ADR-0007, ADR-0011, ADR-0016; DATABASE.md §3, §5.2; task 042).
-- edit_session, add_manual_session, delete_session: grants, auth.uid() checks, ownership,
-- finished sessions only, time rules with their boundaries, overlap → session_overlap,
-- pause clipping (#51), cascade on delete (#52), and how an edit across midnight changes
-- get_daily_minutes and the streak. The course/task consistency trigger (task 042-v3):
-- the four allowed pairs, mismatches through start_session, add_manual_session and a direct
-- update, a task moved later (old row not locked by unrelated updates), and deleting a
-- course or a task. now() is fixed inside this transaction. Rolled back at the end.
begin;
select plan(89);

-- Users: A main, B another user, F future checks (no active session), C course/task rule,
-- M midnight. The sign-up trigger creates user_settings with the timezone.
insert into auth.users (id, email, raw_user_meta_data) values
  ('42000000-0000-0000-0000-0000000000a1', 'p206_a@example.com', '{"username": "p206_a", "timezone": "Europe/Istanbul"}'),
  ('42000000-0000-0000-0000-0000000000b1', 'p206_b@example.com', '{"username": "p206_b", "timezone": "Europe/Istanbul"}'),
  ('42000000-0000-0000-0000-0000000000f1', 'p206_f@example.com', '{"username": "p206_f", "timezone": "Europe/Istanbul"}'),
  ('42000000-0000-0000-0000-0000000000c1', 'p206_c@example.com', '{"username": "p206_c", "timezone": "Europe/Istanbul"}'),
  ('42000000-0000-0000-0000-0000000000d1', 'p206_m@example.com', '{"username": "p206_m", "timezone": "Europe/Istanbul"}');

-- C's courses and tasks; B's course and task.
insert into public.courses (id, user_id, name) values
  ('42c00000-0000-0000-0000-000000000001', '42000000-0000-0000-0000-0000000000c1', 'Calculus'),
  ('42c00000-0000-0000-0000-000000000002', '42000000-0000-0000-0000-0000000000c1', 'Physics'),
  ('42c00000-0000-0000-0000-000000000003', '42000000-0000-0000-0000-0000000000b1', 'B course');
insert into public.tasks (id, user_id, course_id, title) values
  ('42d00000-0000-0000-0000-000000000001', '42000000-0000-0000-0000-0000000000c1', '42c00000-0000-0000-0000-000000000001', 'Calculus task'),
  ('42d00000-0000-0000-0000-000000000002', '42000000-0000-0000-0000-0000000000c1', '42c00000-0000-0000-0000-000000000002', 'Physics task'),
  ('42d00000-0000-0000-0000-000000000003', '42000000-0000-0000-0000-0000000000c1', null, 'Free task'),
  ('42d00000-0000-0000-0000-000000000004', '42000000-0000-0000-0000-0000000000b1', '42c00000-0000-0000-0000-000000000003', 'B task');

-- A's sessions (UTC times). s1: five pauses for clipping. s2: pauses touching the new range.
-- s3: one pause over the whole session. s4/s5: overlap. s6: active (started an hour ago).
insert into public.sessions (id, user_id, started_at, ended_at) values
  ('42500000-0000-0000-0000-000000000001', '42000000-0000-0000-0000-0000000000a1', '2026-11-02 10:00+00', '2026-11-02 12:00+00'),
  ('42500000-0000-0000-0000-000000000002', '42000000-0000-0000-0000-0000000000a1', '2026-11-03 10:00+00', '2026-11-03 11:00+00'),
  ('42500000-0000-0000-0000-000000000003', '42000000-0000-0000-0000-0000000000a1', '2026-11-04 10:00+00', '2026-11-04 11:00+00'),
  ('42500000-0000-0000-0000-000000000004', '42000000-0000-0000-0000-0000000000a1', '2026-11-05 10:00+00', '2026-11-05 11:00+00'),
  ('42500000-0000-0000-0000-000000000005', '42000000-0000-0000-0000-0000000000a1', '2026-11-05 12:00+00', '2026-11-05 13:00+00'),
  ('42500000-0000-0000-0000-000000000006', '42000000-0000-0000-0000-0000000000a1', now() - interval '1 hour', null),
  ('42500000-0000-0000-0000-0000000000b1', '42000000-0000-0000-0000-0000000000b1', '2026-11-02 10:00+00', '2026-11-02 11:00+00'),
  ('42500000-0000-0000-0000-0000000000f1', '42000000-0000-0000-0000-0000000000f1', '2026-11-06 10:00+00', '2026-11-06 11:00+00');
insert into public.session_details (session_id, user_id, mode)
select s.id, s.user_id, 'free' from public.sessions s
where s.user_id in ('42000000-0000-0000-0000-0000000000a1', '42000000-0000-0000-0000-0000000000b1',
                    '42000000-0000-0000-0000-0000000000f1');
insert into public.session_pauses (id, session_id, user_id, started_at, ended_at) values
  -- s1, edited below to 10:30–11:45
  ('42e00000-0000-0000-0000-000000000001', '42500000-0000-0000-0000-000000000001', '42000000-0000-0000-0000-0000000000a1', '2026-11-02 10:05+00', '2026-11-02 10:20+00'),
  ('42e00000-0000-0000-0000-000000000002', '42500000-0000-0000-0000-000000000001', '42000000-0000-0000-0000-0000000000a1', '2026-11-02 10:25+00', '2026-11-02 10:40+00'),
  ('42e00000-0000-0000-0000-000000000003', '42500000-0000-0000-0000-000000000001', '42000000-0000-0000-0000-0000000000a1', '2026-11-02 11:00+00', '2026-11-02 11:10+00'),
  ('42e00000-0000-0000-0000-000000000004', '42500000-0000-0000-0000-000000000001', '42000000-0000-0000-0000-0000000000a1', '2026-11-02 11:35+00', '2026-11-02 11:50+00'),
  ('42e00000-0000-0000-0000-000000000005', '42500000-0000-0000-0000-000000000001', '42000000-0000-0000-0000-0000000000a1', '2026-11-02 11:52+00', '2026-11-02 11:58+00'),
  -- s2, edited below to 10:15–10:45
  ('42e00000-0000-0000-0000-000000000011', '42500000-0000-0000-0000-000000000002', '42000000-0000-0000-0000-0000000000a1', '2026-11-03 10:00+00', '2026-11-03 10:15+00'),
  ('42e00000-0000-0000-0000-000000000012', '42500000-0000-0000-0000-000000000002', '42000000-0000-0000-0000-0000000000a1', '2026-11-03 10:20+00', '2026-11-03 10:40+00'),
  ('42e00000-0000-0000-0000-000000000013', '42500000-0000-0000-0000-000000000002', '42000000-0000-0000-0000-0000000000a1', '2026-11-03 10:45+00', '2026-11-03 11:00+00'),
  -- s3, edited below to 10:15–10:45
  ('42e00000-0000-0000-0000-000000000021', '42500000-0000-0000-0000-000000000003', '42000000-0000-0000-0000-0000000000a1', '2026-11-04 10:00+00', '2026-11-04 11:00+00'),
  -- B's session
  ('42e00000-0000-0000-0000-0000000000b1', '42500000-0000-0000-0000-0000000000b1', '42000000-0000-0000-0000-0000000000b1', '2026-11-02 10:10+00', '2026-11-02 10:20+00');

-- 1. Structure and grants (SECURITY.md F2, F3, F4) -----------------------------------------------
select has_function('public', 'edit_session', array['uuid', 'timestamp with time zone', 'timestamp with time zone'], 'edit_session exists');
select has_function('public', 'add_manual_session',
  array['timestamp with time zone', 'timestamp with time zone', 'uuid', 'uuid'],
  'add_manual_session exists (no mode argument)');
select has_function('public', 'delete_session', array['uuid'], 'delete_session exists');
select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('edit_session', 'add_manual_session', 'delete_session')
    and not (p.prosecdef and p.proconfig @> array['search_path=""'])
$$, 'the three functions are security definer with an empty search_path (F2)');
select ok(
  has_function_privilege('authenticated', 'public.edit_session(uuid, timestamptz, timestamptz)', 'execute')
  and has_function_privilege('authenticated', 'public.add_manual_session(timestamptz, timestamptz, uuid, uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.delete_session(uuid)', 'execute'),
  'authenticated can execute the three functions');
select ok(
  not has_function_privilege('anon', 'public.edit_session(uuid, timestamptz, timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.add_manual_session(timestamptz, timestamptz, uuid, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.delete_session(uuid)', 'execute'),
  'anon cannot execute them (F3)');
select is_empty($$
  select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('edit_session', 'add_manual_session', 'delete_session')
    and exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE')
$$, 'PUBLIC cannot execute them (F3)');
select ok(
  not has_function_privilege('authenticated', 'private.check_session_task_course()', 'execute')
  and not has_function_privilege('authenticated', 'private.lock_finished_session(uuid, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.check_session_times(timestamptz, timestamptz)', 'execute'),
  'the new private helpers are not executable by authenticated (F4)');
select ok(
  not has_table_privilege('authenticated', 'public.sessions', 'insert')
  and not has_table_privilege('authenticated', 'public.sessions', 'update')
  and not has_table_privilege('authenticated', 'public.sessions', 'delete'),
  'sessions are still written only by functions');

-- 2. Not signed in ---------------------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select throws_ok($$select public.delete_session('42500000-0000-0000-0000-000000000004')$$, '42501', null,
  'anon: no permission');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
select throws_ok($$select public.edit_session('42500000-0000-0000-0000-000000000004', '2026-11-05 10:00+00', '2026-11-05 10:30+00')$$,
  'P0001', 'not_signed_in', 'edit_session: no auth.uid() → not_signed_in');
select throws_ok($$select public.add_manual_session('2026-11-01 10:00+00', '2026-11-01 10:30+00')$$,
  'P0001', 'not_signed_in', 'add_manual_session: no auth.uid() → not_signed_in');
select throws_ok($$select public.delete_session('42500000-0000-0000-0000-000000000004')$$,
  'P0001', 'not_signed_in', 'delete_session: no auth.uid() → not_signed_in');

-- 3. Ownership and finished only (as A) --------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "42000000-0000-0000-0000-0000000000a1", "role": "authenticated"}', true);
select throws_ok($$select public.edit_session('42500000-0000-0000-0000-0000000000b1', '2026-11-02 10:00+00', '2026-11-02 10:30+00')$$,
  'P0001', 'session_not_found', 'edit: another user''s session → session_not_found');
select throws_ok($$select public.delete_session('42500000-0000-0000-0000-0000000000b1')$$,
  'P0001', 'session_not_found', 'delete: another user''s session → session_not_found');
select throws_ok($$select public.edit_session('42500000-0000-0000-0000-00000000dead', '2026-11-02 10:00+00', '2026-11-02 10:30+00')$$,
  'P0001', 'session_not_found', 'edit: unknown id → the same code (F7)');
select throws_ok($$select public.delete_session(null)$$,
  'P0001', 'session_not_found', 'delete: null id → session_not_found');
select throws_ok($$select public.edit_session('42500000-0000-0000-0000-000000000006', now() - interval '2 hours', now() - interval '90 minutes')$$,
  'P0001', 'session_active', 'edit: the active session → session_active');
select throws_ok($$select public.delete_session('42500000-0000-0000-0000-000000000006')$$,
  'P0001', 'session_active', 'delete: the active session → session_active');
-- Ownership comes before the time checks: invalid times on B's session still say not found.
select throws_ok($$select public.edit_session('42500000-0000-0000-0000-0000000000b1', null, null)$$,
  'P0001', 'session_not_found', 'edit: ownership is checked before the times');

-- 4. Time rules and boundaries (as A, then F) ----------------------------------------------------------
select throws_ok($$select public.edit_session('42500000-0000-0000-0000-000000000004', '2026-11-05 10:30+00', '2026-11-05 10:30+00')$$,
  'P0001', 'invalid_session_time', 'edit: start = end → invalid_session_time');
select throws_ok($$select public.edit_session('42500000-0000-0000-0000-000000000004', '2026-11-05 10:30+00', '2026-11-05 10:29:59.999999+00')$$,
  'P0001', 'invalid_session_time', 'edit: start 1 µs after end → invalid_session_time');
select throws_ok($$select public.edit_session('42500000-0000-0000-0000-000000000004', null, '2026-11-05 10:30+00')$$,
  'P0001', 'invalid_session_time', 'edit: null start → invalid_session_time');
select throws_ok($$select public.add_manual_session('2026-11-01 10:00+00', null)$$,
  'P0001', 'invalid_session_time', 'add: null end → invalid_session_time');
select throws_ok($$select public.add_manual_session('2026-11-01 10:30+00', '2026-11-01 10:00+00')$$,
  'P0001', 'invalid_session_time', 'add: start after end → invalid_session_time');

select set_config('request.jwt.claims', '{"sub": "42000000-0000-0000-0000-0000000000f1", "role": "authenticated"}', true);
select throws_ok($$select public.edit_session('42500000-0000-0000-0000-0000000000f1', now() - interval '10 minutes', now() + interval '1 microsecond')$$,
  'P0001', 'session_in_future', 'edit: end 1 µs after now() → session_in_future');
select throws_ok($$select public.add_manual_session(now() + interval '1 minute', now() + interval '2 minutes')$$,
  'P0001', 'session_in_future', 'add: a session entirely in the future → session_in_future');
select lives_ok($$select public.edit_session('42500000-0000-0000-0000-0000000000f1', now() - interval '10 minutes', now())$$,
  'edit: end exactly now() is allowed');
select results_eq(
  $$select started_at, ended_at from public.sessions where id = '42500000-0000-0000-0000-0000000000f1'$$,
  $$values (now() - interval '10 minutes', now())$$,
  'edit: the new times are stored');
select lives_ok($$select public.add_manual_session(now() - interval '20 minutes', now() - interval '10 minutes')$$,
  'add: a session ending exactly where the next one starts is allowed');

-- 5. Overlap → session_overlap (as A) ------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "42000000-0000-0000-0000-0000000000a1", "role": "authenticated"}', true);
select throws_ok($$select public.edit_session('42500000-0000-0000-0000-000000000005', '2026-11-05 10:59:59.999999+00', '2026-11-05 13:00+00')$$,
  'P0001', 'session_overlap', 'edit: 1 µs of overlap → session_overlap');
select lives_ok($$select public.edit_session('42500000-0000-0000-0000-000000000005', '2026-11-05 11:00+00', '2026-11-05 13:00+00')$$,
  'edit: touching the previous session is allowed');
select throws_ok($$select public.add_manual_session('2026-11-05 12:59+00', '2026-11-05 13:30+00')$$,
  'P0001', 'session_overlap', 'add: overlapping a finished session → session_overlap');
select throws_ok($$select public.add_manual_session(now() - interval '30 minutes', now() - interval '10 minutes')$$,
  'P0001', 'session_overlap', 'add: after the active session''s start → session_overlap');
select throws_ok($$select public.edit_session('42500000-0000-0000-0000-000000000005', '2026-11-05 11:00+00', now() - interval '59 minutes')$$,
  'P0001', 'session_overlap', 'edit: stretching into the active session → session_overlap');
select lives_ok($$select public.add_manual_session(now() - interval '2 hours', now() - interval '1 hour')$$,
  'add: ending exactly when the active session started is allowed');
select is(
  (select count(*) from public.sessions where user_id = '42000000-0000-0000-0000-0000000000a1'),
  7::bigint,
  'A has the six seeded sessions and one manual session');

-- 6. Pause clipping (#51) ----------------------------------------------------------------------------
select lives_ok($$select public.edit_session('42500000-0000-0000-0000-000000000001', '2026-11-02 10:30+00', '2026-11-02 11:45+00')$$,
  's1 edited to 10:30–11:45');
select results_eq(
  $$select id, started_at, ended_at from public.session_pauses
    where session_id = '42500000-0000-0000-0000-000000000001' order by started_at$$,
  $$values
    ('42e00000-0000-0000-0000-000000000002'::uuid, '2026-11-02 10:30+00'::timestamptz, '2026-11-02 10:40+00'::timestamptz),
    ('42e00000-0000-0000-0000-000000000003', '2026-11-02 11:00+00', '2026-11-02 11:10+00'),
    ('42e00000-0000-0000-0000-000000000004', '2026-11-02 11:35+00', '2026-11-02 11:45+00')$$,
  's1: pauses outside removed (before and after), partial ones clipped (start and end), the inner one unchanged');
select lives_ok($$select public.edit_session('42500000-0000-0000-0000-000000000002', '2026-11-03 10:15+00', '2026-11-03 10:45+00')$$,
  's2 edited to 10:15–10:45');
select results_eq(
  $$select id, started_at, ended_at from public.session_pauses
    where session_id = '42500000-0000-0000-0000-000000000002' order by started_at$$,
  $$values ('42e00000-0000-0000-0000-000000000012'::uuid, '2026-11-03 10:20+00'::timestamptz, '2026-11-03 10:40+00'::timestamptz)$$,
  's2: a pause ending exactly at the new start and one starting exactly at the new end are removed');
select lives_ok($$select public.edit_session('42500000-0000-0000-0000-000000000003', '2026-11-04 10:15+00', '2026-11-04 10:45+00')$$,
  's3 edited to 10:15–10:45');
select results_eq(
  $$select started_at, ended_at from public.session_pauses where session_id = '42500000-0000-0000-0000-000000000003'$$,
  $$values ('2026-11-04 10:15+00'::timestamptz, '2026-11-04 10:45+00'::timestamptz)$$,
  's3: a pause covering the whole new range is clipped to it');
select lives_ok($$select public.edit_session('42500000-0000-0000-0000-000000000003', '2026-11-04 09:00+00', '2026-11-04 11:30+00')$$,
  's3 made longer');
select results_eq(
  $$select started_at, ended_at from public.session_pauses where session_id = '42500000-0000-0000-0000-000000000003'$$,
  $$values ('2026-11-04 10:15+00'::timestamptz, '2026-11-04 10:45+00'::timestamptz)$$,
  's3: making a session longer leaves its pauses unchanged');

-- 7. Manual sessions and delete -----------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "42000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select results_eq(
  $$select is_manual, user_id, started_at, ended_at
    from public.add_manual_session('2026-11-10 08:00+00', '2026-11-10 09:00+00',
      '42c00000-0000-0000-0000-000000000001', '42d00000-0000-0000-0000-000000000001')$$,
  $$values (true, '42000000-0000-0000-0000-0000000000c1'::uuid, '2026-11-10 08:00+00'::timestamptz, '2026-11-10 09:00+00'::timestamptz)$$,
  'add: the session is manual, the caller''s, with the given times');
select results_eq(
  $$select d.mode, d.course_id, d.task_id from public.session_details d join public.sessions s on s.id = d.session_id
    where s.started_at = '2026-11-10 08:00+00'$$,
  $$values ('free'::text, '42c00000-0000-0000-0000-000000000001'::uuid, '42d00000-0000-0000-0000-000000000001'::uuid)$$,
  'add: details with mode free, the course and the task');
select throws_ok($$select public.add_manual_session('2026-11-10 10:00+00', '2026-11-10 11:00+00', '42c00000-0000-0000-0000-000000000003')$$,
  'P0001', 'course_not_found', 'add: another user''s course → course_not_found');
select throws_ok($$select public.add_manual_session('2026-11-10 10:00+00', '2026-11-10 11:00+00', null, '42d00000-0000-0000-0000-000000000004')$$,
  'P0001', 'task_not_found', 'add: another user''s task → task_not_found');
select lives_ok($$select public.edit_session(
    (select id from public.sessions where started_at = '2026-11-10 08:00+00' and user_id = '42000000-0000-0000-0000-0000000000c1'),
    '2026-11-10 08:00+00', '2026-11-10 08:30+00')$$,
  'edit: a manual session can be edited');
select is(
  (select is_manual from public.sessions where started_at = '2026-11-10 08:00+00' and user_id = '42000000-0000-0000-0000-0000000000c1'),
  true, 'edit: is_manual stays true');

select set_config('request.jwt.claims', '{"sub": "42000000-0000-0000-0000-0000000000a1", "role": "authenticated"}', true);
select lives_ok($$select public.delete_session('42500000-0000-0000-0000-000000000001')$$, 'delete: s1 deleted');
reset role;
select is(
  (select count(*) from public.sessions where id = '42500000-0000-0000-0000-000000000001')
  + (select count(*) from public.session_pauses where session_id = '42500000-0000-0000-0000-000000000001')
  + (select count(*) from public.session_details where session_id = '42500000-0000-0000-0000-000000000001'),
  0::bigint, 'delete: the session, its pauses and its details are gone');
select results_eq(
  $$select s.started_at, s.ended_at, (select count(*) from public.session_pauses p where p.session_id = s.id)
    from public.sessions s where s.id = '42500000-0000-0000-0000-0000000000b1'$$,
  $$values ('2026-11-02 10:00+00'::timestamptz, '2026-11-02 11:00+00'::timestamptz, 1::bigint)$$,
  'B''s session and pause are untouched');
select results_eq(
  $$select started_at, ended_at from public.sessions where id = '42500000-0000-0000-0000-000000000006'$$,
  $$values (now() - interval '1 hour', null::timestamptz)$$,
  'A''s active session is untouched');

-- 8. Course and task consistency (task 042-v3) --------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "42000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
-- The four allowed pairs.
select lives_ok($$select public.add_manual_session('2026-11-11 08:00+00', '2026-11-11 08:30+00')$$,
  'pair: no course, no task');
select lives_ok($$select public.add_manual_session('2026-11-11 09:00+00', '2026-11-11 09:30+00', '42c00000-0000-0000-0000-000000000001')$$,
  'pair: a course, no task');
select lives_ok($$select public.add_manual_session('2026-11-11 10:00+00', '2026-11-11 10:30+00', '42c00000-0000-0000-0000-000000000001', '42d00000-0000-0000-0000-000000000001')$$,
  'pair: a course and its task');
select lives_ok($$select public.add_manual_session('2026-11-11 11:00+00', '2026-11-11 11:30+00', null, '42d00000-0000-0000-0000-000000000003')$$,
  'pair: no course and a task without a course');
-- Mismatches through add_manual_session.
select throws_ok($$select public.add_manual_session('2026-11-11 12:00+00', '2026-11-11 12:30+00', '42c00000-0000-0000-0000-000000000001', '42d00000-0000-0000-0000-000000000002')$$,
  'P0001', 'task_course_mismatch', 'add: Calculus with a Physics task → task_course_mismatch');
select throws_ok($$select public.add_manual_session('2026-11-11 12:00+00', '2026-11-11 12:30+00', '42c00000-0000-0000-0000-000000000001', '42d00000-0000-0000-0000-000000000003')$$,
  'P0001', 'task_course_mismatch', 'add: a course with a task without a course → task_course_mismatch');
select throws_ok($$select public.add_manual_session('2026-11-11 12:00+00', '2026-11-11 12:30+00', null, '42d00000-0000-0000-0000-000000000001')$$,
  'P0001', 'task_course_mismatch', 'add: no course with a Calculus task → task_course_mismatch');
select is((select count(*) from public.sessions where started_at = '2026-11-11 12:00+00'), 0::bigint,
  'add: a refused pair leaves no session behind');
-- Through start_session.
select throws_ok($$select public.start_session('free', '42c00000-0000-0000-0000-000000000001', '42d00000-0000-0000-0000-000000000002')$$,
  'P0001', 'task_course_mismatch', 'start_session: Calculus with a Physics task → task_course_mismatch');
select is((select count(*) from public.sessions where ended_at is null), 0::bigint,
  'start_session: a refused pair leaves no active session');
select lives_ok($$select public.start_session('free', '42c00000-0000-0000-0000-000000000002', '42d00000-0000-0000-0000-000000000002')$$,
  'start_session: Physics with its task is allowed');
-- Through a direct update (K8). The 10:00 session has Calculus + Calculus task.
select throws_ok($$update public.session_details d set task_id = '42d00000-0000-0000-0000-000000000002'
    from public.sessions s where s.id = d.session_id and s.started_at = '2026-11-11 10:00+00'$$,
  'P0001', 'task_course_mismatch', 'update: Calculus with a Physics task → task_course_mismatch');
select throws_ok($$update public.session_details d set course_id = null
    from public.sessions s where s.id = d.session_id and s.started_at = '2026-11-11 10:00+00'$$,
  'P0001', 'task_course_mismatch', 'update: clearing the course but keeping its task → task_course_mismatch');
select lives_ok($$update public.session_details d
    set course_id = '42c00000-0000-0000-0000-000000000002', task_id = '42d00000-0000-0000-0000-000000000002'
    from public.sessions s where s.id = d.session_id and s.started_at = '2026-11-11 10:00+00'$$,
  'update: changing both to Physics and its task is allowed');
select lives_ok($$update public.session_details d set course_id = null, task_id = null
    from public.sessions s where s.id = d.session_id and s.started_at = '2026-11-11 09:00+00'$$,
  'update: clearing both is allowed');
select throws_ok($$update public.session_details d set course_id = '42c00000-0000-0000-0000-000000000003'
    from public.sessions s where s.id = d.session_id and s.started_at = '2026-11-11 08:00+00'$$,
  '23503', null, 'update: another user''s course is still refused by the foreign key');
-- A task moved to another course later: the manual session of 10 Nov 08:00 (section 7,
-- Calculus + Calculus task) now has a stale pair.
reset role;
update public.tasks set course_id = '42c00000-0000-0000-0000-000000000002'
where id = '42d00000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "42000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select lives_ok($$update public.session_details d set course_id = '42c00000-0000-0000-0000-000000000001'
    from public.sessions s where s.id = d.session_id and s.started_at = '2026-11-10 08:00+00'$$,
  'moved task: an update that changes neither link does not lock the old row');
select lives_ok($$select public.edit_session(
    (select id from public.sessions where started_at = '2026-11-10 08:00+00' and user_id = '42000000-0000-0000-0000-0000000000c1'),
    '2026-11-10 08:00+00', '2026-11-10 08:45+00')$$,
  'moved task: editing the old session''s times still works');
reset role;
select lives_ok($$update public.session_details d set mode = 'pomodoro'
    from public.sessions s where s.id = d.session_id and s.started_at = '2026-11-10 08:00+00'$$,
  'moved task: an update of another column does not lock the old row');
select results_eq(
  $$select d.course_id, d.task_id from public.session_details d join public.sessions s on s.id = d.session_id
    where s.started_at = '2026-11-10 08:00+00'$$,
  $$values ('42c00000-0000-0000-0000-000000000001'::uuid, '42d00000-0000-0000-0000-000000000001'::uuid)$$,
  'moved task: the old session keeps its course and task');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "42000000-0000-0000-0000-0000000000c1", "role": "authenticated"}', true);
select throws_ok($$update public.session_details d set course_id = null
    from public.sessions s where s.id = d.session_id and s.started_at = '2026-11-10 08:00+00'$$,
  'P0001', 'task_course_mismatch', 'moved task: changing a link is checked against the task''s current course');
-- Deleting a course or a task only clears the links (foreign-key actions are not blocked).
-- First the old course of the moved task: the old row becomes (no course, a Physics task),
-- which the trigger would refuse if it checked foreign-key actions.
reset role;
select lives_ok($$delete from public.courses where id = '42c00000-0000-0000-0000-000000000001'$$,
  'moved task: deleting the task''s old course is not blocked');
select results_eq(
  $$select d.course_id, d.task_id from public.session_details d join public.sessions s on s.id = d.session_id
    where s.started_at = '2026-11-10 08:00+00'$$,
  $$values (null::uuid, '42d00000-0000-0000-0000-000000000001'::uuid)$$,
  'moved task: the old session''s course is cleared, its task kept');
select lives_ok($$delete from public.courses where id = '42c00000-0000-0000-0000-000000000002'$$,
  'delete a course used by sessions together with its tasks');
select is(
  (select count(*) from public.session_details
   where user_id = '42000000-0000-0000-0000-0000000000c1' and course_id = '42c00000-0000-0000-0000-000000000002'),
  0::bigint, 'the deleted course is cleared from the sessions');
select lives_ok($$delete from public.tasks where id = '42d00000-0000-0000-0000-000000000003'$$,
  'delete a task used by a session');
select is(
  (select count(*) from public.session_details where task_id = '42d00000-0000-0000-0000-000000000003'),
  0::bigint, 'the deleted task is cleared from the sessions');

-- 9. An edit across midnight: daily minutes and the streak (GAMIFICATION.md §4, Istanbul) -------------
-- Mon 9 Nov 30 min · Tue 10 none (forgiven) · Wed 11: 22:00–22:20 (20 min, the 2nd miss of the
-- week) · Thu 12: 10:00–10:30. Then Wednesday's session is moved to 23:30–00:40.
insert into public.sessions (id, user_id, started_at, ended_at) values
  ('42500000-0000-0000-0000-0000000000d1', '42000000-0000-0000-0000-0000000000d1',
   timestamp '2026-11-09 10:00' at time zone 'Europe/Istanbul', timestamp '2026-11-09 10:30' at time zone 'Europe/Istanbul'),
  ('42500000-0000-0000-0000-0000000000d2', '42000000-0000-0000-0000-0000000000d1',
   timestamp '2026-11-11 22:00' at time zone 'Europe/Istanbul', timestamp '2026-11-11 22:20' at time zone 'Europe/Istanbul'),
  ('42500000-0000-0000-0000-0000000000d3', '42000000-0000-0000-0000-0000000000d1',
   timestamp '2026-11-12 10:00' at time zone 'Europe/Istanbul', timestamp '2026-11-12 10:30' at time zone 'Europe/Istanbul');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "42000000-0000-0000-0000-0000000000d1", "role": "authenticated"}', true);
select results_eq(
  $$select day, minutes from public.get_daily_minutes('2026-11-11', '2026-11-12') order by day$$,
  $$values ('2026-11-11'::date, 20), ('2026-11-12'::date, 30)$$,
  'midnight: before the edit, Wednesday 20 min, Thursday 30 min');
reset role;
select results_eq(
  $$select * from private.streak('42000000-0000-0000-0000-0000000000d1', '2026-11-12')$$,
  $$values (1, 1)$$,
  'midnight: before the edit the streak is 1 (Wednesday was the 2nd miss of the week)');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "42000000-0000-0000-0000-0000000000d1", "role": "authenticated"}', true);
select lives_ok($$select public.edit_session('42500000-0000-0000-0000-0000000000d2',
    timestamp '2026-11-11 23:30' at time zone 'Europe/Istanbul', timestamp '2026-11-12 00:40' at time zone 'Europe/Istanbul')$$,
  'midnight: Wednesday''s session moved to 23:30–00:40');
select results_eq(
  $$select day, minutes from public.get_daily_minutes('2026-11-11', '2026-11-12') order by day$$,
  $$values ('2026-11-11'::date, 30), ('2026-11-12'::date, 70)$$,
  'midnight: after the edit, Wednesday 30 min and Thursday 40 + 30 min (split at midnight)');
reset role;
select results_eq(
  $$select * from private.streak('42000000-0000-0000-0000-0000000000d1', '2026-11-12')$$,
  $$values (3, 3)$$,
  'midnight: after the edit the streak is 3 (Mon, Tue forgiven, Wed, Thu)');
set local role authenticated;
select lives_ok($$select public.delete_session('42500000-0000-0000-0000-0000000000d2')$$,
  'midnight: the session is deleted');
reset role;
select results_eq(
  $$select * from private.streak('42000000-0000-0000-0000-0000000000d1', '2026-11-12')$$,
  $$values (1, 1)$$,
  'midnight: after the delete Wednesday is missed again and the streak is back to 1');

select * from finish();
rollback;

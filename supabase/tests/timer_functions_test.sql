-- P1-10 Timer functions (ADR-0003, ADR-0007; DATABASE.md §5.1; UI_UX.md §3.3; SECURITY.md F1–F3).
-- auth.uid() checks, server time, double end, Pomodoro `at` validation, ending in the past.
-- now() is fixed inside this transaction, so "time passing" is simulated by moving rows
-- back as postgres between calls. Runs in a transaction that is rolled back.
begin;
select plan(74);

-- Users: A free-mode flow, B another user, C Pomodoro, D ending in the past.
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.com', '{"username": "user_a"}'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.com', '{"username": "user_b"}'),
  ('33333333-3333-3333-3333-333333333333', 'c@example.com', '{"username": "user_c"}'),
  ('44444444-4444-4444-4444-444444444444', 'd@example.com', '{"username": "user_d"}');
insert into public.courses (id, user_id, name) values
  ('a0000000-0000-0000-0000-00000000c001', '11111111-1111-1111-1111-111111111111', 'Math'),
  ('b0000000-0000-0000-0000-00000000c001', '22222222-2222-2222-2222-222222222222', 'Physics');
-- "Chapter 1" is a Math task: a session's task must belong to its course (task 042-v3).
insert into public.tasks (id, user_id, course_id, title) values
  ('a0000000-0000-0000-0000-00000000d001', '11111111-1111-1111-1111-111111111111',
   'a0000000-0000-0000-0000-00000000c001', 'Chapter 1'),
  ('b0000000-0000-0000-0000-00000000d001', '22222222-2222-2222-2222-222222222222', null, 'B task');
-- B is studying; nothing A does may touch it.
insert into public.sessions (id, user_id, started_at) values
  ('b0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', now() - interval '1 hour');
insert into public.session_details (session_id, user_id, mode) values
  ('b0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'free');

-- Structure and grants (SECURITY.md F2, F3) ---------------------------------------------------
select has_function('public', 'start_session', array['text', 'uuid', 'uuid'], 'start_session exists');
select has_function('public', 'pause_session', array['timestamp with time zone'], 'pause_session exists');
select has_function('public', 'resume_session', array[]::text[], 'resume_session exists');
select has_function('public', 'end_session', array['timestamp with time zone'], 'end_session exists');
select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname in ('start_session', 'pause_session', 'resume_session', 'end_session')
    and not (p.prosecdef and p.proconfig @> array['search_path=""'])
$$, 'the four functions are security definer with an empty search_path (F2)');
select ok(
  has_function_privilege('authenticated', 'public.start_session(text, uuid, uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.pause_session(timestamptz)', 'execute')
  and has_function_privilege('authenticated', 'public.resume_session()', 'execute')
  and has_function_privilege('authenticated', 'public.end_session(timestamptz)', 'execute'),
  'authenticated can execute the four functions');
select ok(
  not has_function_privilege('anon', 'public.start_session(text, uuid, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.pause_session(timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.resume_session()', 'execute')
  and not has_function_privilege('anon', 'public.end_session(timestamptz)', 'execute'),
  'anon cannot execute them (F3)');
select is_empty($$
  select p.oid::regprocedure::text
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname in ('start_session', 'pause_session', 'resume_session', 'end_session')
    and exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE')
$$, 'PUBLIC cannot execute them (F3)');
select is_empty($$
  select p.oid::regprocedure::text
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private' and has_function_privilege('authenticated', p.oid, 'execute')
    and p.oid not in ('private.is_room_member(uuid)'::regprocedure, 'private.shares_room_with(uuid)'::regprocedure,
                      'private.is_room_topic_member()'::regprocedure)
$$, 'the helpers in private are not executable by authenticated (F4; K15 RLS helpers excepted)');

-- No signed-in user (F1) -------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select throws_ok($$select public.start_session('free')$$, '42501', null,
  'anon cannot call start_session');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
select throws_ok($$select public.start_session('free')$$, 'P0001', 'not_signed_in',
  'start_session without auth.uid() is refused');
select throws_ok($$select public.pause_session()$$, 'P0001', 'not_signed_in',
  'pause_session without auth.uid() is refused');
select throws_ok($$select public.resume_session()$$, 'P0001', 'not_signed_in',
  'resume_session without auth.uid() is refused');
select throws_ok($$select public.end_session()$$, 'P0001', 'not_signed_in',
  'end_session without auth.uid() is refused');

-- A: free mode -------------------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);

select throws_ok($$select public.pause_session()$$, 'P0001', 'no_active_session',
  'pause without an active session is refused');
select throws_ok($$select public.resume_session()$$, 'P0001', 'no_active_session',
  'resume without an active session is refused');
select throws_ok($$select public.end_session()$$, 'P0001', 'no_active_session',
  'end without an active session is refused');

select throws_ok($$select public.start_session('sprint')$$, 'P0001', 'invalid_mode',
  'an unknown mode is refused');
select throws_ok($$select public.start_session(null)$$, 'P0001', 'invalid_mode',
  'a missing mode is refused');
select throws_ok($$select public.start_session('free', 'b0000000-0000-0000-0000-00000000c001')$$,
  'P0001', 'course_not_found', 'another user''s course is refused');
select throws_ok($$select public.start_session('free', gen_random_uuid())$$,
  'P0001', 'course_not_found', 'a missing course gives the same error (F7)');
select throws_ok($$select public.start_session('free', null, 'b0000000-0000-0000-0000-00000000d001')$$,
  'P0001', 'task_not_found', 'another user''s task is refused');

select lives_ok($$select public.start_session('free',
  'a0000000-0000-0000-0000-00000000c001', 'a0000000-0000-0000-0000-00000000d001')$$,
  'A starts a free session with their course and task');
select results_eq($$select started_at = now(), ended_at is null, is_manual from public.sessions$$,
  $$values (true, true, false)$$,
  'the session starts at the server''s time, is active and not manual');
select results_eq($$select mode, course_id, task_id from public.session_details$$,
  $$values ('free'::text, 'a0000000-0000-0000-0000-00000000c001'::uuid, 'a0000000-0000-0000-0000-00000000d001'::uuid)$$,
  'the details hold the mode, course and task');
select throws_ok($$select public.start_session('free')$$, 'P0001', 'session_already_active',
  'a second start is refused with a clear code');
select results_eq($$select count(*)::int from public.sessions$$, $$values (1)$$,
  'still one session');

select throws_ok($$select public.resume_session()$$, 'P0001', 'not_paused',
  'resume without a pause is refused');
select throws_ok($$select public.pause_session(now())$$, 'P0001', 'pause_time_not_allowed',
  'a pause time is not accepted in free mode');

-- 1 hour passes.
reset role;
update public.sessions set started_at = started_at - interval '1 hour'
where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;

select lives_ok($$select public.pause_session()$$, 'A pauses');
select results_eq($$select started_at = now(), ended_at is null from public.session_pauses$$,
  $$values (true, true)$$, 'the pause starts at the server''s time and is open');
select throws_ok($$select public.pause_session()$$, 'P0001', 'already_paused',
  'a second pause is refused');

-- 10 minutes of pause pass.
reset role;
update public.session_pauses set started_at = started_at - interval '10 minutes'
where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;

select lives_ok($$select public.resume_session()$$, 'A resumes');
select results_eq($$select ended_at = now() from public.session_pauses$$, $$values (true)$$,
  'the pause ends at the server''s time');

select throws_ok($$select public.end_session(now() + interval '1 minute')$$, 'P0001',
  'invalid_end_time', 'an end time in the future is refused');
select throws_ok($$select public.end_session(now() - interval '2 hours')$$, 'P0001',
  'invalid_end_time', 'an end time before the start is refused');

-- 30 minutes pass (the first pause moves back with them). A pauses again 5 minutes ago and
-- ends while paused: the pause is closed at the end.
reset role;
update public.session_pauses
set started_at = started_at - interval '30 minutes', ended_at = ended_at - interval '30 minutes'
where user_id = '11111111-1111-1111-1111-111111111111';
update public.sessions set started_at = started_at - interval '30 minutes'
where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select lives_ok($$select public.pause_session()$$, 'A pauses again');
reset role;
update public.session_pauses set started_at = started_at - interval '5 minutes'
where user_id = '11111111-1111-1111-1111-111111111111' and ended_at is null;
set local role authenticated;

select lives_ok($$select public.end_session()$$, 'A ends the session');
select results_eq($$select ended_at = now() from public.sessions$$, $$values (true)$$,
  'the session ends at the server''s time');
select is_empty($$select 1 from public.session_pauses where ended_at is null$$,
  'the open pause was closed');
select results_eq($$select count(*)::int, count(*) filter (where ended_at = now())::int
  from public.session_pauses$$, $$values (2, 1)$$,
  'the earlier pause is unchanged; the running one ends with the session');

-- Double end (two tabs): the second call finds no active session; nothing changes.
select throws_ok($$select public.end_session()$$, 'P0001', 'no_active_session',
  'a second end is refused (double end)');
select throws_ok($$select public.pause_session()$$, 'P0001', 'no_active_session',
  'pause after the end is refused');
select results_eq($$select count(*)::int from public.sessions where ended_at is not null$$,
  $$values (1)$$, 'A has one finished session');

-- A starts again right after: touching the previous session is allowed.
select lives_ok($$select public.start_session('free')$$,
  'a new session can start when the previous one ended');
select results_eq($$select count(*)::int, count(*) filter (where ended_at is null)::int
  from public.sessions$$, $$values (2, 1)$$, 'A now has one finished and one active session');

-- B was never touched.
reset role;
select results_eq($$select ended_at is null from public.sessions
  where id = 'b0000000-0000-0000-0000-000000000001'$$, $$values (true)$$,
  'B''s active session is untouched by A''s calls');
select is_empty($$select 1 from public.session_pauses where user_id = '22222222-2222-2222-2222-222222222222'$$,
  'B has no pauses from A''s calls');

-- C: Pomodoro (UI_UX.md §3.3, #68) -----------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated"}', true);
select lives_ok($$select public.start_session('pomodoro')$$, 'C starts a Pomodoro session');

select throws_ok($$select public.pause_session(now() + interval '25 minutes')$$, 'P0001',
  'invalid_pause_time', 'a work-phase end in the future is refused');

-- 30 minutes pass: the first work phase ended 5 minutes ago.
reset role;
update public.sessions set started_at = now() - interval '30 minutes'
where user_id = '33333333-3333-3333-3333-333333333333';
set local role authenticated;

select throws_ok($$select public.pause_session()$$, 'P0001', 'pause_time_required',
  'a Pomodoro pause needs the work-phase end');
select throws_ok($$select public.pause_session(now() - interval '6 minutes')$$, 'P0001',
  'invalid_pause_time', 'a time 1 minute before the phase end is refused');
select throws_ok($$select public.pause_session(now() - interval '5 minutes' + interval '2 seconds')$$,
  'P0001', 'invalid_pause_time', 'a time 2 seconds after the phase end is refused');
select throws_ok($$select public.pause_session(now() - interval '1 minute')$$, 'P0001',
  'invalid_pause_time', 'the click time instead of the phase end is refused');
select lives_ok($$select public.pause_session(now() - interval '5 minutes' + interval '0.4 seconds')$$,
  'a time within 1 second of the phase end is accepted (browser milliseconds)');
select results_eq($$select started_at = now() - interval '5 minutes', ended_at is null
  from public.session_pauses$$, $$values (true, true)$$,
  'the break starts at the exact phase end (server value), even though the page was closed');

select lives_ok($$select public.resume_session()$$, 'C clicks Continue');

-- 40 minutes back in time for everything: session started 70 min ago, break 45–40 min ago,
-- so the second work phase started 40 min ago and ended 15 min ago.
reset role;
update public.sessions set started_at = started_at - interval '40 minutes'
where user_id = '33333333-3333-3333-3333-333333333333';
update public.session_pauses
set started_at = started_at - interval '40 minutes', ended_at = ended_at - interval '40 minutes'
where user_id = '33333333-3333-3333-3333-333333333333';
set local role authenticated;

select throws_ok($$select public.pause_session(now() - interval '20 minutes')$$, 'P0001',
  'invalid_pause_time', 'the phase end counted from the session start (not the last Continue) is refused');
select lives_ok($$select public.pause_session(now() - interval '15 minutes')$$,
  'the second break starts 25 minutes after the last Continue');
select results_eq($$select count(*)::int from public.session_pauses where started_at = now() - interval '15 minutes'$$,
  $$values (1)$$, 'the second break is stored at the second phase end');
select throws_ok($$select public.pause_session(now() - interval '15 minutes')$$, 'P0001',
  'already_paused', 'a break cannot start twice');

-- C stops during the break: the break is closed at the end, the session is finished.
select lives_ok($$select public.end_session()$$, 'C stops during the break');
select results_eq($$select count(*)::int from public.session_pauses where ended_at is null$$,
  $$values (0)$$, 'no open pause is left');

-- D: ending in the past (the "end at last heartbeat" suggestion, ADR-0007) --------------------
reset role;
insert into public.sessions (id, user_id, started_at) values
  ('d0000000-0000-0000-0000-000000000001', '44444444-4444-4444-4444-444444444444', now() - interval '2 hours');
insert into public.session_details (session_id, user_id, mode) values
  ('d0000000-0000-0000-0000-000000000001', '44444444-4444-4444-4444-444444444444', 'free');
insert into public.session_pauses (session_id, user_id, started_at, ended_at) values
  ('d0000000-0000-0000-0000-000000000001', '44444444-4444-4444-4444-444444444444',
   now() - interval '90 minutes', now() - interval '80 minutes'),
  ('d0000000-0000-0000-0000-000000000001', '44444444-4444-4444-4444-444444444444',
   now() - interval '30 minutes', now() - interval '20 minutes'),
  ('d0000000-0000-0000-0000-000000000001', '44444444-4444-4444-4444-444444444444',
   now() - interval '10 minutes', null);
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "44444444-4444-4444-4444-444444444444", "role": "authenticated"}', true);

select lives_ok($$select public.end_session(now() - interval '25 minutes')$$,
  'D ends the session 25 minutes ago');
select results_eq($$select ended_at = now() - interval '25 minutes' from public.sessions$$,
  $$values (true)$$, 'the session ends at the given time');
select results_eq($$
  select extract(epoch from now() - started_at)::int / 60, extract(epoch from now() - ended_at)::int / 60
  from public.session_pauses order by started_at
$$, $$values (90, 80), (30, 25)$$,
  'a pause before the end is kept, a pause across the end is cut there, a pause after it is removed');
select throws_ok($$select public.end_session()$$, 'P0001', 'no_active_session',
  'D''s second end is refused');

-- Each user sees only their own result rows (RLS, P1-09).
select results_eq($$select count(*)::int from public.sessions$$, $$values (1)$$,
  'D reads only their own session');

-- Return values ----------------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub": "44444444-4444-4444-4444-444444444444", "role": "authenticated"}', true);
select results_eq($$select (public.start_session('free')).user_id$$,
  $$values ('44444444-4444-4444-4444-444444444444'::uuid)$$, 'start_session returns the new session');
reset role;
update public.sessions set started_at = now() - interval '5 minutes'
where user_id = '44444444-4444-4444-4444-444444444444' and ended_at is null;
set local role authenticated;
select results_eq($$select (public.pause_session()).ended_at is null$$, $$values (true)$$,
  'pause_session returns the open pause');
reset role;
update public.session_pauses set started_at = now() - interval '1 minute'
where user_id = '44444444-4444-4444-4444-444444444444' and ended_at is null;
set local role authenticated;
select results_eq($$select (public.resume_session()).ended_at = now()$$, $$values (true)$$,
  'resume_session returns the closed pause');
select results_eq($$select (public.end_session()).ended_at = now()$$, $$values (true)$$,
  'end_session returns the finished session');

-- The helpers cannot be called directly.
select throws_ok($$select private.require_user()$$, '42501', null,
  'private.require_user is not callable by authenticated');
select throws_ok($$select private.lock_active_session('44444444-4444-4444-4444-444444444444')$$,
  '42501', null, 'private.lock_active_session is not callable by authenticated');

select * from finish();
rollback;

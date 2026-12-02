-- P2-04 Per-course study minutes (get_course_minutes; ADR-0036; DATABASE.md §7; task
-- 037-v2, D6). Range bounds at midnight in the user's timezone, sessions across both range
-- edges, pauses clipped to the range (one across the end), seconds summed per course then
-- rounded down (K2), "no course" last (none chosen or the course deleted), archived courses
-- flagged, less than a minute left out, running sessions not counted (K3), daylight saving,
-- isolation between users, range errors, auth and grants. Sessions are inserted directly as
-- postgres. Runs in a transaction that is rolled back.
begin;
select plan(15);

insert into auth.users (id, email, raw_user_meta_data) values
  ('40000000-0000-0000-0000-000000000001', 'cm_a@example.com', '{"username": "p204_a", "timezone": "Europe/Istanbul"}'),
  ('40000000-0000-0000-0000-000000000002', 'cm_b@example.com', '{"username": "p204_b", "timezone": "Europe/Istanbul"}'),
  ('40000000-0000-0000-0000-000000000003', 'cm_r@example.com', '{"username": "p204_r", "timezone": "Europe/Istanbul"}'),
  ('40000000-0000-0000-0000-000000000004', 'cm_d@example.com', '{"username": "p204_d", "timezone": "Europe/Berlin"}');

insert into public.courses (id, user_id, name, archived_at) values
  ('41000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'Calculus', null),
  ('41000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000001', 'Physics', now()),
  ('41000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000001', 'Chemistry', null),
  ('41000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', 'Biology', null),
  ('41000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000002', 'B course', null);

-- A finished session (local times in p_tz) with its details row; returns its id.
create function pg_temp.session(
  p_user uuid, p_start timestamp, p_end timestamp, p_course uuid, p_tz text default 'Europe/Istanbul'
)
returns uuid
language plpgsql
as $$
declare
  v_id uuid;
begin
  insert into public.sessions (user_id, started_at, ended_at)
  values (p_user, p_start at time zone p_tz, p_end at time zone p_tz)
  returning id into v_id;
  insert into public.session_details (session_id, user_id, mode, course_id)
  values (v_id, p_user, 'free', p_course);
  return v_id;
end;
$$;

create function pg_temp.pause(p_session uuid, p_start timestamp, p_end timestamp)
returns void
language sql
as $$
  insert into public.session_pauses (session_id, user_id, started_at, ended_at)
  select s.id, s.user_id, p_start at time zone 'Europe/Istanbul', p_end at time zone 'Europe/Istanbul'
  from public.sessions s where s.id = p_session;
$$;

-- User A, range Monday 2026-11-02 … Sunday 2026-11-08 (Istanbul, UTC+3).
-- Calculus: 90 min on Tue + the 30 min after midnight of a session from Sun 23:30
--           (the 30 min before the range start do not count) = 7200 s = 120 min.
select pg_temp.session('40000000-0000-0000-0000-000000000001', '2026-11-01 23:30', '2026-11-02 00:30',
  '41000000-0000-0000-0000-000000000001');
select pg_temp.session('40000000-0000-0000-0000-000000000001', '2026-11-03 10:00', '2026-11-03 11:30',
  '41000000-0000-0000-0000-000000000001');
-- Physics (archived): 45 min with a 15-min pause on Wed = 1800 s; and Sun 23:30 → Mon 00:30
-- with a pause 23:50 → 00:10: inside the range 30 min − 10 min of pause = 1200 s.
-- Total 3000 s = 50 min.
select pg_temp.pause(
  pg_temp.session('40000000-0000-0000-0000-000000000001', '2026-11-04 10:00', '2026-11-04 10:45',
    '41000000-0000-0000-0000-000000000002'),
  '2026-11-04 10:10', '2026-11-04 10:25');
select pg_temp.pause(
  pg_temp.session('40000000-0000-0000-0000-000000000001', '2026-11-08 23:30', '2026-11-09 00:30',
    '41000000-0000-0000-0000-000000000002'),
  '2026-11-08 23:50', '2026-11-09 00:10');
-- No course: 20 min 30 s without a course, 25 min 40 s of Chemistry (deleted below) and
-- 60 min without a course: 1230 + 1540 + 3600 = 6370 s = 106 min (K2; per session it would
-- be 20 + 25 + 60 = 105). Larger than Physics, but always last.
select pg_temp.session('40000000-0000-0000-0000-000000000001', '2026-11-05 10:00', '2026-11-05 10:20:30', null);
select pg_temp.session('40000000-0000-0000-0000-000000000001', '2026-11-06 10:00', '2026-11-06 10:25:40',
  '41000000-0000-0000-0000-000000000003');
select pg_temp.session('40000000-0000-0000-0000-000000000001', '2026-11-06 14:00', '2026-11-06 15:00', null);
delete from public.courses where id = '41000000-0000-0000-0000-000000000003';
-- Biology: 50 s, less than a minute: no row.
select pg_temp.session('40000000-0000-0000-0000-000000000001', '2026-11-07 10:00', '2026-11-07 10:00:50',
  '41000000-0000-0000-0000-000000000004');

-- User B: one session in the same week.
select pg_temp.session('40000000-0000-0000-0000-000000000002', '2026-11-03 10:00', '2026-11-03 10:40',
  '41000000-0000-0000-0000-000000000005');

-- User R: only a running session in the range.
insert into public.sessions (user_id, started_at, ended_at)
values ('40000000-0000-0000-0000-000000000003', '2026-11-03 10:00'::timestamp at time zone 'Europe/Istanbul', null);

-- User D (Berlin): the whole of 2026-10-25, the day clocks go back (25 hours).
select pg_temp.session('40000000-0000-0000-0000-000000000004', '2026-10-25 00:00', '2026-10-26 00:00', null,
  'Europe/Berlin');

-- Structure and grants ----------------------------------------------------------------------
select has_function('public', 'get_course_minutes', array['date', 'date'],
  'get_course_minutes exists (no user argument)');
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""'] from pg_proc p
   where p.oid = 'public.get_course_minutes(date, date)'::regprocedure),
  'get_course_minutes is security definer with an empty search_path');
select ok(has_function_privilege('authenticated', 'public.get_course_minutes(date, date)', 'execute'),
  'authenticated can execute get_course_minutes');
select ok(not has_function_privilege('anon', 'public.get_course_minutes(date, date)', 'execute'),
  'anon cannot execute get_course_minutes');

-- As user A ---------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "40000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);

select results_eq(
  $$select course_id, course_name, archived, study_seconds, minutes
    from public.get_course_minutes('2026-11-02', '2026-11-08')$$,
  $$values
    ('41000000-0000-0000-0000-000000000001'::uuid, 'Calculus'::text, false, 7200::bigint, 120),
    ('41000000-0000-0000-0000-000000000002'::uuid, 'Physics'::text,  true,  3000::bigint, 50),
    (null::uuid,                                  null::text,       false, 6370::bigint, 106)$$,
  'per course: clipped to the range and its pauses, summed then rounded down, archived flagged, no course last, under a minute left out');

select results_eq(
  $$select course_id, minutes from public.get_course_minutes('2026-11-03', '2026-11-03')$$,
  $$values ('41000000-0000-0000-0000-000000000001'::uuid, 90)$$,
  'a one-day range');

select is_empty(
  $$select * from public.get_course_minutes('2026-10-01', '2026-10-31')$$,
  'a range without study has no rows');

select lives_ok($$select * from public.get_course_minutes('2025-12-31', '2026-12-31')$$,
  '366 days are allowed');
select throws_ok($$select * from public.get_course_minutes('2025-12-30', '2026-12-31')$$, 'P0001',
  'date_range_too_long', '367 days are refused');
select throws_ok($$select * from public.get_course_minutes('2026-11-08', '2026-11-02')$$, 'P0001',
  'invalid_date_range', 'from after to is refused');
select throws_ok($$select * from public.get_course_minutes(null, '2026-11-02')$$, 'P0001',
  'invalid_date_range', 'a missing date is refused');

-- As user B: only B's own course.
select set_config('request.jwt.claims',
  '{"sub": "40000000-0000-0000-0000-000000000002", "role": "authenticated"}', true);
select results_eq(
  $$select course_name, minutes from public.get_course_minutes('2026-11-02', '2026-11-08')$$,
  $$values ('B course'::text, 40)$$,
  'another user sees only their own courses');

-- As user R: a running session does not count (K3).
select set_config('request.jwt.claims',
  '{"sub": "40000000-0000-0000-0000-000000000003", "role": "authenticated"}', true);
select is_empty($$select * from public.get_course_minutes('2026-11-02', '2026-11-08')$$,
  'a running session is not counted');

-- As user D (Berlin): the 25-hour day.
select set_config('request.jwt.claims',
  '{"sub": "40000000-0000-0000-0000-000000000004", "role": "authenticated"}', true);
select results_eq(
  $$select course_id, minutes from public.get_course_minutes('2026-10-25', '2026-10-25')$$,
  $$values (null::uuid, 1500)$$,
  'the day the clocks go back has 25 hours (Europe/Berlin)');

-- Without a signed-in user.
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
select throws_ok($$select * from public.get_course_minutes('2026-11-02', '2026-11-08')$$, 'P0001',
  'not_signed_in', 'refused without auth.uid()');

reset role;
select * from finish();
rollback;

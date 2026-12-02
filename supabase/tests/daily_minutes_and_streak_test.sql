-- P2-01 Daily minutes and streak (ADR-0022, ADR-0036; DATABASE.md §5.7; GAMIFICATION.md §4).
-- Midnight split, K2 rounding, pauses, daylight saving, every streak example, "today is not
-- missed until it ends", forgiveness only while a streak runs, a running session across
-- midnight, grants (private not executable), auth.uid() checks and isolation between users.
-- Sessions are inserted directly as postgres; private functions are called with a chosen
-- "today". Runs in a transaction that is rolled back.
begin;
select plan(57);

-- Users (the sign-up trigger creates user_settings with the timezone from the metadata).
insert into auth.users (id, email, raw_user_meta_data) values
  ('10000000-0000-0000-0000-000000000001', 'a@example.com',   '{"username": "p201_a",   "timezone": "Europe/Istanbul"}'),
  ('10000000-0000-0000-0000-000000000002', 'b@example.com',   '{"username": "p201_b",   "timezone": "Europe/Istanbul"}'),
  ('10000000-0000-0000-0000-000000000011', 'e1@example.com',  '{"username": "p201_e1",  "timezone": "Europe/Istanbul"}'),
  ('10000000-0000-0000-0000-000000000012', 'e2@example.com',  '{"username": "p201_e2",  "timezone": "Europe/Istanbul"}'),
  ('10000000-0000-0000-0000-000000000013', 'e3@example.com',  '{"username": "p201_e3",  "timezone": "Europe/Istanbul"}'),
  ('10000000-0000-0000-0000-000000000014', 'e4@example.com',  '{"username": "p201_e4",  "timezone": "Europe/Istanbul"}'),
  ('10000000-0000-0000-0000-000000000015', 'e5@example.com',  '{"username": "p201_e5",  "timezone": "Europe/Istanbul"}'),
  ('10000000-0000-0000-0000-000000000016', 'cw@example.com',  '{"username": "p201_cw",  "timezone": "Europe/Istanbul"}'),
  ('10000000-0000-0000-0000-000000000017', 'cat@example.com', '{"username": "p201_cat", "timezone": "Europe/Istanbul"}'),
  ('10000000-0000-0000-0000-000000000018', 'nc@example.com',  '{"username": "p201_nc",  "timezone": "Europe/Istanbul"}'),
  ('10000000-0000-0000-0000-000000000019', 'td@example.com',  '{"username": "p201_td",  "timezone": "Europe/Istanbul"}'),
  ('10000000-0000-0000-0000-000000000021', 'm@example.com',   '{"username": "p201_m",   "timezone": "Europe/Istanbul"}'),
  ('10000000-0000-0000-0000-000000000022', 'k@example.com',   '{"username": "p201_k",   "timezone": "Europe/Istanbul"}'),
  ('10000000-0000-0000-0000-000000000023', 'p@example.com',   '{"username": "p201_p",   "timezone": "Europe/Istanbul"}'),
  ('10000000-0000-0000-0000-000000000024', 'r@example.com',   '{"username": "p201_r",   "timezone": "Europe/Istanbul"}'),
  ('10000000-0000-0000-0000-000000000025', 'n@example.com',   '{"username": "p201_n",   "timezone": "Europe/Istanbul"}'),
  ('10000000-0000-0000-0000-000000000031', 'be1@example.com', '{"username": "p201_be1", "timezone": "Europe/Berlin"}'),
  ('10000000-0000-0000-0000-000000000032', 'be2@example.com', '{"username": "p201_be2", "timezone": "Europe/Berlin"}');

-- Helpers (pg_temp, gone after the test).
-- A finished session of p_minutes at 10:00 Istanbul time on p_day.
create function pg_temp.study(p_user uuid, p_day date, p_minutes integer)
returns void
language sql
as $$
  insert into public.sessions (user_id, started_at, ended_at) values (
    p_user,
    ((p_day + time '10:00') at time zone 'Europe/Istanbul'),
    ((p_day + time '10:00') at time zone 'Europe/Istanbul') + make_interval(mins => p_minutes)
  );
$$;

-- One character per day from p_start: '1' = 30 min (counts), 's' = 10 min (missed),
-- '0' = nothing (missed).
create function pg_temp.pattern(p_user uuid, p_start date, p_pattern text)
returns void
language plpgsql
as $$
declare
  i integer;
begin
  for i in 1 .. length(p_pattern) loop
    case substr(p_pattern, i, 1)
      when '1' then perform pg_temp.study(p_user, p_start + i - 1, 30);
      when 's' then perform pg_temp.study(p_user, p_start + i - 1, 10);
      else null;
    end case;
  end loop;
end;
$$;

-- The start of today (midnight) in a timezone.
create function pg_temp.today_start(p_tz text)
returns timestamptz
language sql
as $$
  select ((now() at time zone p_tz)::date::timestamp at time zone p_tz);
$$;

-- Structure and grants (SECURITY.md F2–F4) -----------------------------------------------------
select has_function('private', 'daily_study_seconds', array['uuid', 'date', 'date'], 'private.daily_study_seconds exists');
select has_function('private', 'streak', array['uuid', 'date'], 'private.streak exists');
select has_function('public', 'get_daily_minutes', array['date', 'date'], 'get_daily_minutes exists (no user argument)');
select has_function('public', 'get_streak', array[]::text[], 'get_streak exists (no user argument)');
select has_function('public', 'get_today', array[]::text[], 'get_today exists (no user argument)');
select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('get_daily_minutes', 'get_streak', 'get_today')
    and not (p.prosecdef and p.proconfig @> array['search_path=""'])
$$, 'the wrappers are security definer with an empty search_path (F2)');
select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private' and p.proname in ('user_timezone', 'daily_study_seconds', 'streak')
    and not coalesce(p.proconfig @> array['search_path=""'], false)
$$, 'the private functions have an empty search_path');
select is_empty($$
  select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private' and p.proname in ('user_timezone', 'daily_study_seconds', 'streak')
    and (has_function_privilege('anon', p.oid, 'execute')
      or has_function_privilege('authenticated', p.oid, 'execute')
      or exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE'))
$$, 'PUBLIC, anon and authenticated cannot execute the private functions (F4)');
select ok(
  has_function_privilege('authenticated', 'public.get_daily_minutes(date, date)', 'execute')
  and has_function_privilege('authenticated', 'public.get_streak()', 'execute')
  and has_function_privilege('authenticated', 'public.get_today()', 'execute'),
  'authenticated can execute the wrappers');
select ok(
  not has_function_privilege('anon', 'public.get_daily_minutes(date, date)', 'execute')
  and not has_function_privilege('anon', 'public.get_streak()', 'execute')
  and not has_function_privilege('anon', 'public.get_today()', 'execute'),
  'anon cannot execute the wrappers (F3)');
select is_empty($$
  select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('get_daily_minutes', 'get_streak', 'get_today')
    and exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE')
$$, 'PUBLIC cannot execute the wrappers (F3)');

-- Midnight split (GAMIFICATION.md §4) ----------------------------------------------------------
insert into public.sessions (user_id, started_at, ended_at) values
  ('10000000-0000-0000-0000-000000000021', '2026-11-10 23:30+03', '2026-11-11 00:40+03'),
  ('10000000-0000-0000-0000-000000000021', '2026-11-12 23:50+03', '2026-11-13 00:20+03'),
  ('10000000-0000-0000-0000-000000000021', '2026-11-14 22:00+03', '2026-11-15 00:10+03');
select results_eq(
  $$select day, minutes from private.daily_study_seconds('10000000-0000-0000-0000-000000000021', '2026-11-09', '2026-11-16')$$,
  $$values ('2026-11-09'::date, 0), ('2026-11-10', 30), ('2026-11-11', 40), ('2026-11-12', 10),
           ('2026-11-13', 20), ('2026-11-14', 120), ('2026-11-15', 10), ('2026-11-16', 0)$$,
  'the three midnight examples split into 30/40, 10/20, 120/10; days without study are 0');
-- Counts: Tue 10 ✓, Wed 11 ✓, Thu 12 ✗ (forgiven), Fri 13 ✗ (2nd miss → 0), Sat 14 ✓, Sun 15
-- (today, 10 min) in progress.
select results_eq(
  $$select * from private.streak('10000000-0000-0000-0000-000000000021', '2026-11-15')$$,
  $$values (1, 2)$$, 'the split days count as in the "Counts for" column');

-- K2: seconds of a day are summed, then rounded down ---------------------------------------------
insert into public.sessions (user_id, started_at, ended_at) values
  ('10000000-0000-0000-0000-000000000022', '2026-11-20 10:00:00+03', '2026-11-20 10:12:54+03'),
  ('10000000-0000-0000-0000-000000000022', '2026-11-20 11:00:00+03', '2026-11-20 11:12:54+03'),
  ('10000000-0000-0000-0000-000000000022', '2026-11-21 10:00:00+03', '2026-11-21 10:24:59+03');
select results_eq(
  $$select day, study_seconds, minutes from private.daily_study_seconds('10000000-0000-0000-0000-000000000022', '2026-11-20', '2026-11-21')$$,
  $$values ('2026-11-20'::date, 1548, 25), ('2026-11-21'::date, 1499, 24)$$,
  '12 min 54 s twice = 25 minutes (the day counts); 24 min 59 s = 24 minutes');
select results_eq(
  $$select * from private.streak('10000000-0000-0000-0000-000000000022', '2026-11-22')$$,
  $$values (1, 1)$$, 'the 25-minute day counts, the 24-minute day does not add');

-- Pauses are subtracted from the day they fall on ------------------------------------------------
insert into public.sessions (id, user_id, started_at, ended_at) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000023', '2026-11-20 23:00+03', '2026-11-21 01:00+03'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000023', '2026-11-22 10:00+03', '2026-11-22 11:00+03');
insert into public.session_pauses (session_id, user_id, started_at, ended_at) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000023', '2026-11-20 23:50+03', '2026-11-21 00:30+03'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000023', '2026-11-22 10:20+03', '2026-11-22 10:35+03');
select results_eq(
  $$select day, minutes from private.daily_study_seconds('10000000-0000-0000-0000-000000000023', '2026-11-20', '2026-11-22')$$,
  $$values ('2026-11-20'::date, 50), ('2026-11-21', 30), ('2026-11-22', 45)$$,
  'a pause across midnight is split too (60−10, 60−30); a pause inside a day is subtracted');

-- Daylight saving (Europe/Berlin, 2026) ----------------------------------------------------------
-- 29 March: clocks go from 02:00 to 03:00. 01:30 CET (00:30 UTC) to 03:30 CEST (01:30 UTC) is 60 min.
insert into public.sessions (user_id, started_at, ended_at) values
  ('10000000-0000-0000-0000-000000000031', '2026-03-29 00:30+00', '2026-03-29 01:30+00');
select results_eq(
  $$select day, minutes from private.daily_study_seconds('10000000-0000-0000-0000-000000000031', '2026-03-28', '2026-03-30')$$,
  $$values ('2026-03-28'::date, 0), ('2026-03-29', 60), ('2026-03-30', 0)$$,
  '01:30–03:30 local on the spring-forward night is 60 minutes, on 29 March');
-- Whole days: 29 March has 23 hours, 25 October has 25 hours.
insert into public.sessions (user_id, started_at, ended_at) values
  ('10000000-0000-0000-0000-000000000032', '2026-03-28 23:00+00', '2026-03-29 22:00+00'),
  ('10000000-0000-0000-0000-000000000032', '2026-10-24 22:00+00', '2026-10-25 23:00+00');
select results_eq(
  $$select day, minutes from private.daily_study_seconds('10000000-0000-0000-0000-000000000032', '2026-03-28', '2026-03-30')$$,
  $$values ('2026-03-28'::date, 0), ('2026-03-29', 1380), ('2026-03-30', 0)$$,
  'a session over the whole 29 March (Berlin) is 1,380 minutes (23 h), nothing on the days around it');
select results_eq(
  $$select day, minutes from private.daily_study_seconds('10000000-0000-0000-0000-000000000032', '2026-10-24', '2026-10-26')$$,
  $$values ('2026-10-24'::date, 0), ('2026-10-25', 1500), ('2026-10-26', 0)$$,
  'a session over the whole 25 October (Berlin) is 1,500 minutes (25 h)');

-- Streak examples (GAMIFICATION.md §4; week Mon 2026-11-02 … Sun 2026-11-08) ---------------------
select pg_temp.pattern('10000000-0000-0000-0000-000000000011', '2026-11-02', '1111111');
select results_eq($$select * from private.streak('10000000-0000-0000-0000-000000000011', '2026-11-08')$$,
  $$values (7, 7)$$, 'row 1: ✓✓✓✓✓✓✓ → 7');
select results_eq($$select * from private.streak('10000000-0000-0000-0000-000000000011', '2026-11-09')$$,
  $$values (7, 7)$$, 'row 1, the next Monday in progress with nothing yet → still 7');

select pg_temp.pattern('10000000-0000-0000-0000-000000000012', '2026-11-02', '11s1111');
select results_eq($$select * from private.streak('10000000-0000-0000-0000-000000000012', '2026-11-08')$$,
  $$values (6, 6)$$, 'row 2: ✓✓✗F✓✓✓✓ → 6 (Wed 10 min kept it, did not add)');

select pg_temp.pattern('10000000-0000-0000-0000-000000000013', '2026-11-02', '11s1011');
select results_eq($$select * from private.streak('10000000-0000-0000-0000-000000000013', '2026-11-08')$$,
  $$values (2, 3)$$, 'row 3: ✓✓✗F✓✗✓✓ → 2 (Fri is the 2nd miss; longest 3)');

select pg_temp.pattern('10000000-0000-0000-0000-000000000014', '2026-11-02', '1011111');
select results_eq($$select * from private.streak('10000000-0000-0000-0000-000000000014', '2026-11-08')$$,
  $$values (6, 6)$$, 'row 4: ✓✗F✓✓✓✓✓ → 6');

-- Row 5 (task 034-v2): the previous week breaks the streak (Thu ✓, Fri F, Sat ✗ → 0, Sun ✗);
-- Mon ✗ while the streak is 0 uses no forgiveness, so Thu is forgiven → 5.
select pg_temp.pattern('10000000-0000-0000-0000-000000000015', '2026-10-29', '1000');
select pg_temp.pattern('10000000-0000-0000-0000-000000000015', '2026-11-02', '0110111');
select results_eq($$select * from private.streak('10000000-0000-0000-0000-000000000015', '2026-11-08')$$,
  $$values (5, 5)$$, 'row 5: ✗✓✓✗F✓✓✓ after a broken streak → 5 (a miss at 0 uses no forgiveness)');

-- Across a week boundary: ✓ Fri, ✓ Sat, ✗ Sun (F, week 1), ✗ Mon (F, week 2), ✓ Tue → 3.
select pg_temp.pattern('10000000-0000-0000-0000-000000000016', '2026-11-06', '11001');
select results_eq($$select * from private.streak('10000000-0000-0000-0000-000000000016', '2026-11-10')$$,
  $$values (3, 3)$$, 'two misses in different weeks are both forgiven → 3');

-- Streak and cats: ✓ ✗F ✓ ✓ → 3 counted days.
select pg_temp.pattern('10000000-0000-0000-0000-000000000017', '2026-11-02', '1011');
select results_eq($$select * from private.streak('10000000-0000-0000-0000-000000000017', '2026-11-05')$$,
  $$values (3, 3)$$, '✓✗F✓✓ → longest 3 (forgiven days do not add)');

-- An unused forgiveness does not carry over: a full week, then two misses in the next week.
select pg_temp.pattern('10000000-0000-0000-0000-000000000018', '2026-10-26', '11111111001111');
select results_eq($$select * from private.streak('10000000-0000-0000-0000-000000000018', '2026-11-08')$$,
  $$values (4, 8)$$, 'last week''s unused forgiveness does not help: Wed breaks it → 4, longest 8');

-- Today is not missed until it ends: ✓ Mon, ✗F Tue, ✓ Wed, Thu (today) 10 min.
select pg_temp.pattern('10000000-0000-0000-0000-000000000019', '2026-11-02', '1s1s');
select results_eq($$select * from private.streak('10000000-0000-0000-0000-000000000019', '2026-11-05')$$,
  $$values (2, 2)$$, 'Thursday in progress with 10 minutes does not break the streak');
select results_eq($$select * from private.streak('10000000-0000-0000-0000-000000000019', '2026-11-06')$$,
  $$values (0, 2)$$, 'once Thursday is over it is the 2nd miss of the week → 0');

select results_eq($$select * from private.streak('10000000-0000-0000-0000-000000000025', '2026-11-08')$$,
  $$values (0, 0)$$, 'a user with no sessions has no streak');

-- A session across midnight that is still running (K3) ------------------------------------------
-- R: 30 min two days ago (✓); a session started yesterday at 23:00 and still running.
insert into public.sessions (id, user_id, started_at, ended_at) values
  ('20000000-0000-0000-0000-000000000011', '10000000-0000-0000-0000-000000000024',
   pg_temp.today_start('Europe/Istanbul') - interval '2 days' + interval '10 hours',
   pg_temp.today_start('Europe/Istanbul') - interval '2 days' + interval '10 hours 30 minutes'),
  ('20000000-0000-0000-0000-000000000012', '10000000-0000-0000-0000-000000000024',
   pg_temp.today_start('Europe/Istanbul') - interval '1 hour', null);
select results_eq(
  $$select minutes from private.daily_study_seconds('10000000-0000-0000-0000-000000000024',
      (now() at time zone 'Europe/Istanbul')::date - 1, (now() at time zone 'Europe/Istanbul')::date)$$,
  $$values (0), (0)$$, 'while it runs, neither yesterday nor today counts it');
select results_eq(
  $$select * from private.streak('10000000-0000-0000-0000-000000000024', (now() at time zone 'Europe/Istanbul')::date)$$,
  $$values (1, 1)$$, 'while it runs, yesterday is a (forgiven) miss → streak 1');

-- The session ends now (as end_session would).
update public.sessions set ended_at = now() where id = '20000000-0000-0000-0000-000000000012';
select results_eq(
  $$select day, study_seconds from private.daily_study_seconds('10000000-0000-0000-0000-000000000024',
      (now() at time zone 'Europe/Istanbul')::date - 1, (now() at time zone 'Europe/Istanbul')::date)$$,
  $$values ((now() at time zone 'Europe/Istanbul')::date - 1, 3600),
           ((now() at time zone 'Europe/Istanbul')::date,
            floor(extract(epoch from now() - pg_temp.today_start('Europe/Istanbul')))::integer)$$,
  'after it ends: 60 minutes yesterday (23:00–24:00), the rest today');
select results_eq(
  $$select * from private.streak('10000000-0000-0000-0000-000000000024', (now() at time zone 'Europe/Istanbul')::date)$$,
  $$select 2 + c, 2 + c from (select case when now() - pg_temp.today_start('Europe/Istanbul') >= interval '25 minutes'
      then 1 else 0 end as c) x$$,
  'after it ends: yesterday counts (2), plus today if it already has 25 minutes');

-- A and B on the same days (isolation); B is studying now ---------------------------------------
select pg_temp.study('10000000-0000-0000-0000-000000000001', '2026-11-03', 30);
select pg_temp.study('10000000-0000-0000-0000-000000000001', '2026-11-04', 40);
select pg_temp.study('10000000-0000-0000-0000-000000000002', '2026-11-03', 100);
select pg_temp.study('10000000-0000-0000-0000-000000000002', '2026-11-04', 100);
insert into public.sessions (user_id, started_at, ended_at) values
  ('10000000-0000-0000-0000-000000000002', now() - interval '10 minutes', null);

-- No signed-in user (F1) -------------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select throws_ok($$select * from public.get_daily_minutes('2026-11-03', '2026-11-04')$$, '42501', null,
  'anon cannot call get_daily_minutes');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
select throws_ok($$select * from public.get_daily_minutes('2026-11-03', '2026-11-04')$$, 'P0001', 'not_signed_in',
  'get_daily_minutes without auth.uid() is refused');
select throws_ok($$select * from public.get_streak()$$, 'P0001', 'not_signed_in',
  'get_streak without auth.uid() is refused');
select throws_ok($$select * from public.get_today()$$, 'P0001', 'not_signed_in',
  'get_today without auth.uid() is refused');

-- A -----------------------------------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub": "10000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select results_eq(
  $$select day, study_seconds, minutes from public.get_daily_minutes('2026-11-03', '2026-11-04')$$,
  $$values ('2026-11-03'::date, 1800, 30), ('2026-11-04'::date, 2400, 40)$$,
  'A gets only A''s minutes (B studied 100 minutes on both days)');
select results_eq($$select * from public.get_streak()$$, $$values (0, 2)$$,
  'A''s streak: 2 days in November, broken since (longest 2)');
select results_eq(
  $$select day, day_started_at, day_ends_at, study_seconds, timezone from public.get_today()$$,
  $$select d, (d::timestamp at time zone 'Europe/Istanbul'),
           ((d + 1)::timestamp at time zone 'Europe/Istanbul'), 0, 'Europe/Istanbul'::text
    from (select (now() at time zone 'Europe/Istanbul')::date as d) x$$,
  'get_today: today, its start and end in A''s timezone, no study yet');
select throws_ok($$select * from public.get_daily_minutes(null, '2026-11-04')$$, 'P0001', 'invalid_date_range',
  'a missing date is refused');
select throws_ok($$select * from public.get_daily_minutes('2026-11-05', '2026-11-04')$$, 'P0001', 'invalid_date_range',
  'a start after the end is refused');
select throws_ok($$select * from public.get_daily_minutes('2025-01-01', '2026-01-02')$$, 'P0001', 'date_range_too_long',
  '367 days are refused');
select results_eq($$select count(*)::integer from public.get_daily_minutes('2024-01-01', '2024-12-31')$$,
  $$values (366)$$, '366 days (a leap year) are allowed, one row per day');
select results_eq($$select count(*)::integer from public.get_daily_minutes('2026-11-04', '2026-11-04')$$,
  $$values (1)$$, 'a single day is allowed');
select throws_ok($$select * from private.daily_study_seconds('10000000-0000-0000-0000-000000000002', '2026-11-03', '2026-11-04')$$,
  '42501', null, 'A cannot call private.daily_study_seconds for B');
select throws_ok($$select * from private.streak('10000000-0000-0000-0000-000000000002', '2026-11-04')$$,
  '42501', null, 'A cannot call private.streak');
select throws_ok($$select private.user_timezone('10000000-0000-0000-0000-000000000002')$$,
  '42501', null, 'A cannot call private.user_timezone');
select is_empty($$select 1 from public.sessions where user_id = '10000000-0000-0000-0000-000000000002'$$,
  'A cannot read B''s sessions directly either (RLS)');

-- B ------------------------------------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub": "10000000-0000-0000-0000-000000000002", "role": "authenticated"}', true);
select results_eq(
  $$select minutes from public.get_daily_minutes('2026-11-03', '2026-11-04')$$,
  $$values (100), (100)$$, 'B gets B''s minutes');
select results_eq($$select study_seconds from public.get_today()$$, $$values (0)$$,
  'B''s running session is not in today''s seconds (the client adds the live part)');
select results_eq(
  $$select minutes from public.get_daily_minutes((now() at time zone 'Europe/Istanbul')::date, (now() at time zone 'Europe/Istanbul')::date)$$,
  $$values (0)$$, 'nor in today''s daily minutes');

-- R through the wrappers (the session above has ended) ---------------------------------------------
select set_config('request.jwt.claims',
  '{"sub": "10000000-0000-0000-0000-000000000024", "role": "authenticated"}', true);
select results_eq($$select study_seconds from public.get_today()$$,
  $$select floor(extract(epoch from now()
      - ((now() at time zone 'Europe/Istanbul')::date::timestamp at time zone 'Europe/Istanbul')))::integer$$,
  'get_today has R''s seconds since midnight from the session that crossed it');
reset role;

-- No user settings row: UTC is used ------------------------------------------------------------------
delete from public.user_settings where user_id = '10000000-0000-0000-0000-000000000025';
select is(private.user_timezone('10000000-0000-0000-0000-000000000025'), 'UTC',
  'without a settings row the timezone falls back to UTC');

-- An active session alone gives no streak ----------------------------------------------------------
select results_eq($$select * from private.streak('10000000-0000-0000-0000-000000000002', (now() at time zone 'Europe/Istanbul')::date)$$,
  $$values (0, 2)$$, 'B: two November days, broken since; the running session adds nothing');

select * from finish();
rollback;

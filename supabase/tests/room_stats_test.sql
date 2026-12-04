-- P3-05 room statistics (task 054): public.get_room_stats and its private core
-- (private.room_study_ranges, private.shared_ranges, private.multirange_seconds). Fixed
-- times in UTC; the viewers' days are in their own timezone (K8). The shared-time definition
-- itself is also checked by the generated room_shared_time_cases_test.sql. Rolled back.
--
-- Room R (creator A). Memberships:
--   A  viewer, Europe/Istanbul (UTC+3, no DST); member since 2026-03-01
--   B  viewer, Europe/Berlin (DST); member since 2026-03-01; has a running session
--   C  joined 2026-12-01 07:30Z
--   D  former: 2026-11-01 → 2026-12-02 00:00Z
--   E  left 2026-12-01 12:00Z, rejoined 2026-12-02 08:00Z (current)
--   F  outsider
--   G  former with an empty interval (joined = left = 2026-12-01 07:45Z)
--   H  former: 2026-11-01 → 2026-12-03 00:00Z
begin;
select plan(35);

insert into auth.users (id, email, raw_user_meta_data) values
  ('54000000-0000-0000-0000-00000000000a', 'p305a@example.com', '{"username": "p305_a", "timezone": "Europe/Istanbul"}'),
  ('54000000-0000-0000-0000-00000000000b', 'p305b@example.com', '{"username": "p305_b", "timezone": "Europe/Berlin"}'),
  ('54000000-0000-0000-0000-00000000000c', 'p305c@example.com', '{"username": "p305_c"}'),
  ('54000000-0000-0000-0000-00000000000d', 'p305d@example.com', '{"username": "p305_d"}'),
  ('54000000-0000-0000-0000-00000000000e', 'p305e@example.com', '{"username": "p305_e"}'),
  ('54000000-0000-0000-0000-00000000000f', 'p305f@example.com', '{"username": "p305_f"}'),
  ('54000000-0000-0000-0000-000000000001', 'p305g@example.com', '{"username": "p305_g"}'),
  ('54000000-0000-0000-0000-000000000002', 'p305h@example.com', '{"username": "p305_h"}');

with r as (
  insert into public.rooms (id, name, member_limit, creator_id, invite_token)
  values ('54000000-0000-0000-0001-000000000001', 'Stats', 20, '54000000-0000-0000-0000-00000000000a', rpad('p305', 43, 'x'))
  returning id
)
insert into public.room_memberships (room_id, user_id, role, joined_at, left_at)
select r.id, m.user_id, m.role, m.joined_at, m.left_at
from r, (values
  ('54000000-0000-0000-0000-00000000000a'::uuid, 'owner', '2026-03-01T00:00:00Z'::timestamptz, null::timestamptz),
  ('54000000-0000-0000-0000-00000000000b', 'member', '2026-03-01T00:00:00Z', null),
  ('54000000-0000-0000-0000-00000000000c', 'member', '2026-12-01T07:30:00Z', null),
  ('54000000-0000-0000-0000-00000000000d', 'member', '2026-11-01T00:00:00Z', '2026-12-02T00:00:00Z'),
  ('54000000-0000-0000-0000-00000000000e', 'member', '2026-11-01T00:00:00Z', '2026-12-01T12:00:00Z'),
  ('54000000-0000-0000-0000-00000000000e', 'member', '2026-12-02T08:00:00Z', null),
  ('54000000-0000-0000-0000-000000000001', 'member', '2026-12-01T07:45:00Z', '2026-12-01T07:45:00Z'),
  ('54000000-0000-0000-0000-000000000002', 'member', '2026-11-01T00:00:00Z', '2026-12-03T00:00:00Z')
) as m(user_id, role, joined_at, left_at);

insert into public.sessions (id, user_id, started_at, ended_at) values
  -- A
  ('54000000-0000-0000-0002-0000000000a1', '54000000-0000-0000-0000-00000000000a', '2026-11-29T20:30:00Z', '2026-11-29T21:30:00Z'), -- crosses the range start (Istanbul)
  ('54000000-0000-0000-0002-0000000000a2', '54000000-0000-0000-0000-00000000000a', '2026-12-01T07:00:00Z', '2026-12-01T08:00:00Z'),
  ('54000000-0000-0000-0002-0000000000a3', '54000000-0000-0000-0000-00000000000a', '2026-12-01T12:00:00Z', '2026-12-01T13:00:00Z'), -- paused 12:20–12:40
  ('54000000-0000-0000-0002-0000000000a4', '54000000-0000-0000-0000-00000000000a', '2026-12-02T09:00:00Z', '2026-12-02T10:00:00Z'),
  ('54000000-0000-0000-0002-0000000000a5', '54000000-0000-0000-0000-00000000000a', '2026-12-02T20:30:00Z', '2026-12-02T21:30:00Z'), -- Istanbul midnight
  ('54000000-0000-0000-0002-0000000000a6', '54000000-0000-0000-0000-00000000000a', '2026-03-28T23:30:00Z', '2026-03-29T01:30:00Z'), -- Berlin spring DST day
  ('54000000-0000-0000-0002-0000000000a7', '54000000-0000-0000-0000-00000000000a', '2026-10-25T22:30:00Z', '2026-10-25T23:30:00Z'), -- Berlin autumn DST day
  -- B
  ('54000000-0000-0000-0002-0000000000b1', '54000000-0000-0000-0000-00000000000b', '2026-12-01T07:30:00Z', '2026-12-01T08:30:00Z'),
  ('54000000-0000-0000-0002-0000000000b2', '54000000-0000-0000-0000-00000000000b', '2026-12-02T20:45:00Z', '2026-12-02T21:15:00Z'),
  ('54000000-0000-0000-0002-0000000000b3', '54000000-0000-0000-0000-00000000000b', '2026-12-03T05:00:00Z', null),                   -- running: not counted (K9)
  ('54000000-0000-0000-0002-0000000000b4', '54000000-0000-0000-0000-00000000000b', '2026-03-29T21:30:00Z', '2026-03-29T22:30:00Z'), -- Berlin midnight after the DST day
  -- C
  ('54000000-0000-0000-0002-0000000000c1', '54000000-0000-0000-0000-00000000000c', '2026-11-30T09:00:00Z', '2026-11-30T10:00:00Z'), -- before joining
  ('54000000-0000-0000-0002-0000000000c2', '54000000-0000-0000-0000-00000000000c', '2026-12-01T07:00:00Z', '2026-12-01T08:00:00Z'), -- joined in the middle
  ('54000000-0000-0000-0002-0000000000c3', '54000000-0000-0000-0000-00000000000c', '2026-12-04T10:00:00Z', '2026-12-04T10:01:30Z'), -- 90 s
  ('54000000-0000-0000-0002-0000000000c4', '54000000-0000-0000-0000-00000000000c', '2026-12-04T11:00:00Z', '2026-12-04T11:00:45Z'), -- 45 s: the day has 135 s = 2 min
  -- D (former)
  ('54000000-0000-0000-0002-0000000000d1', '54000000-0000-0000-0000-00000000000d', '2026-12-01T12:00:00Z', '2026-12-01T13:00:00Z'),
  ('54000000-0000-0000-0002-0000000000d2', '54000000-0000-0000-0000-00000000000d', '2026-12-02T09:00:00Z', '2026-12-02T10:00:00Z'), -- after leaving
  -- E (left and rejoined)
  ('54000000-0000-0000-0002-0000000000e1', '54000000-0000-0000-0000-00000000000e', '2026-12-01T11:30:00Z', '2026-12-01T12:30:00Z'), -- half before leaving
  ('54000000-0000-0000-0002-0000000000e2', '54000000-0000-0000-0000-00000000000e', '2026-12-01T20:00:00Z', '2026-12-01T20:30:00Z'), -- between the two intervals
  -- F (outsider) studies with A: never counted
  ('54000000-0000-0000-0002-0000000000f1', '54000000-0000-0000-0000-00000000000f', '2026-12-02T09:00:00Z', '2026-12-02T10:00:00Z'),
  -- G (empty interval)
  ('54000000-0000-0000-0002-000000000011', '54000000-0000-0000-0000-000000000001', '2026-12-01T07:00:00Z', '2026-12-01T08:00:00Z'),
  -- H (former)
  ('54000000-0000-0000-0002-000000000021', '54000000-0000-0000-0000-000000000002', '2026-12-02T09:30:00Z', '2026-12-02T10:30:00Z');
insert into public.session_pauses (session_id, user_id, started_at, ended_at) values
  ('54000000-0000-0000-0002-0000000000a3', '54000000-0000-0000-0000-00000000000a', '2026-12-01T12:20:00Z', '2026-12-01T12:40:00Z');

-- "day kind who seconds minutes" lines, with letters for the users.
create function pg_temp.who(p uuid) returns text language sql immutable as $$
  select case right(p::text, 1)
    when 'a' then 'A' when 'b' then 'B' when 'c' then 'C' when 'd' then 'D' when 'e' then 'E'
    when 'f' then 'F' when '1' then 'G' when '2' then 'H' else '-' end;
$$;
create function pg_temp.lines(p_from date, p_to date) returns text[] language sql as $$
  select coalesce(array_agg(format('%s %s %s %s %s', s.day, s.kind, pg_temp.who(s.user_id), s.study_seconds, s.minutes)
                            order by s.day, s.kind, pg_temp.who(s.user_id)), '{}')
  from public.get_room_stats('54000000-0000-0000-0001-000000000001', p_from, p_to) s;
$$;
-- Default privileges close new functions to PUBLIC (P1-03); the helpers run as authenticated.
grant execute on function pg_temp.who(uuid), pg_temp.lines(date, date) to authenticated;

-- Attributes -------------------------------------------------------------------------------------------
select is(pg_get_function_result('public.get_room_stats(uuid, date, date)'::regprocedure),
  'TABLE(day date, kind text, user_id uuid, study_seconds integer, minutes integer)',
  'the result has no interval or timestamp column (K7)');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc
           where oid = 'public.get_room_stats(uuid, date, date)'::regprocedure),
  'security definer with an empty search_path');
select ok(has_function_privilege('authenticated', 'public.get_room_stats(uuid, date, date)', 'execute')
      and not has_function_privilege('anon', 'public.get_room_stats(uuid, date, date)', 'execute'),
  'authenticated can execute it, anon cannot');
select is_empty($$
  select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private' and p.proname in ('room_study_ranges', 'shared_ranges', 'multirange_seconds')
    and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
$$, 'the private core is not executable by authenticated or anon (F4)');

-- A, Istanbul, the week 2026-11-30 .. 2026-12-06 ---------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "54000000-0000-0000-0000-00000000000a", "role": "authenticated"}', true);
select is(pg_temp.lines('2026-11-30', '2026-12-06'), array[
  -- 11-30: A's session crossing the range start counts only after midnight (21:00Z).
  '2026-11-30 member A 1800 30',
  -- 12-01: A 60 + 40 (paused 20 min); B 60; C 30 (from joining); E 30 (until leaving, under
  -- E's name: rejoined, S4); D 60 as a former member; G nothing (empty interval); shared:
  -- 07:30–08:00 (A, B, C) + 12:00–12:20 and 12:40–13:00 (A with D) = 70 min.
  '2026-12-01 former - 3600 60',
  '2026-12-01 member A 6000 100',
  '2026-12-01 member B 3600 60',
  '2026-12-01 member C 1800 30',
  '2026-12-01 member E 1800 30',
  '2026-12-01 shared - 4200 70',
  -- 12-02: A 60 (09–10) + 30 (until Istanbul midnight); B 15; H 60 as former; D after leaving
  -- and F (outsider) not counted; shared: 09:30–10:00 (A, H) + 20:45–21:00 (A, B) = 45 min.
  '2026-12-02 former - 3600 60',
  '2026-12-02 member A 5400 90',
  '2026-12-02 member B 900 15',
  '2026-12-02 shared - 2700 45',
  -- 12-03: the parts after Istanbul midnight; B's running session is not counted (K9).
  '2026-12-03 member A 1800 30',
  '2026-12-03 member B 900 15',
  '2026-12-03 shared - 900 15',
  -- 12-04: C's two short sessions: 135 s summed, then rounded down to 2 min (K2).
  '2026-12-04 member C 135 2'
], 'A''s week: per member, former members together, shared time; clipped and split at Istanbul midnight');

select is_empty($$
  select 1 from public.get_room_stats('54000000-0000-0000-0001-000000000001', '2026-11-30', '2026-12-06') s
  where s.study_seconds = 0
     or (s.kind <> 'member' and s.user_id is not null)
     or s.user_id in ('54000000-0000-0000-0000-00000000000d', '54000000-0000-0000-0000-000000000001',
                      '54000000-0000-0000-0000-000000000002', '54000000-0000-0000-0000-00000000000f')
$$, 'no zero rows; former members, the outsider and the empty interval never appear by id');
select is(pg_temp.lines('2026-11-30', '2026-11-30'), array['2026-11-30 member A 1800 30'],
  'C''s study before joining is not counted');
select is(pg_temp.lines('2026-12-05', '2026-12-06'), '{}'::text[], 'an empty range gives no rows');
select is(pg_temp.lines('2026-12-03', '2026-12-03'),
  array['2026-12-03 member A 1800 30', '2026-12-03 member B 900 15', '2026-12-03 shared - 900 15'],
  'a one-day range');

-- B, Berlin: other day boundaries, the same totals ---------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "54000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select is(pg_temp.lines('2026-12-02', '2026-12-03'), array[
  '2026-12-02 former - 3600 60',
  '2026-12-02 member A 7200 120',
  '2026-12-02 member B 1800 30',
  '2026-12-02 shared - 3600 60'
], 'B''s days end at Berlin midnight (23:00Z): the 20:30Z sessions stay on 12-02');
select is(
  (select sum(study_seconds) from public.get_room_stats('54000000-0000-0000-0001-000000000001', '2026-12-01', '2026-12-03')
   where user_id = '54000000-0000-0000-0000-00000000000a'),
  13200::bigint, 'A''s seconds over 12-01..12-03 are the same for B''s days');
select is(pg_temp.lines('2026-11-30', '2026-11-30'), '{}'::text[],
  'for B the range starts at Berlin midnight: A''s 20:30Z session on 11-29 is outside');
-- Spring DST: 2026-03-29 has 23 hours in Berlin (starts 2026-03-28 23:00Z, ends 22:00Z).
select is(pg_temp.lines('2026-03-29', '2026-03-30'), array[
  '2026-03-29 member A 7200 120',
  '2026-03-29 member B 1800 30',
  '2026-03-30 member B 1800 30'
], 'spring DST day: A''s two hours over the clock change; B split at the next Berlin midnight (22:00Z)');
-- Autumn DST: 2026-10-25 has 25 hours (starts 2026-10-24 22:00Z, ends 2026-10-25 23:00Z).
select is(pg_temp.lines('2026-10-25', '2026-10-26'),
  array['2026-10-25 member A 1800 30', '2026-10-26 member A 1800 30'],
  'autumn DST day: the day ends at 23:00Z, not 24 hours after its start');

-- E (rejoined) and C see the same room ------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "54000000-0000-0000-0000-00000000000c", "role": "authenticated"}', true);
select ok('2026-12-01 member A 6000 100' = any(pg_temp.lines('2026-12-01', '2026-12-01')),
  'C sees the room''s time also from before C joined (task 054-v2, deliberate)');
select set_config('request.jwt.claims', '{"sub": "54000000-0000-0000-0000-00000000000e", "role": "authenticated"}', true);
select ok('2026-12-01 member E 1800 30' = any(pg_temp.lines('2026-12-01', '2026-12-01')),
  'E, rejoined, sees own earlier time under own name');

-- Refused ------------------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "54000000-0000-0000-0000-00000000000f", "role": "authenticated"}', true);
select throws_ok($$select * from public.get_room_stats('54000000-0000-0000-0001-000000000001', '2026-12-01', '2026-12-07')$$,
  'P0001', 'not_room_member', 'an outsider is refused');
select set_config('request.jwt.claims', '{"sub": "54000000-0000-0000-0000-00000000000d", "role": "authenticated"}', true);
select throws_ok($$select * from public.get_room_stats('54000000-0000-0000-0001-000000000001', '2026-12-01', '2026-12-07')$$,
  'P0001', 'not_room_member', 'a former member is refused');
select set_config('request.jwt.claims', '{"sub": "54000000-0000-0000-0000-00000000000a", "role": "authenticated"}', true);
select throws_ok($$select * from public.get_room_stats(gen_random_uuid(), '2026-12-01', '2026-12-07')$$,
  'P0001', 'not_room_member', 'a room that does not exist: the same not_room_member');
select throws_ok($$select * from public.get_room_stats(null, '2026-12-01', '2026-12-07')$$,
  'P0001', 'not_room_member', 'a missing room: not_room_member');
select throws_ok($$select * from public.get_room_stats('54000000-0000-0000-0001-000000000001', '2026-12-07', '2026-12-01')$$,
  'P0001', 'invalid_date_range', 'a reversed range is refused');
select throws_ok($$select * from public.get_room_stats('54000000-0000-0000-0001-000000000001', null, '2026-12-01')$$,
  'P0001', 'invalid_date_range', 'a missing date is refused');
select lives_ok($$select * from public.get_room_stats('54000000-0000-0000-0001-000000000001', '2026-11-30', '2027-01-10')$$,
  '42 days are allowed (a 6-week grid, task 054-v2, S2)');
select throws_ok($$select * from public.get_room_stats('54000000-0000-0000-0001-000000000001', '2026-11-30', '2027-01-11')$$,
  'P0001', 'date_range_too_long', '43 days are refused');
select throws_ok($$select * from public.get_room_stats('54000000-0000-0000-0001-000000000001', '2027-01-11', '2026-11-30')$$,
  'P0001', 'invalid_date_range', 'the range is checked before the length');
select set_config('request.jwt.claims', '{"sub": "54000000-0000-0000-0000-00000000000f", "role": "authenticated"}', true);
select throws_ok($$select * from public.get_room_stats('54000000-0000-0000-0001-000000000001', '2026-12-07', '2026-12-01')$$,
  'P0001', 'invalid_date_range', 'an outsider learns nothing about the room from a bad range');
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
select throws_ok($$select * from public.get_room_stats('54000000-0000-0000-0001-000000000001', '2026-12-01', '2026-12-07')$$,
  'P0001', 'not_signed_in', 'not signed in');
select throws_ok($$select * from private.room_study_ranges('54000000-0000-0000-0001-000000000001', '-infinity', 'infinity')$$,
  '42501', null, 'authenticated cannot call the private core');
reset role;
set local role anon;
select throws_ok($$select * from public.get_room_stats('54000000-0000-0000-0001-000000000001', '2026-12-01', '2026-12-07')$$,
  '42501', null, 'anon cannot call it');

-- The private core (also for "Better together", Phase 4) -----------------------------------------------------------
reset role;
select is(
  (select array_agg(pg_temp.who(r.user_id) || ' ' || private.multirange_seconds(r.ranges)::bigint order by pg_temp.who(r.user_id))
   from private.room_study_ranges('54000000-0000-0000-0001-000000000001', '-infinity', 'infinity') r),
  array['A 27600', 'B 9000', 'C 1935', 'D 3600', 'E 1800', 'H 3600'],
  'room_study_ranges over all time: finished study inside membership intervals only; G and F absent');
select is(
  (select private.multirange_seconds(r.ranges)::bigint
   from private.room_study_ranges('54000000-0000-0000-0001-000000000001', '2026-12-01T12:10:00Z', '2026-12-01T12:50:00Z') r
   where r.user_id = '54000000-0000-0000-0000-00000000000a'),
  1200::bigint, 'the range clips, and the pause is removed');
-- "Better together" (Phase 4): A's study intersected with everyone else's, in one room.
select is(
  (with r as (
     select * from private.room_study_ranges('54000000-0000-0000-0001-000000000001', '-infinity', 'infinity'))
   select private.multirange_seconds(
     (select ranges from r where user_id = '54000000-0000-0000-0000-00000000000a')
     * (select range_agg(ranges) from r where user_id <> '54000000-0000-0000-0000-00000000000a'))::bigint),
  7800::bigint,
  '"Better together" shape: A with anyone else = 30 (B, C) + 40 (D) + 30 (H) + 30 (B) min');
select is(private.shared_ranges('{}'), '{}'::tstzmultirange, 'shared_ranges of nobody is empty, not null');
select is(private.multirange_seconds('{}'), 0::numeric, 'multirange_seconds of nothing is 0');

-- No room totals stored: everything comes from sessions (ADR-0005) --------------------------------------------------
update public.sessions set ended_at = '2026-12-01T07:45:00Z' where id = '54000000-0000-0000-0002-0000000000b1';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "54000000-0000-0000-0000-00000000000a", "role": "authenticated"}', true);
select is(pg_temp.lines('2026-12-01', '2026-12-01'), array[
  '2026-12-01 former - 3600 60',
  '2026-12-01 member A 6000 100',
  '2026-12-01 member B 900 15',
  '2026-12-01 member C 1800 30',
  '2026-12-01 member E 1800 30',
  '2026-12-01 shared - 4200 70'
], 'an edit shows at once; shared stays 70: C and A still overlap 07:30–08:00');
reset role;

select * from finish();
rollback;

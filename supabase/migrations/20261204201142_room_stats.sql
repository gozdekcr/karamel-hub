-- P3-05 Room statistics (task 054; ADR-0005, ADR-0039; K7–K9, K17, K18; plan S1–S7 accepted in
-- 054-v2). DATABASE.md §5.8 and §7.
--
-- Finished sessions only (K9): the live part is added in TypeScript (domain/rooms). Each
-- session minus its pauses is clipped to the member's membership intervals in the room and to
-- the range, then split at midnights in the VIEWER's timezone (K8). Shared time = wall-clock
-- time with at least two members studying (ADR-0005). No interval or timestamp is returned (K7).
-- A current member sees the room's time from before they joined (task 054-v2, deliberate, like
-- the chat history).
--
-- The private core is shared with the "Better together" achievement of Phase 4 (ADR-0039).
-- private.shared_ranges has the same definition in TypeScript (sharedMs, ADR-0024 exception);
-- both are checked against tests/shared-cases/room-shared-time.json (ADR-0029).

-- Core --------------------------------------------------------------------------------------------

-- Seconds covered by a multirange (bounded ranges only).
create function private.multirange_seconds(p_ranges tstzmultirange)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select coalesce(sum(extract(epoch from upper(r) - lower(r))), 0)
  from unnest(p_ranges) as r;
$$;

-- Per user: their finished study in the room inside [p_from, p_to), as a multirange: each
-- session minus its pauses, intersected with the user's membership intervals in the room.
-- Users with nothing left are not returned. Former members are included (ADR-0005).
create function private.room_study_ranges(p_room_id uuid, p_from timestamptz, p_to timestamptz)
returns table (user_id uuid, ranges tstzmultirange)
language sql
stable
set search_path = ''
as $$
  with membership as (
    select m.user_id,
      range_agg(tstzrange(m.joined_at, coalesce(m.left_at, 'infinity'), '[)')) as ranges
    from public.room_memberships m
    where m.room_id = p_room_id
    group by m.user_id
  ),
  study as (
    select s.user_id,
      range_agg(
        tstzmultirange(tstzrange(s.started_at, s.ended_at, '[)'))
        - coalesce((
            select range_agg(tstzrange(p.started_at, coalesce(p.ended_at, s.ended_at), '[)'))
            from public.session_pauses p
            where p.session_id = s.id
          ), '{}'::tstzmultirange)
      ) as ranges
    from public.sessions s
    join membership on membership.user_id = s.user_id
    where s.ended_at is not null
      and s.started_at < p_to
      and s.ended_at > p_from
    group by s.user_id
  )
  select study.user_id,
    study.ranges * membership.ranges * tstzmultirange(tstzrange(p_from, p_to, '[)'))
  from study
  join membership on membership.user_id = study.user_id
  where not isempty(study.ranges * membership.ranges * tstzmultirange(tstzrange(p_from, p_to, '[)')));
$$;

-- The time when at least two of the given users were studying: the union of their pairwise
-- intersections (task 054, S6 (a); one multirange per user, users never overlap themselves,
-- ADR-0011).
create function private.shared_ranges(p_ranges tstzmultirange[])
returns tstzmultirange
language sql
immutable
set search_path = ''
as $$
  select coalesce(range_agg(a.r * b.r), '{}'::tstzmultirange)
  from unnest(p_ranges) with ordinality as a(r, i)
  join unnest(p_ranges) with ordinality as b(r, j) on a.i < b.j;
$$;

-- API -------------------------------------------------------------------------------------------------

-- For one room and a range of days in the caller's timezone: per day, one row per current
-- member ('member', user_id), one row for all former members together ('former', no
-- identity), and the shared time ('shared'). Rows with 0 seconds are left out (S1 (a)).
-- Seconds are summed within a day, then rounded down (K2).
create function public.get_room_stats(p_room_id uuid, p_from date, p_to date)
returns table (day date, kind text, user_id uuid, study_seconds integer, minutes integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_tz text;
begin
  if p_from is null or p_to is null or p_from > p_to then
    perform private.raise_api_error('invalid_date_range');
  end if;
  -- 42 days: a 6-week calendar grid (task 054-v2, S2).
  if p_to - p_from + 1 > 42 then
    perform private.raise_api_error('date_range_too_long');
  end if;
  if p_room_id is null or not private.is_open_member(p_room_id, v_user) then
    perform private.raise_api_error('not_room_member');
  end if;
  v_tz := private.user_timezone(v_user);

  return query
  with days as (
    select g.d::date as day,
      tstzmultirange(tstzrange(
        g.d::date::timestamp at time zone v_tz,
        (g.d::date + 1)::timestamp at time zone v_tz, '[)')) as span
    from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as g(d)
  ),
  study as (
    select r.user_id, r.ranges
    from private.room_study_ranges(
      p_room_id, p_from::timestamp at time zone v_tz, (p_to + 1)::timestamp at time zone v_tz) r
  ),
  per_kind as (
    select days.day,
      case when m.user_id is null then 'former' else 'member' end as kind,
      m.user_id,
      sum(private.multirange_seconds(study.ranges * days.span)) as seconds
    from days
    cross join study
    left join public.room_memberships m
      on m.room_id = p_room_id and m.user_id = study.user_id and m.left_at is null
    group by days.day, m.user_id
  ),
  shared as (
    select private.shared_ranges(coalesce(array_agg(study.ranges), '{}')) as ranges from study
  ),
  rows_ as (
    select per_kind.day, per_kind.kind, per_kind.user_id, floor(per_kind.seconds)::integer as secs
    from per_kind
    union all
    select days.day, 'shared', null::uuid,
      floor(private.multirange_seconds(shared.ranges * days.span))::integer
    from days cross join shared
  )
  select rows_.day, rows_.kind, rows_.user_id, rows_.secs, rows_.secs / 60
  from rows_
  where rows_.secs > 0
  order by rows_.day, rows_.kind, rows_.user_id;
end;
$$;

comment on function public.get_room_stats(uuid, date, date) is
  'Room statistics for current members: per day, minutes per member, former members together and shared time; no intervals (ADR-0039).';

-- Grants --------------------------------------------------------------------------------------------

revoke all on function private.multirange_seconds(tstzmultirange) from public, anon, authenticated;
revoke all on function private.room_study_ranges(uuid, timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function private.shared_ranges(tstzmultirange[]) from public, anon, authenticated;
revoke all on function public.get_room_stats(uuid, date, date) from public, anon;
grant execute on function public.get_room_stats(uuid, date, date) to authenticated;

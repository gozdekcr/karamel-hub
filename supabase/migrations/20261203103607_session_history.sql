-- P2-07 Session history (ADR-0007, ADR-0036; DATABASE.md §5.2; UI_UX.md §2.4; task 044).
--
-- get_sessions              — the caller's finished sessions that intersect a range of days in
--                             the saved timezone, newest first, in pages (keyset on started_at).
-- add_manual_session_local  — add_manual_session with local times of the saved timezone (K9).
-- edit_session_local        — edit_session with local times, plus the course and task in the
--                             same transaction (task 044-v2: K8 read as "one save").
--
-- Every timezone calculation is here, not in TypeScript (ADR-0036; task 044-v2, decision 1).
-- Daylight saving (task 044-v2, decision 2): a local time that does not exist (clocks moved
-- forward) is refused with invalid_local_time; a local time that exists twice (clocks moved
-- back) means its first occurrence; if the end's first occurrence is not after the start,
-- the end's second occurrence is used. PostgreSQL's own `timestamp AT TIME ZONE` would move
-- a non-existent time forward and take the second occurrence of a duplicate one, so it is
-- not used alone. Errors: SQLSTATE P0001 with a fixed code (private.raise_api_error).

-- 1. Local time → instants -----------------------------------------------------------------
-- Every instant that shows p_local on the clock in p_tz: none (a gap), one, or two (a fold).
-- The candidates use the zone's offsets one day before, at and one day after PostgreSQL's
-- own guess, which covers any single change of the clocks; each is kept only if it really
-- shows p_local.
create function private.local_instants(p_tz text, p_local timestamp)
returns table (earliest timestamptz, latest timestamptz)
language sql
stable
set search_path = ''
as $$
  with guess as (
    select p_local at time zone p_tz as instant
  ),
  offsets as (
    select distinct (x at time zone p_tz) - (x at time zone 'UTC') as utc_offset
    from guess,
      unnest(array[guess.instant - interval '1 day', guess.instant, guess.instant + interval '1 day']) as x
  ),
  candidates as (
    select (p_local - utc_offset) at time zone 'UTC' as instant
    from offsets
  )
  select min(instant), max(instant)
  from candidates
  where instant at time zone p_tz = p_local;
$$;

-- A start and an end in local time → instants, with the rules above. A missing time is
-- passed on as null; the edit functions refuse it (invalid_session_time).
create function private.local_range(
  p_user uuid,
  p_start_local timestamp,
  p_end_local timestamp,
  out o_started_at timestamptz,
  out o_ended_at timestamptz
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_tz text := private.user_timezone(p_user);
  v_start_first timestamptz;
  v_end_first timestamptz;
  v_end_second timestamptz;
begin
  if p_start_local is not null then
    select i.earliest into v_start_first from private.local_instants(v_tz, p_start_local) i;
    if v_start_first is null then
      perform private.raise_api_error('invalid_local_time');
    end if;
  end if;
  if p_end_local is not null then
    select i.earliest, i.latest into v_end_first, v_end_second
    from private.local_instants(v_tz, p_end_local) i;
    if v_end_first is null then
      perform private.raise_api_error('invalid_local_time');
    end if;
  end if;
  o_started_at := v_start_first;
  o_ended_at := v_end_first;
  if v_start_first is not null and v_end_first is not null
     and v_end_first <= v_start_first and v_end_second > v_start_first then
    o_ended_at := v_end_second;
  end if;
end;
$$;

revoke all on function private.local_instants(text, timestamp) from public, anon, authenticated;
revoke all on function private.local_range(uuid, timestamp, timestamp) from public, anon, authenticated;

-- 2. get_sessions ----------------------------------------------------------------------------
-- Finished sessions only (the active one is on the timer, task 044-v2). A session is listed
-- when it intersects the range: from midnight of p_from to midnight after p_to in the saved
-- timezone. Sessions never overlap (ADR-0011), so started_at is unique per user and is the
-- page key: the next page passes the last row's started_at as p_before.
create function public.get_sessions(
  p_from date,
  p_to date,
  p_before timestamptz default null,
  p_limit integer default 20
)
returns table (
  id uuid,
  started_at timestamptz,
  ended_at timestamptz,
  start_local timestamp,
  end_local timestamp,
  study_seconds integer,
  is_manual boolean,
  mode text,
  course_id uuid,
  task_id uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_tz text := private.user_timezone(v_user);
  v_from timestamptz;
  v_to timestamptz;
begin
  if p_from is null or p_to is null or p_from > p_to then
    perform private.raise_api_error('invalid_date_range');
  end if;
  if p_to - p_from + 1 > 366 then
    perform private.raise_api_error('date_range_too_long');
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    perform private.raise_api_error('invalid_limit');
  end if;
  v_from := p_from::timestamp at time zone v_tz;
  v_to := (p_to + 1)::timestamp at time zone v_tz;

  return query
    select
      s.id,
      s.started_at,
      s.ended_at,
      s.started_at at time zone v_tz,
      s.ended_at at time zone v_tz,
      floor(
        extract(epoch from s.ended_at - s.started_at)
        - coalesce((
            select sum(extract(epoch from p.ended_at - p.started_at))
            from public.session_pauses p
            where p.session_id = s.id and p.ended_at is not null
          ), 0)
      )::integer,
      s.is_manual,
      d.mode,
      d.course_id,
      d.task_id
    from public.sessions s
    join public.session_details d on d.session_id = s.id
    where s.user_id = v_user
      and s.ended_at is not null
      and s.started_at < v_to
      and s.ended_at > v_from
      and (p_before is null or s.started_at < p_before)
    order by s.started_at desc
    limit p_limit;
end;
$$;

-- 3. add_manual_session_local ----------------------------------------------------------------
create function public.add_manual_session_local(
  p_start_local timestamp,
  p_end_local timestamp,
  p_course_id uuid default null,
  p_task_id uuid default null
)
returns public.sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_range record;
begin
  select * into v_range from private.local_range(v_user, p_start_local, p_end_local);
  return public.add_manual_session(v_range.o_started_at, v_range.o_ended_at, p_course_id, p_task_id);
end;
$$;

-- 4. edit_session_local ------------------------------------------------------------------------
-- Times and links in one transaction: when the times are refused (e.g. session_overlap), the
-- course and task stay as they were. The order of checks stays that of edit_session:
-- ownership and state first, then the course and task, then the times.
create function public.edit_session_local(
  p_session_id uuid,
  p_start_local timestamp,
  p_end_local timestamp,
  p_course_id uuid default null,
  p_task_id uuid default null
)
returns public.sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_session public.sessions := private.lock_finished_session(v_user, p_session_id);
  v_range record;
begin
  if p_course_id is not null and not exists (
    select 1 from public.courses c where c.id = p_course_id and c.user_id = v_user
  ) then
    perform private.raise_api_error('course_not_found');
  end if;
  if p_task_id is not null and not exists (
    select 1 from public.tasks t where t.id = p_task_id and t.user_id = v_user
  ) then
    perform private.raise_api_error('task_not_found');
  end if;
  select * into v_range from private.local_range(v_user, p_start_local, p_end_local);
  v_session := public.edit_session(v_session.id, v_range.o_started_at, v_range.o_ended_at);
  -- The consistency trigger (task 042-v3) checks the pair when a link changes.
  update public.session_details d
  set course_id = p_course_id, task_id = p_task_id
  where d.session_id = v_session.id;
  return v_session;
end;
$$;

-- 5. Grants (F3) -------------------------------------------------------------------------------
revoke all on function public.get_sessions(date, date, timestamptz, integer) from public, anon;
revoke all on function public.add_manual_session_local(timestamp, timestamp, uuid, uuid) from public, anon;
revoke all on function public.edit_session_local(uuid, timestamp, timestamp, uuid, uuid) from public, anon;
grant execute on function public.get_sessions(date, date, timestamptz, integer) to authenticated;
grant execute on function public.add_manual_session_local(timestamp, timestamp, uuid, uuid) to authenticated;
grant execute on function public.edit_session_local(uuid, timestamp, timestamp, uuid, uuid) to authenticated;

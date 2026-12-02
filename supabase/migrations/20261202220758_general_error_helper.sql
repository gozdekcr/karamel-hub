-- P2-08 General error helper (task 034-v3, task 039; DATABASE.md §5).
--
-- private.raise_timer_error raised every API error, timer or not (P2-01 and P2-04 already
-- used it for date ranges). It is renamed to private.raise_api_error. A plain
-- `alter function … rename` is not enough: PL/pgSQL bodies call the helper by name at run
-- time, so every caller is replaced here with `create or replace`.
--
-- Rules of this migration:
-- - The old migrations stay unchanged.
-- - Every body below is the current one with only the helper's name changed. The
--   attributes are restated exactly: language, volatility, security definer, search_path.
--   `create or replace` keeps each function's owner, grants and comment.
-- - The error contract stays the same: SQLSTATE P0001 with the code as the message.
--
-- Callers: private.require_user, private.lock_active_session (P1-10 helpers);
-- start_session, pause_session, resume_session, end_session (P1-10); get_daily_minutes
-- (P2-01); get_course_minutes (P2-04).

-- 1. The new helper (private, not callable over the API) ---------------------------------
create function private.raise_api_error(p_code text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = 'P0001', message = p_code;
end;
$$;

-- Default privileges already keep EXECUTE from PUBLIC and anon (P1-03); explicit and tested.
revoke all on function private.raise_api_error(text) from public, anon, authenticated;

-- 2. P1-10 helpers --------------------------------------------------------------------------
-- The signed-in user, or an error (F1: every API function checks auth.uid() itself).
create or replace function private.require_user()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    perform private.raise_api_error('not_signed_in');
  end if;
  return v_user;
end;
$$;

-- The caller's active session, locked so two tabs cannot pause, resume or end it at once.
create or replace function private.lock_active_session(p_user uuid)
returns public.sessions
language plpgsql
set search_path = ''
as $$
declare
  v_session public.sessions;
begin
  select * into v_session
  from public.sessions s
  where s.user_id = p_user and s.ended_at is null
  for update;
  if not found then
    perform private.raise_api_error('no_active_session');
  end if;
  return v_session;
end;
$$;

-- 3. P1-10 timer functions --------------------------------------------------------------------
create or replace function public.start_session(
  p_mode text,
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
  v_session public.sessions;
begin
  if p_mode is null or p_mode not in ('pomodoro', 'free') then
    perform private.raise_api_error('invalid_mode');
  end if;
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
  -- A clear error for the usual case (another tab or device). Two active sessions would
  -- also be refused by the constraints (P1-09), caught below for parallel calls.
  if exists (select 1 from public.sessions s where s.user_id = v_user and s.ended_at is null) then
    perform private.raise_api_error('session_already_active');
  end if;

  begin
    insert into public.sessions (user_id, started_at)
    values (v_user, now())
    returning * into v_session;
  exception
    when unique_violation or exclusion_violation then
      perform private.raise_api_error('session_already_active');
  end;

  insert into public.session_details (session_id, user_id, mode, course_id, task_id)
  values (v_session.id, v_user, p_mode, p_course_id, p_task_id);

  return v_session;
end;
$$;

create or replace function public.pause_session(p_at timestamptz default null)
returns public.session_pauses
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_session public.sessions := private.lock_active_session(v_user);
  v_mode text;
  v_phase_end timestamptz;
  v_pause public.session_pauses;
begin
  if exists (
    select 1 from public.session_pauses p where p.session_id = v_session.id and p.ended_at is null
  ) then
    perform private.raise_api_error('already_paused');
  end if;

  select d.mode into v_mode from public.session_details d where d.session_id = v_session.id;

  if v_mode = 'pomodoro' then
    if p_at is null then
      perform private.raise_api_error('pause_time_required');
    end if;
    select coalesce(max(p.ended_at), v_session.started_at) + interval '25 minutes'
      into v_phase_end
    from public.session_pauses p
    where p.session_id = v_session.id;
    if abs(extract(epoch from (p_at - v_phase_end))) > 1 or v_phase_end > now() then
      perform private.raise_api_error('invalid_pause_time');
    end if;
  else
    if p_at is not null then
      perform private.raise_api_error('pause_time_not_allowed');
    end if;
    v_phase_end := now();
  end if;

  insert into public.session_pauses (session_id, user_id, started_at)
  values (v_session.id, v_user, v_phase_end)
  returning * into v_pause;
  return v_pause;
end;
$$;

create or replace function public.resume_session()
returns public.session_pauses
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_session public.sessions := private.lock_active_session(v_user);
  v_pause public.session_pauses;
begin
  update public.session_pauses p
  set ended_at = now()
  where p.session_id = v_session.id and p.ended_at is null
  returning * into v_pause;
  if not found then
    perform private.raise_api_error('not_paused');
  end if;
  return v_pause;
end;
$$;

create or replace function public.end_session(p_ended_at timestamptz default null)
returns public.sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_session public.sessions := private.lock_active_session(v_user);
  v_end timestamptz := coalesce(p_ended_at, now());
begin
  if v_end <= v_session.started_at or v_end > now() then
    perform private.raise_api_error('invalid_end_time');
  end if;

  delete from public.session_pauses p
  where p.session_id = v_session.id and p.started_at >= v_end;
  update public.session_pauses p
  set ended_at = v_end
  where p.session_id = v_session.id and (p.ended_at is null or p.ended_at > v_end);

  update public.sessions s
  set ended_at = v_end
  where s.id = v_session.id
  returning * into v_session;
  return v_session;
end;
$$;

-- 4. P2-01 get_daily_minutes ------------------------------------------------------------------
create or replace function public.get_daily_minutes(p_from date, p_to date)
returns table (day date, study_seconds integer, minutes integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  if p_from is null or p_to is null or p_from > p_to then
    perform private.raise_api_error('invalid_date_range');
  end if;
  if p_to - p_from + 1 > 366 then
    perform private.raise_api_error('date_range_too_long');
  end if;
  return query
    select d.day, d.study_seconds, d.minutes
    from private.daily_study_seconds(v_user, p_from, p_to) d;
end;
$$;

-- 5. P2-04 get_course_minutes -----------------------------------------------------------------
create or replace function public.get_course_minutes(p_from date, p_to date)
returns table (
  course_id uuid,
  course_name text,
  archived boolean,
  study_seconds bigint,
  minutes integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_tz text;
  v_start timestamptz;
  v_end timestamptz;
begin
  if p_from is null or p_to is null or p_from > p_to then
    perform private.raise_api_error('invalid_date_range');
  end if;
  if p_to - p_from + 1 > 366 then
    perform private.raise_api_error('date_range_too_long');
  end if;
  v_tz := private.user_timezone(v_user);
  v_start := p_from::timestamp at time zone v_tz;
  v_end := (p_to + 1)::timestamp at time zone v_tz;

  return query
    with sess as (
      -- The caller's finished sessions that touch the range, clipped to it.
      select
        s.id,
        d.course_id,
        greatest(s.started_at, v_start) as clip_start,
        least(s.ended_at, v_end) as clip_end,
        s.ended_at
      from public.sessions s
      -- Every session has its details row (start_session, add_manual_session); a missing
      -- one would count as "no course".
      left join public.session_details d on d.session_id = s.id
      where s.user_id = v_user
        and s.ended_at is not null
        and s.started_at < v_end
        and s.ended_at > v_start
    ),
    per_session as (
      select
        sess.course_id,
        extract(epoch from sess.clip_end - sess.clip_start)
        - coalesce((
            select sum(extract(epoch from
              least(coalesce(p.ended_at, sess.ended_at), sess.clip_end)
              - greatest(p.started_at, sess.clip_start)))
            from public.session_pauses p
            where p.session_id = sess.id
              and p.started_at < sess.clip_end
              and coalesce(p.ended_at, sess.ended_at) > sess.clip_start
          ), 0) as seconds
      from sess
    ),
    per_course as (
      select ps.course_id, floor(greatest(sum(ps.seconds), 0))::bigint as seconds
      from per_session ps
      group by ps.course_id
    )
    select
      pc.course_id,
      c.name,
      coalesce(c.archived_at is not null, false),
      pc.seconds,
      (pc.seconds / 60)::integer
    from per_course pc
    left join public.courses c on c.id = pc.course_id and c.user_id = v_user
    where pc.seconds >= 60 -- at least one whole minute, so no "0 min" rows
    order by (pc.course_id is null), pc.seconds desc, c.name;
end;
$$;

-- 6. The old helper ---------------------------------------------------------------------------
-- Nothing calls it any more (checked in supabase/tests/api_error_test.sql through pg_proc).
-- PL/pgSQL bodies keep no dependency on it, so the drop needs no cascade.
drop function private.raise_timer_error(text);

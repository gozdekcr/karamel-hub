-- P1-10 Timer functions (ADR-0003, ADR-0007, ADR-0011; DATABASE.md §5.1; UI_UX.md §3.3).
--
-- start_session, pause_session, resume_session, end_session. The client cannot write
-- sessions or pauses directly (P1-09); these functions do, with the server's clock
-- (ADR-0003: elapsed time = server now − started_at − pauses). No rewards yet: the coin
-- ledger and the reward check come in Phase 4 (end_session steps 2–5, DATABASE.md §5.1).
--
-- Security (SECURITY.md F1–F3): security definer (they write tables the caller cannot),
-- search_path = '' with schema-qualified names, every function checks auth.uid() itself
-- and only touches the caller's own rows. EXECUTE only for authenticated.
--
-- Errors (task 025): SQLSTATE P0001 with a fixed code as the message, e.g.
-- 'session_already_active'; the UI maps the code to an i18n key (ADR-0010, UI_UX.md §5).
-- Codes: not_signed_in, invalid_mode, course_not_found, task_not_found,
-- session_already_active, no_active_session, already_paused, not_paused,
-- pause_time_required, pause_time_not_allowed, invalid_pause_time, invalid_end_time.

-- 1. Helpers (private, not callable over the API) ----------------------------------------
create function private.raise_timer_error(p_code text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = 'P0001', message = p_code;
end;
$$;

-- The signed-in user, or an error (F1: every API function checks auth.uid() itself).
create function private.require_user()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    perform private.raise_timer_error('not_signed_in');
  end if;
  return v_user;
end;
$$;

-- The caller's active session, locked so two tabs cannot pause, resume or end it at once.
create function private.lock_active_session(p_user uuid)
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
    perform private.raise_timer_error('no_active_session');
  end if;
  return v_session;
end;
$$;

-- 2. start_session ------------------------------------------------------------------------
-- Starts a session now (server time) with its private details. Course and task are
-- optional and must be the caller's own; a missing one and another user's one give the
-- same error (SECURITY.md F7).
create function public.start_session(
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
    perform private.raise_timer_error('invalid_mode');
  end if;
  if p_course_id is not null and not exists (
    select 1 from public.courses c where c.id = p_course_id and c.user_id = v_user
  ) then
    perform private.raise_timer_error('course_not_found');
  end if;
  if p_task_id is not null and not exists (
    select 1 from public.tasks t where t.id = p_task_id and t.user_id = v_user
  ) then
    perform private.raise_timer_error('task_not_found');
  end if;
  -- A clear error for the usual case (another tab or device). Two active sessions would
  -- also be refused by the constraints (P1-09), caught below for parallel calls.
  if exists (select 1 from public.sessions s where s.user_id = v_user and s.ended_at is null) then
    perform private.raise_timer_error('session_already_active');
  end if;

  begin
    insert into public.sessions (user_id, started_at)
    values (v_user, now())
    returning * into v_session;
  exception
    when unique_violation or exclusion_violation then
      perform private.raise_timer_error('session_already_active');
  end;

  insert into public.session_details (session_id, user_id, mode, course_id, task_id)
  values (v_session.id, v_user, p_mode, p_course_id, p_task_id);

  return v_session;
end;
$$;

-- 3. pause_session ------------------------------------------------------------------------
-- Free mode: a pause from now; p_at must be null.
-- Pomodoro (UI_UX.md §3.3, #68): only the automatic break, which starts at the exact end of
-- the 25-minute work phase, even if the page was closed. The work phase starts at the last
-- resume ("Continue") or at the session start. p_at is the client's idea of that moment; it
-- must be within 1 second of the server's value (a browser keeps milliseconds, the database
-- microseconds) and not in the future. The stored time is the server's value.
create function public.pause_session(p_at timestamptz default null)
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
    perform private.raise_timer_error('already_paused');
  end if;

  select d.mode into v_mode from public.session_details d where d.session_id = v_session.id;

  if v_mode = 'pomodoro' then
    if p_at is null then
      perform private.raise_timer_error('pause_time_required');
    end if;
    select coalesce(max(p.ended_at), v_session.started_at) + interval '25 minutes'
      into v_phase_end
    from public.session_pauses p
    where p.session_id = v_session.id;
    if abs(extract(epoch from (p_at - v_phase_end))) > 1 or v_phase_end > now() then
      perform private.raise_timer_error('invalid_pause_time');
    end if;
  else
    if p_at is not null then
      perform private.raise_timer_error('pause_time_not_allowed');
    end if;
    v_phase_end := now();
  end if;

  insert into public.session_pauses (session_id, user_id, started_at)
  values (v_session.id, v_user, v_phase_end)
  returning * into v_pause;
  return v_pause;
end;
$$;

-- 4. resume_session -----------------------------------------------------------------------
-- Ends the open pause now. In Pomodoro this is "Continue": the next work phase starts.
create function public.resume_session()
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
    perform private.raise_timer_error('not_paused');
  end if;
  return v_pause;
end;
$$;

-- 5. end_session --------------------------------------------------------------------------
-- Ends the active session now, or at p_ended_at (the "end at last heartbeat" suggestion,
-- ADR-0007), which must lie after the start and not in the future. Pauses after the end are
-- removed and a pause running at the end is closed there. A second call (another tab) finds
-- no active session. Rewards: Phase 4 (DATABASE.md §5.1 steps 2–5).
create function public.end_session(p_ended_at timestamptz default null)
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
    perform private.raise_timer_error('invalid_end_time');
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

-- 6. Grants (F3): the four API functions for authenticated only; helpers for nobody -------
grant execute on function public.start_session(text, uuid, uuid) to authenticated;
grant execute on function public.pause_session(timestamptz) to authenticated;
grant execute on function public.resume_session() to authenticated;
grant execute on function public.end_session(timestamptz) to authenticated;

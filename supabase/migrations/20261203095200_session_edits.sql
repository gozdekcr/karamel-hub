-- P2-06 Edit functions (ADR-0007, ADR-0011, ADR-0016; DATABASE.md §3, §5.2; task 042).
--
-- edit_session        — change a finished session's start and end; pauses are clipped to
--                       the new range, pauses entirely outside it are removed (#51).
-- add_manual_session  — add a finished session by hand: is_manual = true, mode 'free' (K7;
--                       the function takes no mode, task 042-v2).
-- delete_session      — delete a finished session; pauses and details go by cascade (#52).
-- A session's course and task: a consistency trigger on session_details (task 042-v3).
--
-- Rules (task 042):
-- - Only the caller's own finished sessions. A missing session and another user's give the
--   same code (SECURITY.md F7). The active session is never edited or deleted here: its
--   times are server times that the live timer reads (ADR-0003), and ending it goes only
--   through end_session (rewards in Phase 4). The user stops it first.
-- - start < end, end not later than now() (#57). An end of exactly now() is allowed.
-- - No overlap (ADR-0011): the exclusion constraint decides; its 23P01 is turned into the
--   code session_overlap (task 042-v2). Touching sessions are allowed ([) ranges).
-- - No coins yet: the ledger steps of DATABASE.md §5.2 come with P4-04.
-- Errors: SQLSTATE P0001 with a fixed code, raised by private.raise_api_error (P2-08).

-- 1. A session's task belongs to its course (task 042-v3; DATABASE.md §3) ----------------
-- The composite foreign keys only check that the course and the task are the owner's. The
-- rule here is the timer UI's (UI_UX.md §3.3): with a task chosen, the session's course is
-- the task's course (null for a task without a course). It is checked when a row is written
-- with a new course or task, never later: a task moved to another course afterwards leaves
-- old sessions as they were, and such a row is not locked by an update that changes neither
-- link (the WHEN clause of the update trigger).
--
-- Security definer: on a direct update (K8) the trigger runs as the caller, who cannot
-- execute private.raise_api_error. The function reads only the row's own user's course and
-- task (new.user_id cannot be changed by the client: column grants, P1-09).
create function private.check_session_task_course()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task_course uuid;
begin
  -- Foreign-key actions (a deleted course or task sets the link to null) only clear links;
  -- they run inside the foreign key's own trigger, so the depth is above 1. Skipped, so the
  -- order of the two "set null" actions on a deleted course cannot block the delete.
  if pg_trigger_depth() > 1 or new.task_id is null then
    return new;
  end if;
  -- Another user's (or a missing) course or task is left to the composite foreign keys, so
  -- that case keeps its error (23503; course_not_found / task_not_found in the functions).
  if new.course_id is not null and not exists (
    select 1 from public.courses c where c.id = new.course_id and c.user_id = new.user_id
  ) then
    return new;
  end if;
  select t.course_id into v_task_course
  from public.tasks t
  where t.id = new.task_id and t.user_id = new.user_id;
  if found and new.course_id is distinct from v_task_course then
    perform private.raise_api_error('task_course_mismatch');
  end if;
  return new;
end;
$$;

revoke all on function private.check_session_task_course() from public, anon, authenticated;

create trigger session_details_task_course_on_insert
  before insert on public.session_details
  for each row execute function private.check_session_task_course();

create trigger session_details_task_course_on_update
  before update on public.session_details
  for each row
  when (old.course_id is distinct from new.course_id or old.task_id is distinct from new.task_id)
  execute function private.check_session_task_course();

-- 2. Helpers -----------------------------------------------------------------------------
-- The caller's finished session, locked so two tabs cannot edit or delete it at once.
create function private.lock_finished_session(p_user uuid, p_session_id uuid)
returns public.sessions
language plpgsql
set search_path = ''
as $$
declare
  v_session public.sessions;
begin
  select * into v_session
  from public.sessions s
  where s.id = p_session_id and s.user_id = p_user
  for update;
  if not found then
    perform private.raise_api_error('session_not_found');
  end if;
  if v_session.ended_at is null then
    perform private.raise_api_error('session_active');
  end if;
  return v_session;
end;
$$;

-- User-chosen times (ADR-0007): both given, start before end, end not in the future (#57).
create function private.check_session_times(p_started_at timestamptz, p_ended_at timestamptz)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_started_at is null or p_ended_at is null or p_started_at >= p_ended_at then
    perform private.raise_api_error('invalid_session_time');
  end if;
  if p_ended_at > now() then
    perform private.raise_api_error('session_in_future');
  end if;
end;
$$;

revoke all on function private.lock_finished_session(uuid, uuid) from public, anon, authenticated;
revoke all on function private.check_session_times(timestamptz, timestamptz)
  from public, anon, authenticated;

-- 3. edit_session -------------------------------------------------------------------------
create function public.edit_session(
  p_session_id uuid,
  p_started_at timestamptz,
  p_ended_at timestamptz
)
returns public.sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_session public.sessions := private.lock_finished_session(v_user, p_session_id);
  v_constraint text;
begin
  perform private.check_session_times(p_started_at, p_ended_at);

  -- Pauses entirely outside the new range are removed; the rest are clipped to it (#51).
  -- Clipping only shrinks pauses, so the pause exclusion constraint cannot fail.
  delete from public.session_pauses p
  where p.session_id = v_session.id
    and (p.ended_at <= p_started_at or p.started_at >= p_ended_at);
  update public.session_pauses p
  set started_at = greatest(p.started_at, p_started_at),
      ended_at = least(coalesce(p.ended_at, p_ended_at), p_ended_at)
  where p.session_id = v_session.id
    and (p.started_at < p_started_at or p.ended_at is null or p.ended_at > p_ended_at);

  begin
    update public.sessions s
    set started_at = p_started_at, ended_at = p_ended_at
    where s.id = v_session.id
    returning * into v_session;
  exception
    when exclusion_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint = 'sessions_no_overlap' then
        perform private.raise_api_error('session_overlap');
      end if;
      raise;
  end;
  return v_session;
end;
$$;

-- 4. add_manual_session -------------------------------------------------------------------
create function public.add_manual_session(
  p_started_at timestamptz,
  p_ended_at timestamptz,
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
  v_constraint text;
begin
  -- Same ownership checks and codes as start_session (F7: missing and foreign look alike).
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
  perform private.check_session_times(p_started_at, p_ended_at);

  begin
    insert into public.sessions (user_id, started_at, ended_at, is_manual)
    values (v_user, p_started_at, p_ended_at, true)
    returning * into v_session;
  exception
    when exclusion_violation then
      get stacked diagnostics v_constraint = constraint_name;
      if v_constraint = 'sessions_no_overlap' then
        perform private.raise_api_error('session_overlap');
      end if;
      raise;
  end;

  -- The consistency trigger (section 1) refuses a task of another course.
  insert into public.session_details (session_id, user_id, mode, course_id, task_id)
  values (v_session.id, v_user, 'free', p_course_id, p_task_id);
  return v_session;
end;
$$;

-- 5. delete_session -----------------------------------------------------------------------
create function public.delete_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_session public.sessions := private.lock_finished_session(v_user, p_session_id);
begin
  -- Pauses and details are removed by their foreign keys (on delete cascade).
  delete from public.sessions s where s.id = v_session.id;
end;
$$;

-- 6. Grants (F3): the three API functions for authenticated only --------------------------
revoke all on function public.edit_session(uuid, timestamptz, timestamptz) from public, anon;
revoke all on function public.add_manual_session(timestamptz, timestamptz, uuid, uuid)
  from public, anon;
revoke all on function public.delete_session(uuid) from public, anon;
grant execute on function public.edit_session(uuid, timestamptz, timestamptz) to authenticated;
grant execute on function public.add_manual_session(timestamptz, timestamptz, uuid, uuid)
  to authenticated;
grant execute on function public.delete_session(uuid) to authenticated;

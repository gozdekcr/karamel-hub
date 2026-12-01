-- P1-09 Sessions (ADR-0003, ADR-0007, ADR-0011, ADR-0016; DATABASE.md §1.2, §3, §4).
--
-- sessions         — one study session: user and time data only (roommates will read it in
--                    Phase 3, so nothing private is stored here).
-- session_pauses   — pause segments of a session (Pomodoro breaks too, #50).
-- session_details  — the private part of a session: mode, course, task. Owner only.
--
-- Writes go through database functions (P1-10: start, pause, resume, end), so the client
-- gets no insert, update or delete on sessions and pauses; the only direct write is
-- changing a session's course and task (DATABASE.md §4). Read policies are self-only here;
-- roommate policies come with rooms in Phase 3, the Realtime publication in P3-04.
-- Grants are explicit (task 017-v2): nothing is granted that is not written here.

-- 1. sessions -----------------------------------------------------------------------------
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz,
  is_manual boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sessions_ends_after_start check (ended_at is null or ended_at > started_at),
  -- A user's sessions never overlap (ADR-0011). The two-argument range is half-open [),
  -- so a session may start exactly when the previous one ended; a NULL end (active
  -- session) makes the range unbounded, so nothing can start after an active session.
  -- Violations raise SQLSTATE 23P01. btree_gist provides "=" on uuid (P1-03).
  constraint sessions_no_overlap exclude using gist (
    user_id with =,
    tstzrange(started_at, ended_at) with &&
  ),
  -- Target of the composite foreign keys below: a pause or detail row always belongs to the
  -- same user as its session.
  constraint sessions_id_user_id_key unique (id, user_id)
);

comment on table public.sessions is
  'Study sessions (ADR-0003): user and time data only (ADR-0016). Written by functions only.';

-- At most one active session per user (ADR-0003). Raises 23505.
create unique index sessions_one_active on public.sessions (user_id) where ended_at is null;
-- Statistics, streaks and reward checks read a user's sessions by time (DATABASE.md §8).
create index sessions_user_id_started_at_idx on public.sessions (user_id, started_at);

-- 2. session_pauses -----------------------------------------------------------------------
create table public.session_pauses (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  user_id uuid not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  constraint session_pauses_session_fkey foreign key (session_id, user_id)
    references public.sessions (id, user_id) on delete cascade,
  constraint session_pauses_ends_after_start check (ended_at is null or ended_at > started_at),
  -- Pauses of one session never overlap (elapsed time stays correct, ADR-0003). 23P01.
  constraint session_pauses_no_overlap exclude using gist (
    session_id with =,
    tstzrange(started_at, ended_at) with &&
  )
);

comment on table public.session_pauses is
  'Pause segments of a session (ADR-0003, #50): user and time data only. Written by functions only.';

-- One open pause per session (DATABASE.md §3). Raises 23505. "Pauses lie inside their
-- session" is checked by the pause, resume and edit functions (P1-10), not here.
create unique index session_pauses_one_open on public.session_pauses (session_id)
  where ended_at is null;
create index session_pauses_user_id_idx on public.session_pauses (user_id);

-- 3. session_details ----------------------------------------------------------------------
-- A task can only be linked by its owner: tasks needs (id, user_id) as a foreign-key target,
-- like courses (task 022).
alter table public.tasks add constraint tasks_id_user_id_key unique (id, user_id);

create table public.session_details (
  session_id uuid primary key,
  user_id uuid not null,
  mode text not null check (mode in ('pomodoro', 'free')),
  course_id uuid,
  task_id uuid,
  constraint session_details_session_fkey foreign key (session_id, user_id)
    references public.sessions (id, user_id) on delete cascade,
  -- Course and task must be the session owner's own (a foreign key ignores RLS). Deleting
  -- the course or task clears only the link (#49).
  constraint session_details_course_fkey foreign key (course_id, user_id)
    references public.courses (id, user_id) on delete set null (course_id),
  constraint session_details_task_fkey foreign key (task_id, user_id)
    references public.tasks (id, user_id) on delete set null (task_id)
);

comment on table public.session_details is
  'Private part of a session (ADR-0016): mode, course, task. Owner only, never roommates (ADR-0006).';

create index session_details_user_id_idx on public.session_details (user_id);
create index session_details_course_id_idx on public.session_details (course_id);
create index session_details_task_id_idx on public.session_details (task_id);

-- 4. updated_at ---------------------------------------------------------------------------
create function private.sessions_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger sessions_set_updated_at
  before update on public.sessions
  for each row execute function private.sessions_set_updated_at();

-- 5. RLS: self only for now (DATABASE.md §4; roommates in Phase 3) ------------------------
alter table public.sessions enable row level security;
alter table public.session_pauses enable row level security;
alter table public.session_details enable row level security;

create policy "sessions: self can read"
  on public.sessions for select to authenticated
  using (user_id = (select auth.uid()));

create policy "session_pauses: self can read"
  on public.session_pauses for select to authenticated
  using (user_id = (select auth.uid()));

create policy "session_details: self can read"
  on public.session_details for select to authenticated
  using (user_id = (select auth.uid()));

create policy "session_details: self can update"
  on public.session_details for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- 6. Grants -------------------------------------------------------------------------------
-- Sessions and pauses: read only; the timer functions (P1-10) write them. Details: read,
-- and change only the course and the task. anon gets nothing.
grant select on table public.sessions to authenticated;
grant select on table public.session_pauses to authenticated;
grant select on table public.session_details to authenticated;
grant update (course_id, task_id) on table public.session_details to authenticated;

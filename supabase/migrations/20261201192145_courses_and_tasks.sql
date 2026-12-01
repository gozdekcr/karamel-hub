-- P1-07 Courses and tasks (#49; DATABASE.md §1.3, §3, §4).
--
-- courses — a user's courses; archived ones are hidden from pickers but stay in statistics.
-- tasks   — a user's tasks, with an optional course.
-- Both are owner-only (#49, ADR-0006, ADR-0016): no roommate policy, ever. The user reads and
-- writes their own rows directly; RLS decides the rows, column grants decide the columns.
-- Limits (task 022): course name 1–50, task title 1–200 characters, trimmed; course names
-- are unique per user without regard to case, archived courses included.
-- Grants are explicit (task 017-v2): nothing is granted that is not written here.

-- 1. courses ------------------------------------------------------------------------------
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null
    check (char_length(name) between 1 and 50 and name = btrim(name)),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  -- Target of the tasks foreign key, so a task can only point at its owner's course.
  constraint courses_id_user_id_key unique (id, user_id)
);

comment on table public.courses is
  'A user''s courses (#49). Owner only; never readable by roommates (ADR-0006, ADR-0016).';

-- Unique per user without regard to case, archived courses included (task 022). Also the
-- index for user_id lookups and the RLS filter.
create unique index courses_user_id_name_key on public.courses (user_id, lower(name));

-- 2. tasks --------------------------------------------------------------------------------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid,
  title text not null
    check (char_length(title) between 1 and 200 and title = btrim(title)),
  done_at timestamptz,
  created_at timestamptz not null default now(),
  -- The course must belong to the same user: a foreign key ignores RLS, so a plain
  -- course_id → courses.id would let a user attach a task to someone else's course (and
  -- learn that the id exists). Deleting the course clears only course_id, not user_id.
  constraint tasks_course_fkey foreign key (course_id, user_id)
    references public.courses (id, user_id) on delete set null (course_id)
);

comment on table public.tasks is
  'A user''s tasks, optionally in one of their courses (#49). Owner only (ADR-0006, ADR-0016).';

create index tasks_user_id_idx on public.tasks (user_id);
create index tasks_course_id_idx on public.tasks (course_id);

-- 3. Trimming ------------------------------------------------------------------------------
-- Leading and trailing spaces are removed before the CHECKs run, so "  Math " is stored as
-- "Math" and a name of only spaces is refused by the length check. No security definer: it
-- only touches the row being written.
create function private.courses_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.name := btrim(new.name);
  return new;
end;
$$;

create trigger courses_before_write
  before insert or update on public.courses
  for each row execute function private.courses_before_write();

create function private.tasks_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.title := btrim(new.title);
  return new;
end;
$$;

create trigger tasks_before_write
  before insert or update on public.tasks
  for each row execute function private.tasks_before_write();

-- 4. RLS: self only (DATABASE.md §4) ------------------------------------------------------
alter table public.courses enable row level security;
alter table public.tasks enable row level security;

create policy "courses: self can read"
  on public.courses for select to authenticated
  using (user_id = (select auth.uid()));
create policy "courses: self can insert"
  on public.courses for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "courses: self can update"
  on public.courses for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "courses: self can delete"
  on public.courses for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "tasks: self can read"
  on public.tasks for select to authenticated
  using (user_id = (select auth.uid()));
create policy "tasks: self can insert"
  on public.tasks for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "tasks: self can update"
  on public.tasks for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "tasks: self can delete"
  on public.tasks for delete to authenticated
  using (user_id = (select auth.uid()));

-- 5. Grants -------------------------------------------------------------------------------
-- Column grants: id and created_at are set by the database; user_id is set on insert and
-- never changed. anon gets nothing.
grant select, delete on table public.courses to authenticated;
grant insert (user_id, name, archived_at) on table public.courses to authenticated;
grant update (name, archived_at) on table public.courses to authenticated;

grant select, delete on table public.tasks to authenticated;
grant insert (user_id, course_id, title, done_at) on table public.tasks to authenticated;
grant update (course_id, title, done_at) on table public.tasks to authenticated;

-- P1-09 Sessions (ADR-0003, ADR-0011, ADR-0016; DATABASE.md §1.2, §3, §4; SECURITY.md §3.2).
-- Constraints (one active session, no overlap with 23P01, pauses), foreign keys, self-only
-- RLS and grants. Rows are written as postgres: the client cannot write sessions directly
-- (the timer functions come in P1-10). Runs in a transaction that is rolled back.
begin;
select plan(75);

-- Structure --------------------------------------------------------------------------------
select has_table('public', 'sessions', 'table sessions exists');
select has_table('public', 'session_pauses', 'table session_pauses exists');
select has_table('public', 'session_details', 'table session_details exists');
-- ADR-0003, ADR-0016: no room_id and nothing private in the room-readable tables.
select columns_are('public', 'sessions',
  array['id', 'user_id', 'started_at', 'ended_at', 'is_manual', 'created_at', 'updated_at'],
  'sessions holds only user and time data (no room_id, mode, course or task)');
select columns_are('public', 'session_pauses',
  array['id', 'session_id', 'user_id', 'started_at', 'ended_at'],
  'session_pauses holds only user and time data');
select columns_are('public', 'session_details',
  array['session_id', 'user_id', 'mode', 'course_id', 'task_id'],
  'session_details holds the private part: mode, course, task');
select ok((select bool_and(relrowsecurity) from pg_class
  where oid in ('public.sessions'::regclass, 'public.session_pauses'::regclass,
                'public.session_details'::regclass)),
  'RLS is enabled on all three tables');
-- The roommate read policies of P3-01 (task 048, K17) are tested in rooms_rls_test.sql.
select is_empty($$
  select policyname from pg_policies
  where schemaname = 'public' and tablename in ('sessions', 'session_pauses', 'session_details')
    and policyname not like '%: roommates can read%'
    and (roles <> '{authenticated}'
      or coalesce(qual, '') not in ('', '(user_id = ( SELECT auth.uid() AS uid))')
      or coalesce(with_check, '') not in ('', '(user_id = ( SELECT auth.uid() AS uid))'))
$$, 'every self policy is for authenticated and limited to the own user_id');
select is((
  select string_agg(tablename || ':' || cmd, ' ' order by tablename, cmd) from pg_policies
  where schemaname = 'public' and tablename in ('sessions', 'session_pauses', 'session_details')
    and policyname not like '%: roommates can read%'
), 'session_details:SELECT session_details:UPDATE session_pauses:SELECT sessions:SELECT',
  'self policies: read on all three, update only on session_details');
select is((
  select string_agg(tablename, ' ' order by tablename) from pg_policies
  where schemaname = 'public' and tablename in ('sessions', 'session_pauses', 'session_details')
    and policyname like '%: roommates can read%'
), 'session_pauses sessions',
  'roommate policies exist on sessions and pauses only, never on session_details (ADR-0006)');
-- DATABASE.md §4: sessions and pauses are written only by functions.
select ok(not has_table_privilege('authenticated', 'public.sessions', 'insert, update, delete'),
  'authenticated cannot insert, update or delete sessions');
select ok(not has_table_privilege('authenticated', 'public.session_pauses', 'insert, update, delete'),
  'authenticated cannot insert, update or delete pauses');
select ok(not has_table_privilege('authenticated', 'public.session_details', 'insert, delete'),
  'authenticated cannot insert or delete session details');
select ok(has_column_privilege('authenticated', 'public.session_details', 'course_id', 'update')
  and has_column_privilege('authenticated', 'public.session_details', 'task_id', 'update')
  and not has_column_privilege('authenticated', 'public.session_details', 'mode', 'update')
  and not has_column_privilege('authenticated', 'public.session_details', 'user_id', 'update'),
  'authenticated can update only course_id and task_id of session details');
select ok(not has_table_privilege('anon', 'public.sessions', 'select, insert, update, delete')
  and not has_table_privilege('anon', 'public.session_pauses', 'select, insert, update, delete')
  and not has_table_privilege('anon', 'public.session_details', 'select, insert, update, delete'),
  'anon has no rights on the three tables');

-- Test users and data ------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.com', '{"username": "user_a"}'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.com', '{"username": "user_b"}');

insert into public.courses (id, user_id, name) values
  ('a0000000-0000-0000-0000-00000000c001', '11111111-1111-1111-1111-111111111111', 'Math'),
  ('b0000000-0000-0000-0000-00000000c001', '22222222-2222-2222-2222-222222222222', 'Physics');
insert into public.tasks (id, user_id, course_id, title) values
  ('a0000000-0000-0000-0000-00000000d001', '11111111-1111-1111-1111-111111111111',
   'a0000000-0000-0000-0000-00000000c001', 'Chapter 1'),
  ('b0000000-0000-0000-0000-00000000d001', '22222222-2222-2222-2222-222222222222', null, 'B task');

-- A: 09:00–10:00 (finished). B: 09:30–10:30 (finished; another user may overlap A).
insert into public.sessions (id, user_id, started_at, ended_at) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
   '2026-12-01 09:00+00', '2026-12-01 10:00+00');

select lives_ok($$insert into public.sessions (id, user_id, started_at, ended_at) values
  ('b0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222',
   '2026-12-01 09:30+00', '2026-12-01 10:30+00')$$,
  'different users may study at the same time');

-- Session constraints -----------------------------------------------------------------------
select throws_ok($$insert into public.sessions (user_id, started_at, ended_at) values
  ('11111111-1111-1111-1111-111111111111', '2026-12-01 09:30+00', '2026-12-01 09:45+00')$$,
  '23P01', null, 'a session inside another is refused (23P01)');
select throws_ok($$insert into public.sessions (user_id, started_at, ended_at) values
  ('11111111-1111-1111-1111-111111111111', '2026-12-01 08:00+00', '2026-12-01 09:01+00')$$,
  '23P01', null, 'a session overlapping the start of another is refused (23P01)');
select throws_ok($$insert into public.sessions (user_id, started_at, ended_at) values
  ('11111111-1111-1111-1111-111111111111', '2026-12-01 08:00+00', '2026-12-01 11:00+00')$$,
  '23P01', null, 'a session around another is refused (23P01)');
select lives_ok($$insert into public.sessions (user_id, started_at, ended_at) values
  ('11111111-1111-1111-1111-111111111111', '2026-12-01 08:00+00', '2026-12-01 09:00+00')$$,
  'a session ending exactly when the next starts is allowed (half-open range)');
select lives_ok($$insert into public.sessions (id, user_id, started_at, ended_at, is_manual) values
  ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111',
   '2026-12-01 10:00+00', '2026-12-01 10:30+00', true)$$,
  'a manual session starting exactly when another ended is allowed');
select results_eq($$select is_manual from public.sessions where id = 'a0000000-0000-0000-0000-000000000001'$$,
  $$values (false)$$, 'is_manual defaults to false');

select throws_ok($$insert into public.sessions (user_id, started_at, ended_at) values
  ('11111111-1111-1111-1111-111111111111', '2026-12-01 12:00+00', '2026-12-01 12:00+00')$$,
  '23514', null, 'a session that ends when it starts is refused');
select throws_ok($$insert into public.sessions (user_id, started_at, ended_at) values
  ('11111111-1111-1111-1111-111111111111', '2026-12-01 12:00+00', '2026-12-01 11:00+00')$$,
  '23514', null, 'a session that ends before it starts is refused');

-- Edits are checked too (ADR-0011: edited sessions never overlap).
select throws_ok($$update public.sessions set ended_at = '2026-12-01 10:15+00'
  where id = 'a0000000-0000-0000-0000-000000000001'$$,
  '23P01', null, 'extending a session into the next one is refused (23P01)');

-- Active session (ended_at NULL): one per user, and it blocks anything after its start.
select lives_ok($$insert into public.sessions (id, user_id, started_at) values
  ('a0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111',
   '2026-12-01 14:00+00')$$, 'A starts an active session');
-- Two active sessions always overlap (both ranges are open-ended), so the exclusion
-- constraint (23P01) usually fires before the unique index (23505); either refuses it.
select throws_matching($$insert into public.sessions (user_id, started_at) values
  ('11111111-1111-1111-1111-111111111111', '2026-12-01 13:00+00')$$,
  'violates (unique|exclusion) constraint "sessions_(one_active|no_overlap)"',
  'a second active session is refused, even one starting before the first');
select is(pg_get_indexdef('public.sessions_one_active'::regclass),
  'CREATE UNIQUE INDEX sessions_one_active ON public.sessions USING btree (user_id) WHERE (ended_at IS NULL)',
  'unique index: one active session per user (ADR-0003)');
select throws_ok($$insert into public.sessions (user_id, started_at, ended_at) values
  ('11111111-1111-1111-1111-111111111111', '2026-12-02 08:00+00', '2026-12-02 09:00+00')$$,
  '23P01', null, 'a finished session after an active one''s start is refused (open-ended range)');
select lives_ok($$insert into public.sessions (user_id, started_at, ended_at) values
  ('11111111-1111-1111-1111-111111111111', '2026-12-01 13:00+00', '2026-12-01 14:00+00')$$,
  'a finished session that ends when the active one started is allowed');
select lives_ok($$insert into public.sessions (user_id, started_at) values
  ('22222222-2222-2222-2222-222222222222', '2026-12-01 14:00+00')$$,
  'another user can have an active session at the same time');

-- updated_at changes on edit.
update public.sessions set updated_at = '2000-01-01+00' where id = 'a0000000-0000-0000-0000-000000000002';
update public.sessions set is_manual = true where id = 'a0000000-0000-0000-0000-000000000002';
select ok((select updated_at > '2000-01-01+00' from public.sessions
  where id = 'a0000000-0000-0000-0000-000000000002'), 'updated_at is set on every update');

-- Pauses ------------------------------------------------------------------------------------
insert into public.session_pauses (session_id, user_id, started_at, ended_at) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
   '2026-12-01 09:20+00', '2026-12-01 09:25+00');

select throws_ok($$insert into public.session_pauses (session_id, user_id, started_at, ended_at) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
   '2026-12-01 09:24+00', '2026-12-01 09:30+00')$$,
  '23P01', null, 'overlapping pauses of one session are refused (23P01)');
select lives_ok($$insert into public.session_pauses (session_id, user_id, started_at, ended_at) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
   '2026-12-01 09:25+00', '2026-12-01 09:30+00')$$,
  'a pause starting exactly when the previous one ended is allowed');
select throws_ok($$insert into public.session_pauses (session_id, user_id, started_at, ended_at) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
   '2026-12-01 09:40+00', '2026-12-01 09:40+00')$$,
  '23514', null, 'a pause that ends when it starts is refused');
select lives_ok($$insert into public.session_pauses (session_id, user_id, started_at) values
  ('a0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111',
   '2026-12-01 14:30+00')$$, 'the active session is paused (open pause)');
select throws_matching($$insert into public.session_pauses (session_id, user_id, started_at) values
  ('a0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111',
   '2026-12-01 13:00+00')$$,
  'violates (unique|exclusion) constraint "session_pauses_(one_open|no_overlap)"',
  'a second open pause in the same session is refused');
select is(pg_get_indexdef('public.session_pauses_one_open'::regclass),
  'CREATE UNIQUE INDEX session_pauses_one_open ON public.session_pauses USING btree (session_id) WHERE (ended_at IS NULL)',
  'unique index: one open pause per session');
select lives_ok($$insert into public.session_pauses (session_id, user_id, started_at, ended_at) values
  ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111',
   '2026-12-01 10:10+00', '2026-12-01 10:15+00')$$,
  'pauses of different sessions are independent');
select throws_ok($$insert into public.session_pauses (session_id, user_id, started_at) values
  ('a0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222',
   '2026-12-01 09:50+00')$$,
  '23503', null, 'a pause cannot claim another user than its session''s (23503)');
select throws_ok($$insert into public.session_pauses (session_id, user_id, started_at) values
  (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', '2026-12-01 09:50+00')$$,
  '23503', null, 'a pause needs an existing session (23503)');

-- Details -----------------------------------------------------------------------------------
insert into public.session_details (session_id, user_id, mode, course_id, task_id) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'pomodoro',
   'a0000000-0000-0000-0000-00000000c001', 'a0000000-0000-0000-0000-00000000d001'),
  ('b0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'free',
   null, 'b0000000-0000-0000-0000-00000000d001');

select throws_ok($$insert into public.session_details (session_id, user_id, mode) values
  ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'sprint')$$,
  '23514', null, 'mode is pomodoro or free');
select throws_ok($$insert into public.session_details (session_id, user_id, mode) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'free')$$,
  '23505', null, 'one details row per session');
select throws_ok($$insert into public.session_details (session_id, user_id, mode) values
  ('a0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'free')$$,
  '23503', null, 'details cannot claim another user than the session''s (23503)');
select throws_ok($$insert into public.session_details (session_id, user_id, mode, course_id) values
  ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'free',
   'b0000000-0000-0000-0000-00000000c001')$$,
  '23503', null, 'a session cannot link another user''s course (23503)');
select throws_ok($$insert into public.session_details (session_id, user_id, mode, task_id) values
  ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'free',
   'b0000000-0000-0000-0000-00000000d001')$$,
  '23503', null, 'a session cannot link another user''s task (23503)');

-- As user A ---------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);

select results_eq($$select count(*)::int from public.sessions$$, $$values (5)$$,
  'A reads their own 5 sessions');
select is_empty($$select 1 from public.sessions where user_id <> '11111111-1111-1111-1111-111111111111'$$,
  'A cannot read B''s sessions');
select results_eq($$select count(*)::int from public.session_pauses$$, $$values (4)$$,
  'A reads their own 4 pauses');
select is_empty($$select 1 from public.session_details where user_id <> '11111111-1111-1111-1111-111111111111'$$,
  'A cannot read B''s session details');
select results_eq($$select mode from public.session_details$$, $$values ('pomodoro'::text)$$,
  'A reads their own session details');

-- No direct writes to sessions and pauses (DATABASE.md §4: functions only).
select throws_ok($$insert into public.sessions (user_id, started_at) values
  ('11111111-1111-1111-1111-111111111111', '2026-12-03 09:00+00')$$,
  '42501', null, 'A cannot insert a session directly');
select throws_ok($$update public.sessions set ended_at = now()
  where id = 'a0000000-0000-0000-0000-000000000003'$$,
  '42501', null, 'A cannot end a session directly');
select throws_ok($$delete from public.sessions where id = 'a0000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'A cannot delete a session directly');
select throws_ok($$insert into public.session_pauses (session_id, user_id, started_at) values
  ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', now())$$,
  '42501', null, 'A cannot insert a pause directly');
select throws_ok($$update public.session_pauses set ended_at = now() where ended_at is null$$,
  '42501', null, 'A cannot end a pause directly');
select throws_ok($$delete from public.session_pauses$$,
  '42501', null, 'A cannot delete pauses directly');
select throws_ok($$insert into public.session_details (session_id, user_id, mode) values
  ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'free')$$,
  '42501', null, 'A cannot insert session details directly');
select throws_ok($$delete from public.session_details$$,
  '42501', null, 'A cannot delete session details');
select throws_ok($$update public.session_details set mode = 'free'$$,
  '42501', null, 'A cannot change the mode');

-- Details: course and task can be changed, only to A's own.
select lives_ok($$update public.session_details set course_id = null, task_id = null
  where session_id = 'a0000000-0000-0000-0000-000000000001'$$,
  'A clears the course and task of their session');
select lives_ok($$update public.session_details
  set course_id = 'a0000000-0000-0000-0000-00000000c001', task_id = 'a0000000-0000-0000-0000-00000000d001'
  where session_id = 'a0000000-0000-0000-0000-000000000001'$$,
  'A links their own course and task again');
select throws_ok($$update public.session_details set course_id = 'b0000000-0000-0000-0000-00000000c001'
  where session_id = 'a0000000-0000-0000-0000-000000000001'$$,
  '23503', null, 'A cannot link B''s course');
select throws_ok($$update public.session_details set task_id = 'b0000000-0000-0000-0000-00000000d001'
  where session_id = 'a0000000-0000-0000-0000-000000000001'$$,
  '23503', null, 'A cannot link B''s task');
select is_empty($$update public.session_details set task_id = null
  where session_id = 'b0000000-0000-0000-0000-000000000001' returning 1$$,
  'A cannot change B''s session details');

-- As anon -----------------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select throws_ok($$select 1 from public.sessions$$, '42501', null, 'anon cannot read sessions');
select throws_ok($$select 1 from public.session_pauses$$, '42501', null, 'anon cannot read pauses');
select throws_ok($$select 1 from public.session_details$$, '42501', null,
  'anon cannot read session details');

-- Deletes and cascades (as postgres) --------------------------------------------------------
reset role;
select results_eq($$select task_id from public.session_details
  where session_id = 'b0000000-0000-0000-0000-000000000001'$$,
  $$values ('b0000000-0000-0000-0000-00000000d001'::uuid)$$, 'B''s details are unchanged');

delete from public.tasks where id = 'a0000000-0000-0000-0000-00000000d001';
select results_eq($$select course_id, task_id, mode from public.session_details
  where session_id = 'a0000000-0000-0000-0000-000000000001'$$,
  $$values ('a0000000-0000-0000-0000-00000000c001'::uuid, null::uuid, 'pomodoro'::text)$$,
  'deleting a task clears only the task link; the session keeps its course and mode');
delete from public.courses where id = 'a0000000-0000-0000-0000-00000000c001';
select results_eq($$select course_id, user_id from public.session_details
  where session_id = 'a0000000-0000-0000-0000-000000000001'$$,
  $$values (null::uuid, '11111111-1111-1111-1111-111111111111'::uuid)$$,
  'deleting a course clears only the course link; user_id is kept');
select results_eq($$select count(*)::int from public.sessions
  where id = 'a0000000-0000-0000-0000-000000000001'$$, $$values (1)$$,
  'the session itself stays after its course and task are deleted');

delete from public.sessions where id = 'a0000000-0000-0000-0000-000000000001';
select is_empty($$select 1 from public.session_pauses where session_id = 'a0000000-0000-0000-0000-000000000001'
  union all select 1 from public.session_details where session_id = 'a0000000-0000-0000-0000-000000000001'$$,
  'deleting a session deletes its pauses and details');

delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select is_empty($$select 1 from public.sessions where user_id = '11111111-1111-1111-1111-111111111111'
  union all select 1 from public.session_pauses where user_id = '11111111-1111-1111-1111-111111111111'
  union all select 1 from public.session_details where user_id = '11111111-1111-1111-1111-111111111111'$$,
  'deleting the user deletes their sessions, pauses and details (ADR-0026)');
select results_eq($$select count(*)::int from public.sessions
  where user_id = '22222222-2222-2222-2222-222222222222'$$, $$values (2)$$,
  'other users'' sessions are untouched');

select * from finish();
rollback;

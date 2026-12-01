-- P1-07 Courses and tasks (#49; DATABASE.md §1.3, §3, §4; SECURITY.md §3.2).
-- Self-only access, foreign keys, limits, trimming and case-insensitive unique course names.
-- Runs in a transaction that is rolled back.
begin;
select plan(52);

-- Structure --------------------------------------------------------------------------------
select has_table('public', 'courses', 'table courses exists');
select has_table('public', 'tasks', 'table tasks exists');
select columns_are('public', 'courses', array['id', 'user_id', 'name', 'archived_at', 'created_at'],
  'courses has the columns of DATABASE.md §1.3');
select columns_are('public', 'tasks', array['id', 'user_id', 'course_id', 'title', 'done_at', 'created_at'],
  'tasks has the columns of DATABASE.md §1.3');
select ok((select relrowsecurity from pg_class where oid = 'public.courses'::regclass),
  'RLS is enabled on courses');
select ok((select relrowsecurity from pg_class where oid = 'public.tasks'::regclass),
  'RLS is enabled on tasks');
-- Owner-only (#49): no policy for anyone but authenticated, and every policy is self-only.
select is_empty($$
  select policyname from pg_policies
  where schemaname = 'public' and tablename in ('courses', 'tasks')
    and (roles <> '{authenticated}'
      or coalesce(qual, '') not in ('', '(user_id = ( SELECT auth.uid() AS uid))')
      or coalesce(with_check, '') not in ('', '(user_id = ( SELECT auth.uid() AS uid))'))
$$, 'every courses/tasks policy is for authenticated and limited to the own user_id');
select ok(not has_table_privilege('anon', 'public.courses', 'select, insert, update, delete'),
  'anon has no rights on courses');
select ok(not has_table_privilege('anon', 'public.tasks', 'select, insert, update, delete'),
  'anon has no rights on tasks');

-- Test users -------------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.com', '{"username": "user_a"}'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.com', '{"username": "user_b"}');

-- B's rows, written as postgres (bypasses RLS) for the access tests below.
insert into public.courses (id, user_id, name) values
  ('bbbbbbbb-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'Physics');
insert into public.tasks (id, user_id, course_id, title) values
  ('bbbbbbbb-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222',
   'bbbbbbbb-0000-0000-0000-000000000001', 'B task');

-- As user A --------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);

-- Own rows: insert, read, update, archive, delete.
select lives_ok($$insert into public.courses (user_id, name) values
  ('11111111-1111-1111-1111-111111111111', '  Math  ')$$,
  'A adds a course');
select results_eq($$select name from public.courses where user_id = '11111111-1111-1111-1111-111111111111'$$,
  $$values ('Math'::text)$$, 'the course name is trimmed');
select lives_ok($$insert into public.tasks (user_id, course_id, title) values
  ('11111111-1111-1111-1111-111111111111',
   (select id from public.courses where name = 'Math'), ' Chapter 1 ')$$,
  'A adds a task in their course');
select results_eq($$select title from public.tasks where course_id is not null and user_id = '11111111-1111-1111-1111-111111111111'$$,
  $$values ('Chapter 1'::text)$$, 'the task title is trimmed');
select lives_ok($$insert into public.tasks (user_id, title) values
  ('11111111-1111-1111-1111-111111111111', 'No course')$$,
  'A adds a task without a course');
select results_eq($$select count(*)::int from public.courses$$, $$values (1)$$,
  'A reads only their own course');
select results_eq($$select count(*)::int from public.tasks$$, $$values (2)$$,
  'A reads only their own tasks');
select lives_ok($$update public.courses set name = 'Mathematics', archived_at = now()
  where name = 'Math'$$, 'A renames and archives their course');
select lives_ok($$update public.tasks set done_at = now(), title = 'Chapter 1 done'
  where title = 'Chapter 1'$$, 'A marks their task done');
select results_eq($$select done_at is not null from public.tasks
  where title = 'Chapter 1 done'$$, $$values (true)$$, 'the task is done');

-- Limits.
select throws_ok($$insert into public.courses (user_id, name) values
  ('11111111-1111-1111-1111-111111111111', '   ')$$, '23514', null,
  'a course name of only spaces is refused');
select lives_ok($$insert into public.courses (user_id, name) values
  ('11111111-1111-1111-1111-111111111111', repeat('ç', 50))$$,
  'a 50-character course name (Turkish letters) is accepted');
select throws_ok($$insert into public.courses (user_id, name) values
  ('11111111-1111-1111-1111-111111111111', repeat('a', 51))$$, '23514', null,
  'a 51-character course name is refused');
select throws_ok($$insert into public.tasks (user_id, title) values
  ('11111111-1111-1111-1111-111111111111', '')$$, '23514', null,
  'an empty task title is refused');
select lives_ok($$insert into public.tasks (user_id, title) values
  ('11111111-1111-1111-1111-111111111111', repeat('ş', 200))$$,
  'a 200-character task title is accepted');
select throws_ok($$insert into public.tasks (user_id, title) values
  ('11111111-1111-1111-1111-111111111111', repeat('a', 201))$$, '23514', null,
  'a 201-character task title is refused');

-- Unique course names per user, without regard to case, archived included (task 022).
select throws_ok($$insert into public.courses (user_id, name) values
  ('11111111-1111-1111-1111-111111111111', 'MATHEMATICS')$$, '23505', null,
  'a name equal to an archived course in another case is refused');
select throws_ok($$update public.courses set name = 'mathematics'
  where name = repeat('ç', 50)$$, '23505', null,
  'renaming to a taken name is refused');
select lives_ok($$insert into public.courses (user_id, name) values
  ('11111111-1111-1111-1111-111111111111', 'Physics')$$,
  'a name another user has is accepted');

-- Other user's rows: invisible and untouchable.
select is_empty($$select 1 from public.courses where user_id = '22222222-2222-2222-2222-222222222222'$$,
  'A cannot read B''s courses');
select is_empty($$select 1 from public.tasks where user_id = '22222222-2222-2222-2222-222222222222'$$,
  'A cannot read B''s tasks');
select throws_ok($$insert into public.courses (user_id, name) values
  ('22222222-2222-2222-2222-222222222222', 'Planted')$$, '42501', null,
  'A cannot add a course for B');
select throws_ok($$insert into public.tasks (user_id, title) values
  ('22222222-2222-2222-2222-222222222222', 'Planted')$$, '42501', null,
  'A cannot add a task for B');
select is_empty($$update public.courses set name = 'Hacked'
  where id = 'bbbbbbbb-0000-0000-0000-000000000001' returning 1$$,
  'A cannot update B''s course');
select is_empty($$update public.tasks set title = 'Hacked'
  where id = 'bbbbbbbb-0000-0000-0000-000000000002' returning 1$$,
  'A cannot update B''s task');
select is_empty($$delete from public.courses where id = 'bbbbbbbb-0000-0000-0000-000000000001' returning 1$$,
  'A cannot delete B''s course');
select is_empty($$delete from public.tasks where id = 'bbbbbbbb-0000-0000-0000-000000000002' returning 1$$,
  'A cannot delete B''s task');

-- Foreign keys: a task can only be in its owner's course.
select throws_ok($$insert into public.tasks (user_id, course_id, title) values
  ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000001', 'Sneaky')$$,
  '23503', null, 'A cannot add a task to B''s course');
select throws_ok($$update public.tasks set course_id = 'bbbbbbbb-0000-0000-0000-000000000001'
  where title = 'No course'$$,
  '23503', null, 'A cannot move a task into B''s course');
select throws_ok($$insert into public.tasks (user_id, course_id, title) values
  ('11111111-1111-1111-1111-111111111111', gen_random_uuid(), 'Ghost')$$,
  '23503', null, 'a task cannot point at a course that does not exist');

-- Columns the client cannot set or change.
select throws_ok($$update public.courses set user_id = '22222222-2222-2222-2222-222222222222'
  where name = 'Mathematics'$$, '42501', null,
  'A cannot give their course to B (user_id is not updatable)');
select throws_ok($$update public.tasks set user_id = '22222222-2222-2222-2222-222222222222'
  where title = 'No course'$$, '42501', null,
  'A cannot give their task to B (user_id is not updatable)');
select throws_ok($$update public.courses set created_at = now() - interval '1 year'
  where name = 'Mathematics'$$, '42501', null,
  'created_at cannot be changed');
select throws_ok($$insert into public.tasks (id, user_id, title) values
  (gen_random_uuid(), '11111111-1111-1111-1111-111111111111', 'Own id')$$, '42501', null,
  'the id cannot be chosen by the client');

-- Deleting a course keeps its tasks, without a course (on delete set null (course_id)).
select lives_ok($$delete from public.courses where name = 'Mathematics'$$,
  'A deletes their course');
select results_eq($$select course_id, user_id from public.tasks
  where title = 'Chapter 1 done'$$,
  $$values (null::uuid, '11111111-1111-1111-1111-111111111111'::uuid)$$,
  'the course''s task stays, with course_id cleared and user_id kept');
select lives_ok($$delete from public.tasks where title = 'No course'$$,
  'A deletes their task');

-- As anon ----------------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select throws_ok($$select 1 from public.courses$$, '42501', null, 'anon cannot read courses');
select throws_ok($$select 1 from public.tasks$$, '42501', null, 'anon cannot read tasks');
select throws_ok($$insert into public.courses (user_id, name) values
  ('11111111-1111-1111-1111-111111111111', 'X')$$, '42501', null, 'anon cannot add a course');

-- Account deletion -------------------------------------------------------------------------
reset role;
select results_eq($$select count(*)::int from public.courses
  where user_id = '22222222-2222-2222-2222-222222222222'$$, $$values (1)$$,
  'B''s course is still there after A''s attempts');
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select is_empty($$select 1 from public.courses where user_id = '11111111-1111-1111-1111-111111111111'
  union all select 1 from public.tasks where user_id = '11111111-1111-1111-1111-111111111111'$$,
  'deleting the user removes their courses and tasks (ADR-0026)');
select results_eq($$select count(*)::int from public.tasks
  where user_id = '22222222-2222-2222-2222-222222222222'$$, $$values (1)$$,
  'other users'' rows are untouched');

select * from finish();
rollback;

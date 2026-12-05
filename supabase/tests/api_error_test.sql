-- P2-08 General error helper (task 039; DATABASE.md §5): private.raise_timer_error is gone
-- and no function body calls it (checked through pg_proc); private.raise_api_error exists,
-- is not executable by PUBLIC, anon or authenticated, and raises P0001 with the code as the
-- message. The functions that call it keep security definer, search_path and their grants.
-- The error codes themselves stay covered by the existing tests, unchanged; a few are
-- repeated here through the API. Runs in a transaction that is rolled back.
begin;
select plan(15);

-- The helpers ---------------------------------------------------------------------------------
select hasnt_function('private', 'raise_timer_error', array['text'], 'the old helper is gone');
select has_function('private', 'raise_api_error', array['text'], 'the new helper exists');

select is(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname not in ('pg_catalog', 'information_schema') and p.prosrc ilike '%raise_timer_error%'),
  0::bigint,
  'no function body calls raise_timer_error');

select ok(not has_function_privilege('public', 'private.raise_api_error(text)', 'execute'),
  'PUBLIC cannot execute raise_api_error');
select ok(not has_function_privilege('anon', 'private.raise_api_error(text)', 'execute'),
  'anon cannot execute raise_api_error');
select ok(not has_function_privilege('authenticated', 'private.raise_api_error(text)', 'execute'),
  'authenticated cannot execute raise_api_error');

select results_eq(
  $$select p.prosecdef, array_to_string(p.proconfig, ',') collate "default" from pg_proc p
    where p.oid = 'private.raise_api_error(text)'::regprocedure$$,
  $$values (false, 'search_path=""'::text)$$,
  'raise_api_error: not security definer, empty search_path');

select throws_ok($$select private.raise_api_error('some_code')$$, 'P0001', 'some_code',
  'raise_api_error raises P0001 with the code as the message');

-- The callers keep their attributes and grants ---------------------------------------------------
select results_eq(
  -- pg_proc and pg_namespace columns use the "C" collation; the expected rows the default.
  $$select (n.nspname || '.' || p.proname) collate "default", p.prosecdef,
      array_to_string(p.proconfig, ',') collate "default",
      has_function_privilege('authenticated', p.oid, 'execute'),
      has_function_privilege('anon', p.oid, 'execute')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and p.prosrc ilike '%private.raise_api_error(%'
      and p.proname <> 'raise_api_error'
    order by (n.nspname || '.' || p.proname) collate "C"$$,
  -- The eight callers of P2-08, five of P2-06 (task 042; delete_session raises through
  -- private.lock_finished_session only) and three of P2-07 (task 044;
  -- add_manual_session_local raises through the functions it calls), one of P3-01 (task 048) six of P3-02 (task 050), six of P3-03 (task 052), one of P3-05 (task 054) and one of P3-08 (task 058).
  $$values
    ('private.check_room_creator'::text, true, 'search_path=""'::text, false, false),
    ('private.check_session_task_course', true, 'search_path=""', false, false),
    ('private.check_session_times', false, 'search_path=""', false, false),
    ('private.check_target', false, 'search_path=""', false, false),
    ('private.leave_room_as', false, 'search_path=""', false, false),
    ('private.local_range', false, 'search_path=""', false, false),
    ('private.lock_active_session', false, 'search_path=""', false, false),
    ('private.lock_finished_session', false, 'search_path=""', false, false),
    ('private.lock_room_for_creator', false, 'search_path=""', false, false),
    ('private.lock_room_for_member', false, 'search_path=""', false, false),
    ('private.lock_room_for_owner', false, 'search_path=""', false, false),
    ('private.require_user', false, 'search_path=""', false, false),
    ('private.room_by_token', false, 'search_path=""', false, false),
    ('public.add_manual_session', true, 'search_path=""', true, false),
    ('public.create_room', true, 'search_path=""', true, false),
    ('public.edit_session', true, 'search_path=""', true, false),
    ('public.edit_session_local', true, 'search_path=""', true, false),
    ('public.end_session', true, 'search_path=""', true, false),
    ('public.get_course_minutes', true, 'search_path=""', true, false),
    ('public.get_daily_minutes', true, 'search_path=""', true, false),
    ('public.get_room_stats', true, 'search_path=""', true, false),
    ('public.get_sessions', true, 'search_path=""', true, false),
    ('public.join_room', true, 'search_path=""', true, false),
    ('public.pause_session', true, 'search_path=""', true, false),
    ('public.regenerate_invite_link', true, 'search_path=""', true, false),
    ('public.rename_room', true, 'search_path=""', true, false),
    ('public.resume_session', true, 'search_path=""', true, false),
    ('public.set_member_limit', true, 'search_path=""', true, false),
    ('public.set_owner_role', true, 'search_path=""', true, false),
    ('public.start_session', true, 'search_path=""', true, false),
    ('public.step_down', true, 'search_path=""', true, false)$$,
  'every caller uses the new helper with the expected security definer, search_path and grants');

-- The error contract through the API: the same codes with P0001 -----------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('50000000-0000-0000-0000-000000000001', 'ae_a@example.com', '{"username": "p208_a"}');

set local role authenticated;
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
select throws_ok($$select public.start_session('free')$$, 'P0001', 'not_signed_in',
  'not_signed_in without a user (require_user)');

select set_config('request.jwt.claims',
  '{"sub": "50000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select throws_ok($$select public.start_session('walk')$$, 'P0001', 'invalid_mode',
  'invalid_mode (start_session)');
select throws_ok($$select public.end_session()$$, 'P0001', 'no_active_session',
  'no_active_session (lock_active_session)');
select throws_ok($$select * from public.get_daily_minutes('2026-12-02', '2026-12-01')$$, 'P0001',
  'invalid_date_range', 'invalid_date_range (get_daily_minutes)');
select throws_ok($$select * from public.get_course_minutes('2025-01-01', '2026-12-31')$$, 'P0001',
  'date_range_too_long', 'date_range_too_long (get_course_minutes)');
select lives_ok($$select public.start_session('free')$$, 'a valid call still works');

select * from finish();
rollback;

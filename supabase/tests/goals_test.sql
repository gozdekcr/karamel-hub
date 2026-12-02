-- P2-03 Goals: bounds of the daily and weekly goal (DATABASE.md §3; task 033-v2, K4).
-- 0, 1, the upper bound, the upper bound + 1 and NULL, for both goals, written by the owner
-- through RLS and the column grants. Runs in a transaction that is rolled back.
begin;
select plan(13);

insert into auth.users (id, email, raw_user_meta_data) values
  ('30000000-0000-0000-0000-000000000001', 'goals@example.com', '{"username": "p203_goals"}');

select is(
  (select pg_get_constraintdef(oid) from pg_constraint
   where conrelid = 'public.user_settings'::regclass and conname = 'user_settings_daily_goal_minutes_check'),
  'CHECK (((daily_goal_minutes IS NULL) OR ((daily_goal_minutes >= 1) AND (daily_goal_minutes <= 1440))))',
  'the daily goal check allows NULL or 1–1440');
select is(
  (select pg_get_constraintdef(oid) from pg_constraint
   where conrelid = 'public.user_settings'::regclass and conname = 'user_settings_weekly_goal_minutes_check'),
  'CHECK (((weekly_goal_minutes IS NULL) OR ((weekly_goal_minutes >= 1) AND (weekly_goal_minutes <= 10080))))',
  'the weekly goal check allows NULL or 1–10080');

-- As the owner (RLS: self only; column grant on the goals).
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "30000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);

-- Daily goal.
select throws_ok($$update public.user_settings set daily_goal_minutes = 0$$, '23514', null,
  'daily 0 is refused');
select lives_ok($$update public.user_settings set daily_goal_minutes = 1$$, 'daily 1 is allowed');
select lives_ok($$update public.user_settings set daily_goal_minutes = 1440$$, 'daily 1440 (24 h) is allowed');
select throws_ok($$update public.user_settings set daily_goal_minutes = 1441$$, '23514', null,
  'daily 1441 is refused');
select lives_ok($$update public.user_settings set daily_goal_minutes = null$$, 'daily NULL (no goal) is allowed');

-- Weekly goal.
select throws_ok($$update public.user_settings set weekly_goal_minutes = 0$$, '23514', null,
  'weekly 0 is refused');
select lives_ok($$update public.user_settings set weekly_goal_minutes = 1$$, 'weekly 1 is allowed');
select lives_ok($$update public.user_settings set weekly_goal_minutes = 10080$$, 'weekly 10080 (168 h) is allowed');
select throws_ok($$update public.user_settings set weekly_goal_minutes = 10081$$, '23514', null,
  'weekly 10081 is refused');
select lives_ok($$update public.user_settings set weekly_goal_minutes = null$$, 'weekly NULL (no goal) is allowed');

-- A weekly goal smaller than the daily one is allowed (task 036-v2).
select lives_ok($$update public.user_settings set daily_goal_minutes = 600, weekly_goal_minutes = 60$$,
  'a weekly goal below the daily goal is allowed');

reset role;
select * from finish();
rollback;

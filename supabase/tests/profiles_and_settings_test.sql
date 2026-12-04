-- P1-04 Profiles and settings (ADR-0025, ADR-0033; DATABASE.md §1.1, §3, §4, §5.6).
-- Creation at sign-up, username rules, self-only access, column limits and the anon
-- username check. Runs in a transaction that is rolled back.
begin;
select plan(69);

-- Test users (fixed ids) -----------------------------------------------------------------
-- A = cagla.k, B = deniz_99, C = ece (no timezone or language in the metadata).

-- Structure ------------------------------------------------------------------------------
select has_table('public', 'profiles', 'table profiles exists');
select has_table('public', 'user_settings', 'table user_settings exists');
-- SECURITY.md R4: profiles is readable by roommates, so it holds no private columns.
select columns_are('public', 'profiles', array['user_id', 'username', 'display_name', 'created_at'],
  'profiles holds only the username, the display name and timestamps');
select columns_are('public', 'user_settings',
  array['user_id', 'daily_goal_minutes', 'weekly_goal_minutes', 'timezone', 'language', 'updated_at'],
  'user_settings holds goals, timezone and language');
select is_empty($$
  select p.oid::regprocedure::text
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private' and has_function_privilege('authenticated', p.oid, 'execute')
    and p.oid not in ('private.is_room_member(uuid)'::regprocedure, 'private.shares_room_with(uuid)'::regprocedure,
                      'private.is_room_topic_member()'::regprocedure)
$$, 'authenticated cannot execute any function in private except the K15 RLS helpers (whole_schema_security_test.sql)');

-- Creation at sign-up ----------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.com',
   '{"username": "  Cagla.K ", "timezone": "Europe/Istanbul", "language": "en"}'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.com',
   '{"username": "deniz_99", "timezone": "Not/A_Zone", "language": "de"}'),
  ('33333333-3333-3333-3333-333333333333', 'c@example.com',
   '{"username": "ece"}');

select results_eq(
  $$select username, display_name from public.profiles where user_id = '11111111-1111-1111-1111-111111111111'$$,
  $$values ('cagla.k'::text, 'cagla.k'::text)$$,
  'sign-up creates the profile: username trimmed and lower-cased, display name = username');
select results_eq(
  $$select timezone, language, daily_goal_minutes, weekly_goal_minutes from public.user_settings
    where user_id = '11111111-1111-1111-1111-111111111111'$$,
  $$values ('Europe/Istanbul'::text, 'en'::text, null::int, null::int)$$,
  'sign-up creates the settings from the metadata; goals start empty');
select results_eq(
  $$select timezone, language from public.user_settings where user_id = '22222222-2222-2222-2222-222222222222'$$,
  $$values ('UTC'::text, 'tr'::text)$$,
  'an invalid timezone or language falls back to UTC and tr');
select results_eq(
  $$select timezone, language from public.user_settings where user_id = '33333333-3333-3333-3333-333333333333'$$,
  $$values ('UTC'::text, 'tr'::text)$$,
  'a missing timezone or language falls back to UTC and tr');

-- Username rules at sign-up (a rejected username rejects the sign-up) ------------------------
select throws_ok($$insert into auth.users (id, email, raw_user_meta_data)
  values (gen_random_uuid(), 'x1@example.com', '{}')$$,
  '23502', null, 'no username: sign-up rejected');
select throws_ok($$insert into auth.users (id, email, raw_user_meta_data)
  values (gen_random_uuid(), 'x2@example.com', '{"username": "ab"}')$$,
  '23514', null, '2 characters: sign-up rejected');
select throws_ok($$insert into auth.users (id, email, raw_user_meta_data)
  values (gen_random_uuid(), 'x3@example.com', '{"username": "abcdefghijklmnopqrstu"}')$$,
  '23514', null, '21 characters: sign-up rejected');
select throws_ok($$insert into auth.users (id, email, raw_user_meta_data)
  values (gen_random_uuid(), 'x4@example.com', '{"username": "çağla"}')$$,
  '23514', null, 'Turkish letters: sign-up rejected');
select throws_ok($$insert into auth.users (id, email, raw_user_meta_data)
  values (gen_random_uuid(), 'x5@example.com', '{"username": "has space"}')$$,
  '23514', null, 'a space: sign-up rejected');
select throws_ok($$insert into auth.users (id, email, raw_user_meta_data)
  values (gen_random_uuid(), 'x6@example.com', '{"username": "a-b-c"}')$$,
  '23514', null, 'a hyphen: sign-up rejected');
select throws_ok($$insert into auth.users (id, email, raw_user_meta_data)
  values (gen_random_uuid(), 'x9@example.com', '{"username": ".cagla"}')$$,
  '23514', null, 'a dot at the start: sign-up rejected');
select throws_ok($$insert into auth.users (id, email, raw_user_meta_data)
  values (gen_random_uuid(), 'x10@example.com', '{"username": "cagla."}')$$,
  '23514', null, 'a dot at the end: sign-up rejected');
select throws_ok($$insert into auth.users (id, email, raw_user_meta_data)
  values (gen_random_uuid(), 'x11@example.com', '{"username": "ca..gla"}')$$,
  '23514', null, 'two dots in a row: sign-up rejected');
select throws_ok($$insert into auth.users (id, email, raw_user_meta_data)
  values (gen_random_uuid(), 'x7@example.com', '{"username": "Admin"}')$$,
  '23514', null, 'a reserved name (any case): sign-up rejected');
select throws_ok($$insert into auth.users (id, email, raw_user_meta_data)
  values (gen_random_uuid(), 'x8@example.com', '{"username": "CAGLA.K"}')$$,
  '23505', null, 'a taken name (any case): sign-up rejected');
select is((select count(*)::int from auth.users where email like 'x%@example.com'), 0,
  'a rejected sign-up leaves no user behind');
select lives_ok($$insert into auth.users (id, email, raw_user_meta_data)
  values (gen_random_uuid(), 'ok@example.com', '{"username": "abc_123.xyz_456.qrst"}')$$,
  '20 characters with a-z, 0-9, _ and . : sign-up accepted');

-- anon (not signed in) -------------------------------------------------------------------
set local role anon;
select throws_ok('select * from public.profiles', '42501', null, 'anon cannot read profiles');
select throws_ok('select * from public.user_settings', '42501', null, 'anon cannot read user_settings');
select is(public.is_username_available('free_name'), true, 'anon: a free name is available');
select is(public.is_username_available('CAGLA.K'), false, 'anon: a taken name (any case) is not available');
select is(public.is_username_available('karamel'), false, 'anon: a reserved name is not available');
select is(public.is_username_available('ab'), false, 'anon: an invalid name is not available');
select is(public.is_username_available(null), false, 'anon: null is not available');
select is(public.is_username_available('.abc'), false, 'anon: a dot at the start is not available');
select is(public.is_username_available('abc.'), false, 'anon: a dot at the end is not available');
select is(public.is_username_available('a..bc'), false, 'anon: two dots in a row are not available');
select is(public.is_username_available('a.b.c'), true, 'anon: single dots inside the name are available');
reset role;

-- Signed in as A ----------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);

-- Read: self only.
select is((select array_agg(username) from public.profiles), array['cagla.k'],
  'a user reads only their own profile');
select is((select array_agg(user_id) from public.user_settings),
  array['11111111-1111-1111-1111-111111111111'::uuid],
  'a user reads only their own settings');
select is(public.is_username_available('deniz_99'), false, 'signed in: a taken name is not available');

-- Display name.
select lives_ok($$update public.profiles set display_name = '  Çağla Öztürk İş  '
  where user_id = '11111111-1111-1111-1111-111111111111'$$, 'a user can change their display name');
select is((select display_name from public.profiles), 'Çağla Öztürk İş',
  'the display name keeps Turkish letters and is trimmed');
select lives_ok($$update public.profiles set display_name = repeat('ş', 30)
  where user_id = '11111111-1111-1111-1111-111111111111'$$, 'a 30-character display name is accepted');
select throws_ok($$update public.profiles set display_name = repeat('ş', 31)
  where user_id = '11111111-1111-1111-1111-111111111111'$$, '23514', null, 'a 31-character display name is rejected');
select throws_ok($$update public.profiles set display_name = '   '
  where user_id = '11111111-1111-1111-1111-111111111111'$$, '23514', null, 'an empty display name is rejected');

-- Username.
select lives_ok($$update public.profiles set username = 'Cagla_2'
  where user_id = '11111111-1111-1111-1111-111111111111'$$, 'a user can change their username');
select is((select username from public.profiles), 'cagla_2', 'a changed username is stored in lower case');
select throws_ok($$update public.profiles set username = 'DENIZ_99'
  where user_id = '11111111-1111-1111-1111-111111111111'$$, '23505', null, 'a taken username is rejected');
select throws_ok($$update public.profiles set username = 'support'
  where user_id = '11111111-1111-1111-1111-111111111111'$$, '23514', null, 'a reserved username is rejected');
select throws_ok($$update public.profiles set username = 'x'
  where user_id = '11111111-1111-1111-1111-111111111111'$$, '23514', null, 'an invalid username is rejected');
select throws_ok($$update public.profiles set username = 'cagla..k'
  where user_id = '11111111-1111-1111-1111-111111111111'$$, '23514', null, 'a username change to two dots in a row is rejected');

-- Columns that cannot be changed; no insert or delete.
select throws_ok($$update public.profiles set user_id = '22222222-2222-2222-2222-222222222222'
  where user_id = '11111111-1111-1111-1111-111111111111'$$, '42501', null, 'profiles.user_id cannot be changed');
select throws_ok($$update public.profiles set created_at = now()$$, '42501', null,
  'profiles.created_at cannot be changed');
select throws_ok($$insert into public.profiles (user_id, username, display_name)
  values ('11111111-1111-1111-1111-111111111111', 'newname', 'x')$$, '42501', null,
  'a user cannot insert a profile');
select throws_ok($$delete from public.profiles$$, '42501', null, 'a user cannot delete a profile');

-- Settings.
select lives_ok($$update public.user_settings
  set daily_goal_minutes = 120, weekly_goal_minutes = 600, timezone = 'America/New_York', language = 'tr'
  where user_id = '11111111-1111-1111-1111-111111111111'$$, 'a user can change their settings');
select results_eq(
  $$select daily_goal_minutes, weekly_goal_minutes, timezone, language from public.user_settings$$,
  $$values (120, 600, 'America/New_York'::text, 'tr'::text)$$,
  'the new settings are stored');
select lives_ok($$update public.user_settings set daily_goal_minutes = null
  where user_id = '11111111-1111-1111-1111-111111111111'$$, 'a goal can be cleared');
select throws_ok($$update public.user_settings set daily_goal_minutes = 0
  where user_id = '11111111-1111-1111-1111-111111111111'$$, '23514', null, 'a daily goal of 0 is rejected');
select throws_ok($$update public.user_settings set weekly_goal_minutes = -5
  where user_id = '11111111-1111-1111-1111-111111111111'$$, '23514', null, 'a negative weekly goal is rejected');
select throws_ok($$update public.user_settings set language = 'de'
  where user_id = '11111111-1111-1111-1111-111111111111'$$, '23514', null, 'an unsupported language is rejected');
select throws_ok($$update public.user_settings set timezone = 'Mars/Phobos'
  where user_id = '11111111-1111-1111-1111-111111111111'$$, '23514', null, 'an unknown timezone is rejected');
select throws_ok($$update public.user_settings set updated_at = now()$$, '42501', null,
  'updated_at cannot be set by the user');
select throws_ok($$insert into public.user_settings (user_id, timezone, language)
  values ('11111111-1111-1111-1111-111111111111', 'UTC', 'tr')$$, '42501', null,
  'a user cannot insert settings');
select throws_ok($$delete from public.user_settings$$, '42501', null, 'a user cannot delete settings');

-- Another user's rows: the updates match no row (RLS), checked below as postgres.
update public.profiles set display_name = 'hacked', username = 'hacked'
  where user_id = '22222222-2222-2222-2222-222222222222';
update public.user_settings set daily_goal_minutes = 1
  where user_id = '22222222-2222-2222-2222-222222222222';
reset role;

select results_eq(
  $$select username, display_name from public.profiles where user_id = '22222222-2222-2222-2222-222222222222'$$,
  $$values ('deniz_99'::text, 'deniz_99'::text)$$,
  'a user cannot change another user''s profile');
select is((select daily_goal_minutes from public.user_settings
  where user_id = '22222222-2222-2222-2222-222222222222'), null::int,
  'a user cannot change another user''s settings');

-- Signed in as B: B sees only B ----------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}', true);
select is((select array_agg(username) from public.profiles), array['deniz_99'],
  'another user reads only their own profile');
select is((select count(*)::int from public.user_settings
  where user_id = '11111111-1111-1111-1111-111111111111'), 0,
  'another user cannot read A''s settings');
reset role;

-- updated_at is set by the trigger -----------------------------------------------------------
select is((select updated_at from public.user_settings where user_id = '11111111-1111-1111-1111-111111111111'),
  now(), 'updated_at is set on update');

-- Account deletion removes both rows (on delete cascade) --------------------------------------
delete from auth.users where id = '33333333-3333-3333-3333-333333333333';
select is((select count(*)::int from public.profiles where user_id = '33333333-3333-3333-3333-333333333333'), 0,
  'deleting the user deletes the profile');
select is((select count(*)::int from public.user_settings where user_id = '33333333-3333-3333-3333-333333333333'), 0,
  'deleting the user deletes the settings');

-- After the name change the old username is free again -----------------------------------------
select is(public.is_username_available('cagla.k'), true, 'an old username becomes available after a change');

select * from finish();
rollback;

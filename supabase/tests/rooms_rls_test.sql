-- P3-01 Rooms (task 048): structure, constraints, the creator rule, grants, the K15 helpers and
-- RLS for four users: A the creator, B a member, C an outsider, D a former member (E only
-- creates rooms for constraint tests). Roommates read profiles (three columns) and only the
-- active session and its pauses (K17); never session_details. Everything is rolled back.
begin;
select plan(74);

-- Structure -----------------------------------------------------------------------------------
select columns_are('public', 'rooms',
  array['id', 'name', 'member_limit', 'creator_id', 'invite_token', 'created_at'],
  'rooms holds name, limit, creator and invite token');
select columns_are('public', 'room_memberships',
  array['id', 'room_id', 'user_id', 'role', 'joined_at', 'left_at'],
  'room_memberships holds membership intervals and the role');
select columns_are('public', 'room_messages', array['id', 'room_id', 'user_id', 'body', 'created_at'],
  'room_messages holds the chat');
select ok((select bool_and(relrowsecurity) from pg_class
  where oid in ('public.rooms'::regclass, 'public.room_memberships'::regclass,
                'public.room_messages'::regclass)),
  'RLS is enabled on the three tables');
select is((
  select string_agg(tablename || ':' || cmd, ' ' order by tablename, cmd) from pg_policies
  where schemaname = 'public' and tablename in ('rooms', 'room_memberships', 'room_messages')
), 'room_memberships:SELECT room_messages:INSERT room_messages:SELECT rooms:SELECT',
  'policies: read on the three tables, insert only on messages');
select is((
  select string_agg(tgname || ':' || tgdeferrable || ':' || tginitdeferred, ' ' order by tgname)
  from pg_trigger where tgname like '%creator_is_owner'
), 'room_memberships_creator_is_owner:true:true rooms_creator_is_owner:true:true',
  'the creator rule is two deferrable, initially deferred constraint triggers');

-- Grants -------------------------------------------------------------------------------------
select ok(not has_table_privilege('authenticated', 'public.rooms', 'insert, update, delete')
  and not has_table_privilege('authenticated', 'public.room_memberships', 'insert, update, delete'),
  'authenticated cannot write rooms or memberships directly (functions only)');
select ok(not has_table_privilege('authenticated', 'public.room_messages', 'update, delete')
  and has_column_privilege('authenticated', 'public.room_messages', 'room_id', 'insert')
  and has_column_privilege('authenticated', 'public.room_messages', 'body', 'insert')
  and not has_column_privilege('authenticated', 'public.room_messages', 'user_id', 'insert')
  and not has_column_privilege('authenticated', 'public.room_messages', 'created_at', 'insert'),
  'messages: insert of room_id and body only, no update or delete');
select ok(has_column_privilege('authenticated', 'public.profiles', 'user_id', 'select')
  and has_column_privilege('authenticated', 'public.profiles', 'username', 'select')
  and has_column_privilege('authenticated', 'public.profiles', 'display_name', 'select')
  and not has_column_privilege('authenticated', 'public.profiles', 'created_at', 'select'),
  'profiles: user_id, username and display_name readable, created_at not (task 048-v2)');

-- Fixture -------------------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('48000000-0000-0000-0000-00000000000a', 'p301a@example.com', '{"username": "p301_a"}'),
  ('48000000-0000-0000-0000-00000000000b', 'p301b@example.com', '{"username": "p301_b"}'),
  ('48000000-0000-0000-0000-00000000000c', 'p301c@example.com', '{"username": "p301_c"}'),
  ('48000000-0000-0000-0000-00000000000d', 'p301d@example.com', '{"username": "p301_d"}'),
  ('48000000-0000-0000-0000-00000000000e', 'p301e@example.com', '{"username": "p301_e"}');

-- A room and its creator's owner membership in one statement.
create function pg_temp.make_room(p_id uuid, p_name text, p_limit int, p_creator uuid, p_token text)
returns void language sql as $$
  with r as (
    insert into public.rooms (id, name, member_limit, creator_id, invite_token)
    values (p_id, p_name, p_limit, p_creator, rpad(p_token, 43, 'x'))
    returning id
  )
  insert into public.room_memberships (room_id, user_id, role)
  select r.id, p_creator, 'owner' from r;
$$;

-- R1: A (creator), B (member since yesterday), D (left two days ago). R2: C alone. R3: E and a
-- message, deleted later.
select pg_temp.make_room('48000000-0000-0000-0001-000000000001', 'Night Owls', 10,
  '48000000-0000-0000-0000-00000000000a', 'r1');
select pg_temp.make_room('48000000-0000-0000-0001-000000000002', 'C Room', 10,
  '48000000-0000-0000-0000-00000000000c', 'r2');
select pg_temp.make_room('48000000-0000-0000-0001-000000000003', 'To Delete', 10,
  '48000000-0000-0000-0000-00000000000e', 'r3');
insert into public.room_memberships (room_id, user_id, role, joined_at, left_at) values
  ('48000000-0000-0000-0001-000000000001', '48000000-0000-0000-0000-00000000000b', 'member',
   now() - interval '1 day', null),
  ('48000000-0000-0000-0001-000000000001', '48000000-0000-0000-0000-00000000000d', 'member',
   now() - interval '5 days', now() - interval '2 days');

insert into public.sessions (id, user_id, started_at, ended_at) values
  ('48000000-0000-0000-0002-000000000001', '48000000-0000-0000-0000-00000000000a',
   now() - interval '3 hours', now() - interval '2 hours'),
  ('48000000-0000-0000-0002-000000000002', '48000000-0000-0000-0000-00000000000a',
   now() - interval '30 minutes', null),
  ('48000000-0000-0000-0002-000000000003', '48000000-0000-0000-0000-00000000000b',
   now() - interval '3 hours', now() - interval '2 hours'),
  ('48000000-0000-0000-0002-000000000004', '48000000-0000-0000-0000-00000000000d',
   now() - interval '10 minutes', null);
insert into public.session_pauses (session_id, user_id, started_at, ended_at) values
  ('48000000-0000-0000-0002-000000000001', '48000000-0000-0000-0000-00000000000a',
   now() - interval '150 minutes', now() - interval '140 minutes'),
  ('48000000-0000-0000-0002-000000000002', '48000000-0000-0000-0000-00000000000a',
   now() - interval '20 minutes', now() - interval '15 minutes'),
  ('48000000-0000-0000-0002-000000000004', '48000000-0000-0000-0000-00000000000d',
   now() - interval '5 minutes', null);
insert into public.session_details (session_id, user_id, mode) values
  ('48000000-0000-0000-0002-000000000002', '48000000-0000-0000-0000-00000000000a', 'pomodoro');

insert into public.room_messages (room_id, user_id, body) values
  ('48000000-0000-0000-0001-000000000001', '48000000-0000-0000-0000-00000000000d', 'old message'),
  ('48000000-0000-0000-0001-000000000001', '48000000-0000-0000-0000-00000000000a', 'hello'),
  ('48000000-0000-0000-0001-000000000003', '48000000-0000-0000-0000-00000000000e', 'bye');
-- D wrote before B joined (the insert trigger sets now(); moved back here as postgres).
update public.room_messages set created_at = now() - interval '3 days' where body = 'old message';

-- From here on, the creator rule is checked at the end of every statement.
set constraints all immediate;

-- Constraints ------------------------------------------------------------------------------------
select throws_ok($$select pg_temp.make_room(gen_random_uuid(), 'X', 0, '48000000-0000-0000-0000-00000000000e', 'c1')$$,
  '23514', null, 'member limit 0 is refused');
select throws_ok($$select pg_temp.make_room(gen_random_uuid(), 'X', 21, '48000000-0000-0000-0000-00000000000e', 'c2')$$,
  '23514', null, 'member limit 21 is refused');
select lives_ok($$select pg_temp.make_room(gen_random_uuid(), 'X', 1, '48000000-0000-0000-0000-00000000000e', 'c3'),
                         pg_temp.make_room(gen_random_uuid(), 'X', 20, '48000000-0000-0000-0000-00000000000e', 'c4')$$,
  'member limits 1 and 20 are accepted (ADR-0038)');
select throws_ok($$select pg_temp.make_room(gen_random_uuid(), '   ', 10, '48000000-0000-0000-0000-00000000000e', 'c5')$$,
  '23514', null, 'a name of spaces only is refused');
select throws_ok($$select pg_temp.make_room(gen_random_uuid(), repeat('n', 51), 10, '48000000-0000-0000-0000-00000000000e', 'c6')$$,
  '23514', null, 'a name of 51 characters is refused');
select pg_temp.make_room('48000000-0000-0000-0001-000000000005', '  Trim Me  ', 10,
  '48000000-0000-0000-0000-00000000000e', 'c7');
select is((select name from public.rooms where id = '48000000-0000-0000-0001-000000000005'), 'Trim Me',
  'the room name is trimmed');
select throws_ok($$insert into public.rooms (name, member_limit, creator_id, invite_token)
  values ('X', 10, '48000000-0000-0000-0000-00000000000e', 'short')$$,
  '23514', null, 'an invite token that is not 43 base64url characters is refused');
select throws_ok($$select pg_temp.make_room(gen_random_uuid(), 'X', 10, '48000000-0000-0000-0000-00000000000e', 'r1')$$,
  '23505', null, 'invite tokens are unique');
select throws_ok($$insert into public.room_memberships (room_id, user_id, role)
  values ('48000000-0000-0000-0001-000000000002', '48000000-0000-0000-0000-00000000000e', 'admin')$$,
  '23514', null, 'a role other than owner or member is refused');
select throws_ok($$insert into public.room_memberships (room_id, user_id, role)
  values ('48000000-0000-0000-0001-000000000001', '48000000-0000-0000-0000-00000000000b', 'member')$$,
  '23P01', null, 'a second open membership in the same room is refused (two open intervals overlap)');
select is((select indexdef like '%UNIQUE%(room_id, user_id) WHERE (left_at IS NULL)'
           from pg_indexes where indexname = 'room_memberships_one_open'), true,
  'and a partial unique index keeps one open membership per user and room');
select throws_ok($$insert into public.room_memberships (room_id, user_id, role, joined_at, left_at)
  values ('48000000-0000-0000-0001-000000000001', '48000000-0000-0000-0000-00000000000b', 'member',
          now() - interval '2 days', now() - interval '12 hours')$$,
  '23P01', null, 'overlapping membership intervals are refused');
select throws_ok($$insert into public.room_memberships (room_id, user_id, role, joined_at, left_at)
  values ('48000000-0000-0000-0001-000000000001', '48000000-0000-0000-0000-00000000000e', 'member',
          now(), now() - interval '1 hour')$$,
  '23514', null, 'left_at before joined_at is refused');
select lives_ok($$insert into public.room_memberships (room_id, user_id, role, joined_at, left_at)
  values ('48000000-0000-0000-0001-000000000001', '48000000-0000-0000-0000-00000000000e', 'member',
          now() - interval '9 days', now() - interval '9 days')$$,
  'left_at equal to joined_at is accepted (Q2)');
select throws_ok($$insert into public.room_messages (room_id, user_id, body)
  values ('48000000-0000-0000-0001-000000000001', '48000000-0000-0000-0000-00000000000a', repeat('m', 501))$$,
  '23514', null, 'a message of 501 characters is refused');
select throws_ok($$insert into public.room_messages (room_id, user_id, body)
  values ('48000000-0000-0000-0001-000000000001', '48000000-0000-0000-0000-00000000000a', '   ')$$,
  '23514', null, 'a message of spaces only is refused');
select lives_ok($$insert into public.room_messages (room_id, user_id, body)
  values ('48000000-0000-0000-0001-000000000001', '48000000-0000-0000-0000-00000000000a', repeat('m', 500))$$,
  'a message of 500 characters is accepted (K11)');
insert into public.room_messages (room_id, user_id, body, created_at)
  values ('48000000-0000-0000-0001-000000000002', '48000000-0000-0000-0000-00000000000c', 'time', '2000-01-01');
select is((select created_at from public.room_messages where body = 'time'), now(),
  'a message''s created_at is the server''s time');
delete from public.room_messages where body in ('time', repeat('m', 500));

-- The creator rule (Q1) -------------------------------------------------------------------------
select throws_ok($$update public.room_memberships set role = 'member'
  where room_id = '48000000-0000-0000-0001-000000000001' and user_id = '48000000-0000-0000-0000-00000000000a'$$,
  'P0001', 'room_creator_not_owner', 'the creator-role holder cannot become a plain member');
select throws_ok($$update public.room_memberships set left_at = now()
  where room_id = '48000000-0000-0000-0001-000000000001' and user_id = '48000000-0000-0000-0000-00000000000a'$$,
  'P0001', 'room_creator_not_owner', 'the creator-role holder cannot leave while holding the role');
select throws_ok($$update public.rooms set creator_id = '48000000-0000-0000-0000-00000000000b'
  where id = '48000000-0000-0000-0001-000000000001'$$,
  'P0001', 'room_creator_not_owner', 'the role cannot go to a member who is not an owner');
update public.room_memberships set role = 'owner'
  where room_id = '48000000-0000-0000-0001-000000000001' and user_id = '48000000-0000-0000-0000-00000000000b';
select lives_ok($$update public.rooms set creator_id = '48000000-0000-0000-0000-00000000000b'
  where id = '48000000-0000-0000-0001-000000000001'$$,
  'the role can go to another open owner');
update public.rooms set creator_id = '48000000-0000-0000-0000-00000000000a'
  where id = '48000000-0000-0000-0001-000000000001';
update public.room_memberships set role = 'member'
  where room_id = '48000000-0000-0000-0001-000000000001' and user_id = '48000000-0000-0000-0000-00000000000b';

set constraints all deferred;
select lives_ok($$insert into public.rooms (id, name, member_limit, creator_id, invite_token)
  values ('48000000-0000-0000-0001-000000000004', 'Alone', 10, '48000000-0000-0000-0000-00000000000e', rpad('r4', 43, 'x'))$$,
  'deferred: a room can be inserted before its first membership');
select throws_ok('set constraints all immediate', 'P0001', 'room_creator_not_owner',
  'at the check, a room whose creator is not an open owner is refused');
delete from public.rooms where id = '48000000-0000-0000-0001-000000000004';
set constraints all immediate;

select lives_ok($$delete from public.rooms where id = '48000000-0000-0000-0001-000000000003'$$,
  'a room can be deleted: the cascade removes its owners without tripping the creator rule');
select is((select count(*)::int from public.room_memberships where room_id = '48000000-0000-0000-0001-000000000003')
  + (select count(*)::int from public.room_messages where room_id = '48000000-0000-0000-0001-000000000003'), 0,
  'deleting a room deletes its memberships and messages');

-- The K15 helpers --------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
select is(array[private.is_room_member('48000000-0000-0000-0001-000000000001'),
                private.shares_room_with('48000000-0000-0000-0000-00000000000a')],
  array[false, false], 'without a signed-in user both helpers are false');

select set_config('request.jwt.claims', '{"sub": "48000000-0000-0000-0000-00000000000a", "role": "authenticated"}', true);
select is(array[private.is_room_member('48000000-0000-0000-0001-000000000001'),
                private.is_room_member('48000000-0000-0000-0001-000000000002'),
                private.shares_room_with('48000000-0000-0000-0000-00000000000b'),
                private.shares_room_with('48000000-0000-0000-0000-00000000000c'),
                private.shares_room_with('48000000-0000-0000-0000-00000000000d')],
  array[true, false, true, false, false],
  'A: member of R1 not R2; shares a room with B, not with C or the former member D');

select set_config('request.jwt.claims', '{"sub": "48000000-0000-0000-0000-00000000000d", "role": "authenticated"}', true);
select is(array[private.is_room_member('48000000-0000-0000-0001-000000000001'),
                private.shares_room_with('48000000-0000-0000-0000-00000000000a')],
  array[false, false], 'D, a former member: no longer a member, shares no room with A');

-- A, the creator ----------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "48000000-0000-0000-0000-00000000000a", "role": "authenticated"}', true);
select is((select array_agg(name) from public.rooms), array['Night Owls'], 'A reads R1 only');
select is((select invite_token from public.rooms), rpad('r1', 43, 'x'), 'A reads the invite token (ADR-0023)');
select is((select array_agg(user_id order by user_id) from public.room_memberships),
  array['48000000-0000-0000-0000-00000000000a', '48000000-0000-0000-0000-00000000000b']::uuid[],
  'A reads the open memberships of R1, not the former member''s or E''s closed rows');
select is((select array_agg(body order by body) from public.room_messages), array['hello', 'old message'],
  'A reads the whole chat of R1, a former member''s message included');
select is((select array_agg(username order by username) from public.profiles), array['p301_a', 'p301_b'],
  'A reads own and B''s profile, not C''s or the former member D''s');
select is((select array_agg(id order by id) from public.sessions),
  array['48000000-0000-0000-0002-000000000001', '48000000-0000-0000-0002-000000000002']::uuid[],
  'A reads own sessions; not the former member D''s active one');

-- B, a member -------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "48000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select is((select array_agg(name) from public.rooms), array['Night Owls'], 'B reads R1');
select is((select array_agg(id order by id) from public.sessions),
  array['48000000-0000-0000-0002-000000000002', '48000000-0000-0000-0002-000000000003']::uuid[],
  'B reads own sessions and A''s active session, not A''s finished one (K17)');
select is((select array_agg(session_id) from public.session_pauses),
  array['48000000-0000-0000-0002-000000000002']::uuid[],
  'B reads the pauses of A''s active session only (K17)');
select is((select count(*)::int from public.session_details), 0,
  'B reads no session details of A (mode, course, task: ADR-0006)');
select is((select array_agg(username order by username) from public.profiles), array['p301_a', 'p301_b'],
  'B reads own and A''s profile');
select ok(exists (select 1 from public.room_messages where body = 'old message'),
  'B reads messages written before B joined (task 048-v2, deliberate)');
select lives_ok($$insert into public.room_messages (room_id, body) values ('48000000-0000-0000-0001-000000000001', 'from b')$$,
  'B can write a message in R1');
select is((select user_id from public.room_messages where body = 'from b'), '48000000-0000-0000-0000-00000000000b'::uuid,
  'the message''s user_id is the writer''s (Q4)');
select throws_ok($$insert into public.room_messages (room_id, user_id, body)
  values ('48000000-0000-0000-0001-000000000001', '48000000-0000-0000-0000-00000000000a', 'as a')$$,
  '42501', null, 'B cannot send user_id (no privilege), so cannot write as A');
select throws_ok($$insert into public.room_messages (room_id, body) values ('48000000-0000-0000-0001-000000000002', 'x')$$,
  '42501', null, 'B cannot write in a room B is not in');
select throws_ok($$update public.room_messages set body = 'edited'$$, '42501', null, 'messages cannot be edited');
select throws_ok($$delete from public.room_messages$$, '42501', null, 'messages cannot be deleted');

-- C, an outsider --------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "48000000-0000-0000-0000-00000000000c", "role": "authenticated"}', true);
select is((select array_agg(name) from public.rooms), array['C Room'], 'C reads only own room');
select is((select count(*)::int from public.room_memberships where room_id = '48000000-0000-0000-0001-000000000001'), 0,
  'C reads no memberships of R1');
select is((select count(*)::int from public.room_messages where room_id = '48000000-0000-0000-0001-000000000001'), 0,
  'C reads no messages of R1');
select throws_ok($$insert into public.room_messages (room_id, body) values ('48000000-0000-0000-0001-000000000001', 'x')$$,
  '42501', null, 'C cannot write in R1');
select is((select array_agg(username) from public.profiles), array['p301_c'], 'C reads only own profile');
select is((select count(*)::int from public.sessions where user_id <> '48000000-0000-0000-0000-00000000000c'), 0,
  'C reads nobody else''s sessions');

-- D, a former member ------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "48000000-0000-0000-0000-00000000000d", "role": "authenticated"}', true);
select is((select count(*)::int from public.rooms), 0, 'D no longer reads R1');
select is((select array_agg(user_id::text || ':' || (left_at is not null)::text) from public.room_memberships),
  array['48000000-0000-0000-0000-00000000000d:true'], 'D reads only own closed membership row (K6)');
select is((select count(*)::int from public.room_messages), 0, 'D reads no messages of R1, own old one included');
select is((select array_agg(username) from public.profiles), array['p301_d'], 'D reads only own profile');
select is((select count(*)::int from public.sessions where user_id <> '48000000-0000-0000-0000-00000000000d'), 0,
  'D does not read A''s active session');
select throws_ok($$insert into public.room_messages (room_id, body) values ('48000000-0000-0000-0001-000000000001', 'x')$$,
  '42501', null, 'D cannot write in R1');

-- Changes take effect at once -----------------------------------------------------------------------
reset role;
update public.sessions set ended_at = now() where id = '48000000-0000-0000-0002-000000000002';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "48000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select is((select count(*)::int from public.sessions where user_id = '48000000-0000-0000-0000-00000000000a'), 1,
  'just after A''s session ends, B still reads it, so Realtime delivers the end (R1 (a), task 053)');
select is((select count(*)::int from public.session_pauses), 0, 'but no longer its pauses');
reset role;
update public.sessions set ended_at = now() - interval '61 seconds', started_at = now() - interval '2 hours'
  where id = '48000000-0000-0000-0002-000000000002';
set local role authenticated;
select is((select count(*)::int from public.sessions where user_id = '48000000-0000-0000-0000-00000000000a'), 0,
  'one minute after it ended, B can no longer read it (K17)');

reset role;
insert into public.room_memberships (room_id, user_id, role)
  values ('48000000-0000-0000-0001-000000000001', '48000000-0000-0000-0000-00000000000c', 'member');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "48000000-0000-0000-0000-00000000000c", "role": "authenticated"}', true);
select is(array[(select count(*)::int from public.rooms where id = '48000000-0000-0000-0001-000000000001'),
                (select count(*)::int from public.profiles where username = 'p301_a')],
  array[1, 1], 'after joining R1, C reads R1 and A''s profile');

reset role;
update public.room_memberships set left_at = now()
  where room_id = '48000000-0000-0000-0001-000000000001' and user_id = '48000000-0000-0000-0000-00000000000c';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "48000000-0000-0000-0000-00000000000c", "role": "authenticated"}', true);
select is(array[(select count(*)::int from public.rooms where id = '48000000-0000-0000-0001-000000000001'),
                (select count(*)::int from public.profiles where username = 'p301_a')],
  array[0, 0], 'once removed, C at once reads neither R1 nor A''s profile');
select is((select count(*)::int from public.room_memberships
           where room_id = '48000000-0000-0000-0001-000000000001' and left_at is not null), 1,
  'but C reads own closed row of R1, so the client learns of the removal (K6)');

select * from finish();
rollback;

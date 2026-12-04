-- P3-04 Realtime (task 053): the publication (DATABASE.md §6, T4) and the realtime.messages
-- policies (ADR-0017, ADR-0040; T2, T3). Realtime checks a channel join by running a select
-- (receive) and an insert (track) on realtime.messages as the user, with the topic in the
-- setting realtime.topic; these tests do the same. Inserts need today's partition of
-- realtime.messages, which the Realtime service creates (it runs locally and in CI, K14).
-- Live delivery is tested in tests/integration/realtime.test.ts. Everything is rolled back.
begin;
select plan(35);

-- Publication -----------------------------------------------------------------------------------------
select set_eq(
  $$select schemaname || '.' || tablename from pg_publication_tables where pubname = 'supabase_realtime'$$,
  array['public.sessions', 'public.session_pauses', 'public.room_messages', 'public.room_memberships'],
  'the publication holds exactly the four tables of DATABASE.md §6 (no heartbeats, no session_details)');
select is_empty($$
  select c.relname from pg_class c
  where c.oid in ('public.sessions'::regclass, 'public.session_pauses'::regclass,
                  'public.room_messages'::regclass, 'public.room_memberships'::regclass)
    and c.relreplident <> 'd'
$$, 'replica identity stays default: no old values in update events');

-- Policies -----------------------------------------------------------------------------------------------
select set_eq(
  $$select polname::text || ':' || polcmd::text || ':' || array_to_string(array(select rolname from pg_roles where oid = any(polroles)), ',')
    from pg_policy where polrelid = 'realtime.messages'::regclass$$,
  array['realtime: room members receive presence:r:authenticated',
        'realtime: room members track presence:a:authenticated',
        'realtime: owner receives on own user topic:r:authenticated'],
  'realtime.messages has exactly three policies, for authenticated only: no update, delete or Broadcast insert');

-- Fixture ----------------------------------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('53000000-0000-0000-0000-00000000000a', 'p304a@example.com', '{"username": "p304_a"}'),
  ('53000000-0000-0000-0000-00000000000b', 'p304b@example.com', '{"username": "p304_b"}'),
  ('53000000-0000-0000-0000-00000000000c', 'p304c@example.com', '{"username": "p304_c"}'),
  ('53000000-0000-0000-0000-00000000000d', 'p304d@example.com', '{"username": "p304_d"}');
-- One stored row per extension, readable only through the policies.
insert into realtime.messages (topic, extension, payload, event, private) values
  ('seed', 'presence', '{}', 'seed', true), ('seed', 'broadcast', '{}', 'seed', true);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "53000000-0000-0000-0000-00000000000a", "role": "authenticated"}', true);
select set_config('t.r', public.create_room('Realtime', 10)::text, true);
select set_config('t.token', (select invite_token from public.rooms where id = current_setting('t.r')::uuid), true);
select set_config('request.jwt.claims', '{"sub": "53000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select public.join_room(current_setting('t.token'));
select set_config('request.jwt.claims', '{"sub": "53000000-0000-0000-0000-00000000000d", "role": "authenticated"}', true);
select public.join_room(current_setting('t.token'));
select public.leave_room(current_setting('t.r')::uuid);

-- as(user, topic): the claims and the topic Realtime would set; can_read(extension); try_insert.
create function pg_temp.as_user(p_user text, p_topic text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('realtime.topic', coalesce(p_topic, ''), true);
$$;
create function pg_temp.can_read(p_extension text) returns boolean language sql as $$
  select exists (select 1 from realtime.messages where topic = 'seed' and extension = p_extension);
$$;
create function pg_temp.try_insert(p_extension text) returns void language sql as $$
  insert into realtime.messages (topic, extension, payload, event, private)
  values (coalesce(realtime.topic(), 'none'), p_extension, '{}', 'test', true);
$$;

-- room:<id> -------------------------------------------------------------------------------------------------
select pg_temp.as_user('53000000-0000-0000-0000-00000000000a', 'room:' || current_setting('t.r'));
select ok(pg_temp.can_read('presence'), 'a member receives Presence on the room topic');
select ok(not pg_temp.can_read('broadcast'), 'but no Broadcast on the room topic');
select lives_ok($$select pg_temp.try_insert('presence')$$, 'a member tracks Presence on the room topic');
select throws_ok($$select pg_temp.try_insert('broadcast')$$, '42501', null, 'a member cannot send Broadcast on the room topic (T3)');
select throws_ok($$select pg_temp.try_insert('postgres_changes')$$, '42501', null, 'nor insert any other extension');

select pg_temp.as_user('53000000-0000-0000-0000-00000000000c', 'room:' || current_setting('t.r'));
select ok(not pg_temp.can_read('presence'), 'an outsider receives no Presence (T2)');
select throws_ok($$select pg_temp.try_insert('presence')$$, '42501', null, 'an outsider cannot track Presence');
select pg_temp.as_user('53000000-0000-0000-0000-00000000000d', 'room:' || current_setting('t.r'));
select ok(not pg_temp.can_read('presence'), 'a former member receives no Presence');
select throws_ok($$select pg_temp.try_insert('presence')$$, '42501', null, 'a former member cannot track Presence');

select pg_temp.as_user('53000000-0000-0000-0000-00000000000a', 'room:' || current_setting('t.r') || ':x');
select ok(not pg_temp.can_read('presence'), 'a topic with a suffix is refused');
select pg_temp.as_user('53000000-0000-0000-0000-00000000000a', 'ROOM:' || current_setting('t.r'));
select ok(not pg_temp.can_read('presence'), 'the prefix is case-sensitive');
select pg_temp.as_user('53000000-0000-0000-0000-00000000000a', 'room:not-a-uuid');
select lives_ok($$select pg_temp.can_read('presence')$$, 'a malformed room topic gives no error');
select ok(not pg_temp.can_read('presence'), 'and is refused');
select pg_temp.as_user('53000000-0000-0000-0000-00000000000a', 'room:' || gen_random_uuid());
select ok(not pg_temp.can_read('presence'), 'a room that does not exist is refused');
select pg_temp.as_user('53000000-0000-0000-0000-00000000000a', null);
select ok(not pg_temp.can_read('presence') and not pg_temp.can_read('broadcast'), 'no topic: nothing');
select throws_ok($$select pg_temp.try_insert('presence')$$, '42501', null, 'no topic: no insert');

-- user:<uid> (ADR-0040) ---------------------------------------------------------------------------------------
select pg_temp.as_user('53000000-0000-0000-0000-00000000000a', 'user:53000000-0000-0000-0000-00000000000a');
select ok(pg_temp.can_read('broadcast'), 'the owner receives Broadcast on their own user topic (needed by Postgres Changes, E4)');
select ok(not pg_temp.can_read('presence'), 'but no Presence there');
select throws_ok($$select pg_temp.try_insert('broadcast')$$, '42501', null, 'nobody can send on their own user topic');
select throws_ok($$select pg_temp.try_insert('presence')$$, '42501', null, 'nor track Presence there');
select pg_temp.as_user('53000000-0000-0000-0000-00000000000a', 'user:53000000-0000-0000-0000-00000000000b');
select ok(not pg_temp.can_read('broadcast'), 'another user''s user topic is refused');
select throws_ok($$select pg_temp.try_insert('broadcast')$$, '42501', null, 'and cannot be sent to');
select pg_temp.as_user('53000000-0000-0000-0000-00000000000a', 'user:53000000-0000-0000-0000-00000000000ax');
select ok(not pg_temp.can_read('broadcast'), 'the match is exact: a suffix is refused');
select pg_temp.as_user('53000000-0000-0000-0000-00000000000a', 'user:%');
select ok(not pg_temp.can_read('broadcast'), 'no pattern: user:% is refused');
select pg_temp.as_user('53000000-0000-0000-0000-00000000000a', 'USER:53000000-0000-0000-0000-00000000000a');
select ok(not pg_temp.can_read('broadcast'), 'the prefix is case-sensitive');
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
select set_config('realtime.topic', 'user:', true);
select ok(not pg_temp.can_read('broadcast'), 'without a user, the bare user: topic is refused');

-- Removal takes effect at the next check -----------------------------------------------------------------------
select pg_temp.as_user('53000000-0000-0000-0000-00000000000b', 'room:' || current_setting('t.r'));
select ok(pg_temp.can_read('presence'), 'B, a member, receives Presence');
select pg_temp.as_user('53000000-0000-0000-0000-00000000000a', null);
select public.remove_member(current_setting('t.r')::uuid, '53000000-0000-0000-0000-00000000000b');
select pg_temp.as_user('53000000-0000-0000-0000-00000000000b', 'room:' || current_setting('t.r'));
select ok(not pg_temp.can_read('presence'), 'once removed, B is refused at the next check (a join or a new token, E5)');
select throws_ok($$select pg_temp.try_insert('presence')$$, '42501', null, 'and cannot track');

-- anon ---------------------------------------------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select set_config('realtime.topic', 'room:' || current_setting('t.r'), true);
select ok(not pg_temp.can_read('presence') and not pg_temp.can_read('broadcast'), 'anon receives nothing');
select throws_ok($$select pg_temp.try_insert('presence')$$, '42501', null, 'anon cannot insert');

-- Roommates see the end of a session for one minute (R1 (a)) ---------------------------------------------------------
reset role;
select is(
  (select pg_get_expr(polqual, polrelid) from pg_policy where polname = 'sessions: roommates can read the active session'),
  '(((ended_at IS NULL) OR (ended_at > (now() - ''00:01:00''::interval))) AND private.shares_room_with(user_id))',
  'the roommate policy on sessions covers one minute after the end (R1 (a); behaviour in rooms_rls_test)');

select * from finish();
rollback;

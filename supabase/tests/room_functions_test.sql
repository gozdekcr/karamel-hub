-- P3-02 room and invite functions (task 050): create_room, get_invite_room_name, join_room,
-- regenerate_invite_link, leave_room. Users: A creator, B member, C outsider (later at the
-- 10-room limit), D former member. Every way an invite token can be wrong gives the same
-- invite_invalid, before any other check (F7, task 050-v2). The creator rule of P3-01 stays
-- deferred, as for the API (a function inserts a room before its first membership); it is
-- fired with "set constraints all immediate" after each step that changes roles. Races are tested in tests/integration (task 050, P5).
-- Everything is rolled back.
begin;
select plan(66);

-- Attributes and grants ------------------------------------------------------------------------
select results_eq(
  $$select p.proname::text collate "default", p.prosecdef, array_to_string(p.proconfig, ',') collate "default",
      has_function_privilege('authenticated', p.oid, 'execute'),
      has_function_privilege('anon', p.oid, 'execute')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('create_room', 'get_invite_room_name', 'join_room', 'regenerate_invite_link', 'leave_room')
    order by p.proname collate "C"$$,
  $$values ('create_room'::text, true, 'search_path=""'::text, true, false),
           ('get_invite_room_name', true, 'search_path=""', true, false),
           ('join_room', true, 'search_path=""', true, false),
           ('leave_room', true, 'search_path=""', true, false),
           ('regenerate_invite_link', true, 'search_path=""', true, false)$$,
  'the five functions: security definer, empty search_path, authenticated only');
select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname in ('create_room', 'get_invite_room_name', 'join_room', 'regenerate_invite_link', 'leave_room')
    and exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE')
$$, 'PUBLIC cannot execute them (F3)');
select is_empty($$
  select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private'
    and p.proname in ('new_invite_token', 'lock_user', 'open_membership_count', 'is_open_member',
                      'room_by_token', 'lock_room_for_member', 'leave_room_as')
    and (has_function_privilege('authenticated', p.oid, 'execute')
      or has_function_privilege('anon', p.oid, 'execute'))
$$, 'the private helpers are not executable by authenticated or anon (F4)');

-- Tokens (ADR-0027) -------------------------------------------------------------------------------
select is((select count(distinct t)::int from (select private.new_invite_token() as t from generate_series(1, 500)) g
           where t ~ '^[A-Za-z0-9_-]{43}$'), 500,
  '500 new tokens: all 43 base64url characters (256 bits) and all different');

-- Fixture ------------------------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('49000000-0000-0000-0000-00000000000a', 'p302a@example.com', '{"username": "p302_a"}'),
  ('49000000-0000-0000-0000-00000000000b', 'p302b@example.com', '{"username": "p302_b"}'),
  ('49000000-0000-0000-0000-00000000000c', 'p302c@example.com', '{"username": "p302_c"}'),
  ('49000000-0000-0000-0000-00000000000d', 'p302d@example.com', '{"username": "p302_d"}');

set local role authenticated;

-- Not signed in ------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
select throws_ok($$select public.create_room('X', 10)$$, 'P0001', 'not_signed_in', 'create_room needs a signed-in user');
select throws_ok($$select public.join_room(rpad('x', 43, 'x'))$$, 'P0001', 'not_signed_in', 'join_room needs a signed-in user');
select throws_ok($$select * from public.get_invite_room_name(rpad('x', 43, 'x'))$$, 'P0001', 'not_signed_in',
  'the invite preview needs a signed-in user');
select throws_ok($$select public.leave_room(gen_random_uuid())$$, 'P0001', 'not_signed_in', 'leave_room needs a signed-in user');

-- create_room (A) -------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "49000000-0000-0000-0000-00000000000a", "role": "authenticated"}', true);
select throws_ok($$select public.create_room('   ', 10)$$, 'P0001', 'invalid_room_name', 'a name of spaces only is refused');
select throws_ok($$select public.create_room(repeat('n', 51), 10)$$, 'P0001', 'invalid_room_name', 'a name of 51 characters is refused');
select throws_ok($$select public.create_room(null, 10)$$, 'P0001', 'invalid_room_name', 'a missing name is refused');
select throws_ok($$select public.create_room('X', 0)$$, 'P0001', 'invalid_member_limit', 'limit 0 is refused');
select throws_ok($$select public.create_room('X', 21)$$, 'P0001', 'invalid_member_limit', 'limit 21 is refused');
select throws_ok($$select public.create_room('X', null)$$, 'P0001', 'invalid_member_limit', 'a missing limit is refused');

select set_config('t.r1', public.create_room('  Night Owls  ', 10)::text, true);
select results_eq(
  $$select r.name, r.member_limit, r.creator_id, r.invite_token ~ '^[A-Za-z0-9_-]{43}$'
    from public.rooms r where r.id = current_setting('t.r1')::uuid$$,
  $$values ('Night Owls'::text, 10, '49000000-0000-0000-0000-00000000000a'::uuid, true)$$,
  'create_room: trimmed name, limit, the caller as creator-role holder, a new token');
select results_eq(
  $$select m.user_id, m.role, m.left_at is null from public.room_memberships m where m.room_id = current_setting('t.r1')::uuid$$,
  $$values ('49000000-0000-0000-0000-00000000000a'::uuid, 'owner'::text, true)$$,
  'create_room: the creator is an open owner');
select lives_ok('set constraints all immediate', 'creator rule holds: after create_room');
set constraints all deferred;
select set_config('t.r1token', (select invite_token from public.rooms where id = current_setting('t.r1')::uuid), true);
select set_config('t.r2', public.create_room('Pair', 2)::text, true);
select set_config('t.r2token', (select invite_token from public.rooms where id = current_setting('t.r2')::uuid), true);

-- Invite preview -------------------------------------------------------------------------------------
select results_eq($$select * from public.get_invite_room_name(current_setting('t.r1token'))$$,
  $$values ('Night Owls'::text, current_setting('t.r1')::uuid)$$,
  'a member gets the name and the room id (task 050, P2)');
select set_config('request.jwt.claims', '{"sub": "49000000-0000-0000-0000-00000000000c", "role": "authenticated"}', true);
select results_eq($$select * from public.get_invite_room_name(current_setting('t.r1token'))$$,
  $$values ('Night Owls'::text, null::uuid)$$,
  'a stranger gets only the name (visibility row R1)');
select throws_ok($$select * from public.get_invite_room_name(rpad('y', 43, 'y'))$$, 'P0001', 'invite_invalid',
  'an unknown well-formed token: invite_invalid');
select throws_ok($$select * from public.get_invite_room_name('abc')$$, 'P0001', 'invite_invalid',
  'a malformed token: the same invite_invalid');
select throws_ok($$select * from public.get_invite_room_name(null)$$, 'P0001', 'invite_invalid',
  'a missing token: the same invite_invalid');

-- join_room ----------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "49000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select is(public.join_room(current_setting('t.r1token')), current_setting('t.r1')::uuid, 'B joins R1 and gets its id');
select results_eq(
  $$select m.role, m.left_at is null from public.room_memberships m
    where m.room_id = current_setting('t.r1')::uuid and m.user_id = '49000000-0000-0000-0000-00000000000b'$$,
  $$values ('member'::text, true)$$, 'B is an open member, not an owner');
select is(public.join_room(current_setting('t.r1token')), current_setting('t.r1')::uuid,
  'joining again returns the room, no error (task 050, P3)');
select is((select count(*)::int from public.room_memberships
           where room_id = current_setting('t.r1')::uuid and user_id = '49000000-0000-0000-0000-00000000000b'), 1,
  'and adds no second row');
select throws_ok($$select public.join_room(rpad('y', 43, 'y'))$$, 'P0001', 'invite_invalid', 'join with an unknown token: invite_invalid');
select throws_ok($$select public.join_room('abc')$$, 'P0001', 'invite_invalid', 'join with a malformed token: the same invite_invalid');
select is(public.join_room(current_setting('t.r2token')), current_setting('t.r2')::uuid, 'B joins R2 (now 2 of 2)');

-- C: a full room, then the 10-room limit -----------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "49000000-0000-0000-0000-00000000000c", "role": "authenticated"}', true);
select throws_ok($$select public.join_room(current_setting('t.r2token'))$$, 'P0001', 'room_full', 'a full room: room_full');
do $$ begin for i in 1..10 loop perform public.create_room('C room ' || i, 5); end loop; end $$;
select is((select count(*)::int from public.room_memberships where user_id = '49000000-0000-0000-0000-00000000000c' and left_at is null), 10,
  'C created 10 rooms');
select throws_ok($$select public.create_room('Eleventh', 5)$$, 'P0001', 'room_limit_reached', 'an 11th room cannot be created (ADR-0038)');
select throws_ok($$select public.join_room(current_setting('t.r1token'))$$, 'P0001', 'room_limit_reached',
  'an 11th room cannot be joined');
select throws_ok($$select public.join_room(rpad('y', 43, 'y'))$$, 'P0001', 'invite_invalid',
  'at the limit, a wrong token still gives invite_invalid (the token is checked first)');
select throws_ok($$select public.join_room(current_setting('t.r2token'))$$, 'P0001', 'room_full',
  'a full room while at the limit: room_full first (task 050, P6)');
select results_eq($$select * from public.get_invite_room_name(current_setting('t.r1token'))$$,
  $$values ('Night Owls'::text, null::uuid)$$, 'the preview works at the limit');

-- regenerate_invite_link ------------------------------------------------------------------------------------
select throws_ok($$select public.regenerate_invite_link(current_setting('t.r1')::uuid)$$, 'P0001', 'not_room_member',
  'a non-member cannot regenerate');
select throws_ok($$select public.regenerate_invite_link(gen_random_uuid())$$, 'P0001', 'not_room_member',
  'a room that does not exist gives the same not_room_member');
select set_config('request.jwt.claims', '{"sub": "49000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select throws_ok($$select public.regenerate_invite_link(current_setting('t.r1')::uuid)$$, 'P0001', 'not_room_owner',
  'a member who is not an owner cannot regenerate');
select set_config('request.jwt.claims', '{"sub": "49000000-0000-0000-0000-00000000000a", "role": "authenticated"}', true);
select set_config('t.r1new', public.regenerate_invite_link(current_setting('t.r1')::uuid), true);
select ok(current_setting('t.r1new') ~ '^[A-Za-z0-9_-]{43}$' and current_setting('t.r1new') <> current_setting('t.r1token')
  and current_setting('t.r1new') = (select invite_token from public.rooms where id = current_setting('t.r1')::uuid),
  'an owner gets a new token, stored in the room');
select set_config('request.jwt.claims', '{"sub": "49000000-0000-0000-0000-00000000000d", "role": "authenticated"}', true);
select throws_ok($$select * from public.get_invite_room_name(current_setting('t.r1token'))$$, 'P0001', 'invite_invalid',
  'the old token stops working at once: preview');
select throws_ok($$select public.join_room(current_setting('t.r1token'))$$, 'P0001', 'invite_invalid',
  'the old token stops working at once: join');

-- leave_room ---------------------------------------------------------------------------------------------------
select is(public.join_room(current_setting('t.r1new')), current_setting('t.r1')::uuid, 'D joins with the new token');
select is(public.leave_room(current_setting('t.r1')::uuid), 'left', 'D leaves: left');
select is((select count(*)::int from public.room_memberships
           where room_id = current_setting('t.r1')::uuid and user_id = '49000000-0000-0000-0000-00000000000d' and left_at is not null), 1,
  'D''s membership is closed (D is now a former member)');
select lives_ok($t$do $d$ begin for i in 1..10 loop perform public.create_room('D room ' || i, 5); end loop; end $d$$t$,
  'closed memberships do not count toward the 10-room limit: D creates 10 rooms');
select throws_ok($$select public.leave_room(current_setting('t.r1')::uuid)$$, 'P0001', 'not_room_member',
  'a former member cannot leave again');
select set_config('request.jwt.claims', '{"sub": "49000000-0000-0000-0000-00000000000c", "role": "authenticated"}', true);
select throws_ok($$select public.leave_room(current_setting('t.r1')::uuid)$$, 'P0001', 'not_room_member',
  'an outsider cannot leave a room');

select set_config('request.jwt.claims', '{"sub": "49000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select throws_ok($$select public.leave_room(current_setting('t.r1')::uuid, '49000000-0000-0000-0000-00000000000a')$$,
  'P0001', 'new_creator_invalid', 'only the creator-role holder names a successor');
select set_config('request.jwt.claims', '{"sub": "49000000-0000-0000-0000-00000000000a", "role": "authenticated"}', true);
select throws_ok($$select public.leave_room(current_setting('t.r1')::uuid)$$, 'P0001', 'new_creator_required',
  'the creator-role holder cannot leave without a successor while others remain');
select throws_ok($$select public.leave_room(current_setting('t.r1')::uuid, '49000000-0000-0000-0000-00000000000a')$$,
  'P0001', 'new_creator_invalid', 'the successor cannot be the leaver');
select throws_ok($$select public.leave_room(current_setting('t.r1')::uuid, '49000000-0000-0000-0000-00000000000c')$$,
  'P0001', 'new_creator_invalid', 'the successor cannot be an outsider');
select throws_ok($$select public.leave_room(current_setting('t.r1')::uuid, '49000000-0000-0000-0000-00000000000d')$$,
  'P0001', 'new_creator_invalid', 'the successor cannot be a former member');
select is(public.leave_room(current_setting('t.r1')::uuid, '49000000-0000-0000-0000-00000000000b'), 'left',
  'the creator-role holder leaves naming B');

select lives_ok('set constraints all immediate', 'creator rule holds: after the creator left naming B');
set constraints all deferred;
select set_config('request.jwt.claims', '{"sub": "49000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select results_eq(
  $$select r.creator_id, m.role from public.rooms r join public.room_memberships m
      on m.room_id = r.id and m.user_id = r.creator_id and m.left_at is null
    where r.id = current_setting('t.r1')::uuid$$,
  $$values ('49000000-0000-0000-0000-00000000000b'::uuid, 'owner'::text)$$,
  'B now holds the creator role and is an owner (ADR-0014)');
select is((select count(*)::int from public.room_memberships where room_id = current_setting('t.r1')::uuid and left_at is null), 1,
  'B is the only open member');
insert into public.room_messages (room_id, body) values (current_setting('t.r1')::uuid, 'last words');
select throws_ok($$select public.leave_room(current_setting('t.r1')::uuid, '49000000-0000-0000-0000-00000000000a')$$,
  'P0001', 'new_creator_invalid', 'the last member names no successor');
select is(public.leave_room(current_setting('t.r1')::uuid), 'room_deleted', 'the last member leaves: room_deleted');

select lives_ok('set constraints all immediate', 'creator rule holds: after the last member deleted the room');
set constraints all deferred;
reset role;
select is((select count(*)::int from public.rooms where id = current_setting('t.r1')::uuid)
  + (select count(*)::int from public.room_memberships where room_id = current_setting('t.r1')::uuid)
  + (select count(*)::int from public.room_messages where room_id = current_setting('t.r1')::uuid), 0,
  'the room, its memberships (former members'' included) and its messages are gone');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "49000000-0000-0000-0000-00000000000c", "role": "authenticated"}', true);
select throws_ok($$select * from public.get_invite_room_name(current_setting('t.r1new'))$$, 'P0001', 'invite_invalid',
  'a deleted room''s token: the same invite_invalid');
select throws_ok($$select public.leave_room(current_setting('t.r1')::uuid)$$, 'P0001', 'not_room_member',
  'a deleted room: not_room_member');

-- R2: the creator leaves naming the member; then the last member deletes it.
select set_config('request.jwt.claims', '{"sub": "49000000-0000-0000-0000-00000000000a", "role": "authenticated"}', true);
select is(public.leave_room(current_setting('t.r2')::uuid, '49000000-0000-0000-0000-00000000000b'), 'left',
  'R2: the creator leaves naming B');
select set_config('request.jwt.claims', '{"sub": "49000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select is(public.leave_room(current_setting('t.r2')::uuid), 'room_deleted', 'R2: B, the last member, deletes it by leaving');

reset role;
select lives_ok('set constraints all immediate', 'the creator rule holds for every remaining room');

select * from finish();
rollback;

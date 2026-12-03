-- P3-03 role functions (task 052): set_owner_role, step_down, remove_member,
-- transfer_creator_role, set_member_limit, delete_room. Every cell of ADR-0014's permission
-- table for A (creator-role holder), O and O2 (owners), B (member), C (outsider), D (former
-- member). The creator rule of P3-01 stays deferred, as for the API, and is fired with
-- "set constraints all immediate" after the steps that move roles. Races are in
-- tests/integration/roomRoles.test.ts. Everything is rolled back.
begin;
select plan(83);

-- Attributes and grants ------------------------------------------------------------------------
select results_eq(
  $$select p.proname::text collate "default", p.prosecdef, array_to_string(p.proconfig, ',') collate "default",
      has_function_privilege('authenticated', p.oid, 'execute'),
      has_function_privilege('anon', p.oid, 'execute')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('set_owner_role', 'step_down', 'remove_member', 'transfer_creator_role', 'set_member_limit', 'delete_room')
    order by p.proname collate "C"$$,
  $$values ('delete_room'::text, true, 'search_path=""'::text, true, false),
           ('remove_member', true, 'search_path=""', true, false),
           ('set_member_limit', true, 'search_path=""', true, false),
           ('set_owner_role', true, 'search_path=""', true, false),
           ('step_down', true, 'search_path=""', true, false),
           ('transfer_creator_role', true, 'search_path=""', true, false)$$,
  'the six functions: security definer, empty search_path, authenticated only');
select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname in ('set_owner_role', 'step_down', 'remove_member', 'transfer_creator_role', 'set_member_limit', 'delete_room')
    and exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE')
$$, 'PUBLIC cannot execute them (F3)');
select is_empty($$
  select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private' and p.proname in ('open_role', 'lock_room_for_owner', 'lock_room_for_creator', 'check_target')
    and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
$$, 'the private helpers are not executable by authenticated or anon (F4)');

-- Fixture: through the functions ---------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('52000000-0000-0000-0000-00000000000a', 'p303a@example.com', '{"username": "p303_a"}'),
  ('52000000-0000-0000-0000-000000000001', 'p303o@example.com', '{"username": "p303_o"}'),
  ('52000000-0000-0000-0000-000000000002', 'p303o2@example.com', '{"username": "p303_o2"}'),
  ('52000000-0000-0000-0000-00000000000b', 'p303b@example.com', '{"username": "p303_b"}'),
  ('52000000-0000-0000-0000-00000000000c', 'p303c@example.com', '{"username": "p303_c"}'),
  ('52000000-0000-0000-0000-00000000000d', 'p303d@example.com', '{"username": "p303_d"}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000a", "role": "authenticated"}', true);
select set_config('t.r', public.create_room('Roles', 10)::text, true);
select set_config('t.token', (select invite_token from public.rooms where id = current_setting('t.r')::uuid), true);
select public.start_session('free', null, null);
insert into public.room_messages (room_id, body) values (current_setting('t.r')::uuid, 'hello');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select public.join_room(current_setting('t.token'));
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-000000000002", "role": "authenticated"}', true);
select public.join_room(current_setting('t.token'));
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select public.join_room(current_setting('t.token'));
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000d", "role": "authenticated"}', true);
select public.join_room(current_setting('t.token'));
select public.leave_room(current_setting('t.r')::uuid);
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000a", "role": "authenticated"}', true);
select public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-000000000001', true);
select public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-000000000002', true);
select results_eq(
  $$select m.user_id, m.role from public.room_memberships m
    where m.room_id = current_setting('t.r')::uuid and m.left_at is null order by m.user_id$$,
  $$values ('52000000-0000-0000-0000-000000000001'::uuid, 'owner'::text),
           ('52000000-0000-0000-0000-000000000002', 'owner'),
           ('52000000-0000-0000-0000-00000000000a', 'owner'),
           ('52000000-0000-0000-0000-00000000000b', 'member')$$,
  'fixture: A creator and owner, O and O2 owners, B member (D left)');

-- Not signed in -----------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
select throws_ok($$select public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000b', true)$$,
  'P0001', 'not_signed_in', 'set_owner_role needs a signed-in user');
select throws_ok($$select public.remove_member(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000b')$$,
  'P0001', 'not_signed_in', 'remove_member needs a signed-in user');
select throws_ok($$select public.delete_room(current_setting('t.r')::uuid)$$, 'P0001', 'not_signed_in',
  'delete_room needs a signed-in user');

-- set_owner_role -------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select throws_ok($$select public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-000000000001', false)$$,
  'P0001', 'not_room_owner', 'a member cannot change roles');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000c", "role": "authenticated"}', true);
select throws_ok($$select public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000b', true)$$,
  'P0001', 'not_room_member', 'an outsider cannot change roles');
select throws_ok($$select public.set_owner_role(gen_random_uuid(), '52000000-0000-0000-0000-00000000000b', true)$$,
  'P0001', 'not_room_member', 'a room that does not exist: the same not_room_member');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000d", "role": "authenticated"}', true);
select throws_ok($$select public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000b', true)$$,
  'P0001', 'not_room_member', 'a former member cannot change roles');

select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select throws_ok($$select public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000b', null)$$,
  'P0001', 'invalid_role', 'a missing role is refused');
select is(public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000b', true), 'owner',
  'an owner makes a member an owner');
select is(public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000b', true), 'owner',
  'the same role again is no error (Q3)');
select is((select count(*)::int from public.room_memberships
           where room_id = current_setting('t.r')::uuid and user_id = '52000000-0000-0000-0000-00000000000b'), 1,
  'and changes no row count');
select is(public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000b', false), 'member',
  'an owner takes the role away again');
select is((select role from public.room_memberships
           where room_id = current_setting('t.r')::uuid and user_id = '52000000-0000-0000-0000-00000000000b' and left_at is null), 'member',
  'B is a member again');
select is(public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-000000000002', false), 'member',
  'an owner can demote another owner (ADR-0014, note 2)');
select is(public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-000000000002', true), 'owner',
  'and make them an owner again');
select throws_ok($$select public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000a', false)$$,
  'P0001', 'creator_protected', 'nobody can demote the creator-role holder');
select is(public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000a', true), 'owner',
  'making the holder an owner (already one) is no error');
select throws_ok($$select public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-000000000001', false)$$,
  'P0001', 'target_is_self', 'an owner cannot target themselves (step_down exists, Q2)');
select throws_ok($$select public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000c', true)$$,
  'P0001', 'member_not_found', 'an outsider cannot be made an owner');
select throws_ok($$select public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000d', true)$$,
  'P0001', 'member_not_found', 'a former member cannot be made an owner');
select throws_ok($$select public.set_owner_role(current_setting('t.r')::uuid, null, true)$$,
  'P0001', 'member_not_found', 'a missing target: member_not_found');

-- step_down ---------------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select throws_ok($$select public.step_down(current_setting('t.r')::uuid)$$, 'P0001', 'not_room_owner', 'a member cannot step down');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000c", "role": "authenticated"}', true);
select throws_ok($$select public.step_down(current_setting('t.r')::uuid)$$, 'P0001', 'not_room_member', 'an outsider cannot step down');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000a", "role": "authenticated"}', true);
select throws_ok($$select public.step_down(current_setting('t.r')::uuid)$$, 'P0001', 'creator_must_hand_over',
  'the creator-role holder cannot step down (ADR-0014, note 3)');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-000000000002", "role": "authenticated"}', true);
select lives_ok($$select public.step_down(current_setting('t.r')::uuid)$$, 'an owner steps down');
select is((select role from public.room_memberships
           where room_id = current_setting('t.r')::uuid and user_id = '52000000-0000-0000-0000-000000000002' and left_at is null), 'member',
  'O2 is a member now');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-000000000002', true);

-- remove_member ------------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select throws_ok($$select public.remove_member(current_setting('t.r')::uuid, '52000000-0000-0000-0000-000000000001')$$,
  'P0001', 'not_room_owner', 'a member cannot remove anyone');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000c", "role": "authenticated"}', true);
select throws_ok($$select public.remove_member(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000b')$$,
  'P0001', 'not_room_member', 'an outsider cannot remove anyone');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-000000000002", "role": "authenticated"}', true);
select is((select count(*)::int from public.sessions where user_id = '52000000-0000-0000-0000-00000000000a'), 1,
  'before removal, O2 reads A''s running session');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select throws_ok($$select public.remove_member(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000a')$$,
  'P0001', 'creator_protected', 'nobody can remove the creator-role holder');
select throws_ok($$select public.remove_member(current_setting('t.r')::uuid, '52000000-0000-0000-0000-000000000001')$$,
  'P0001', 'target_is_self', 'an owner cannot remove themselves (leave_room exists)');
select throws_ok($$select public.remove_member(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000c')$$,
  'P0001', 'member_not_found', 'an outsider cannot be removed');
select throws_ok($$select public.remove_member(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000d')$$,
  'P0001', 'member_not_found', 'a former member cannot be removed again');
select lives_ok($$select public.remove_member(current_setting('t.r')::uuid, '52000000-0000-0000-0000-000000000002')$$,
  'an owner removes another owner (ADR-0014, note 2)');
select is((select count(*)::int from public.room_memberships
           where room_id = current_setting('t.r')::uuid and user_id = '52000000-0000-0000-0000-000000000002' and left_at is null), 0,
  'O2''s membership is closed');
select set_config('t.token2', (select invite_token from public.rooms where id = current_setting('t.r')::uuid), true);
select ok(current_setting('t.token2') <> current_setting('t.token') and current_setting('t.token2') ~ '^[A-Za-z0-9_-]{43}$',
  'removal regenerates the invite link (Q1 (a))');

-- The removed member at once ----------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-000000000002", "role": "authenticated"}', true);
select is(array[(select count(*)::int from public.rooms),
                (select count(*)::int from public.room_messages),
                (select count(*)::int from public.profiles where user_id <> '52000000-0000-0000-0000-000000000002'),
                (select count(*)::int from public.sessions where user_id <> '52000000-0000-0000-0000-000000000002')],
  array[0, 0, 0, 0], 'the removed member at once reads no room, message, roommate profile or running session');
select is((select array_agg(left_at is not null) from public.room_memberships), array[true],
  'but reads own closed membership row (K6)');
select throws_ok($$insert into public.room_messages (room_id, body) values (current_setting('t.r')::uuid, 'still here?')$$,
  '42501', null, 'and cannot write in the chat');
select throws_ok($$select public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000b', true)$$,
  'P0001', 'not_room_member', 'nor use owner actions');
select throws_ok($$select public.join_room(current_setting('t.token'))$$, 'P0001', 'invite_invalid',
  'the old link no longer works for the removed member');
select is(public.join_room(current_setting('t.token2')), current_setting('t.r')::uuid,
  'a new link shared again still works (accepted, SECURITY §2.2)');
select is((select role from public.room_memberships
           where room_id = current_setting('t.r')::uuid and user_id = '52000000-0000-0000-0000-000000000002' and left_at is null), 'member',
  'and the rejoined user is a plain member, not an owner');
select throws_ok($$select public.set_member_limit(current_setting('t.r')::uuid, 10)$$, 'P0001', 'not_room_owner',
  'a former owner who rejoined has no owner rights from the closed row');
select is(public.leave_room(current_setting('t.r')::uuid), 'left', 'O2 leaves again');

-- transfer_creator_role ----------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select throws_ok($$select public.transfer_creator_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000b')$$,
  'P0001', 'not_room_creator', 'an owner cannot hand over the creator role');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select throws_ok($$select public.transfer_creator_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000b')$$,
  'P0001', 'not_room_creator', 'a member cannot take the creator role');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000c", "role": "authenticated"}', true);
select throws_ok($$select public.transfer_creator_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000c')$$,
  'P0001', 'not_room_member', 'an outsider cannot take the creator role');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000a", "role": "authenticated"}', true);
select throws_ok($$select public.transfer_creator_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000a')$$,
  'P0001', 'target_is_self', 'the holder cannot hand the role to themselves');
select throws_ok($$select public.transfer_creator_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000c')$$,
  'P0001', 'member_not_found', 'the role cannot go to an outsider');
select throws_ok($$select public.transfer_creator_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-000000000002')$$,
  'P0001', 'member_not_found', 'the role cannot go to a former member');
select lives_ok($$select public.transfer_creator_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000b')$$,
  'the holder hands the role to B, a plain member');
select lives_ok('set constraints all immediate', 'the creator rule holds after the hand-over');
set constraints all deferred;
select results_eq(
  $$select r.creator_id, (select array_agg(m.user_id::text || ':' || m.role order by m.user_id)
      from public.room_memberships m where m.room_id = r.id and m.left_at is null)
    from public.rooms r where r.id = current_setting('t.r')::uuid$$,
  $$values ('52000000-0000-0000-0000-00000000000b'::uuid,
            array['52000000-0000-0000-0000-000000000001:owner', '52000000-0000-0000-0000-00000000000a:owner',
                  '52000000-0000-0000-0000-00000000000b:owner'])$$,
  'B holds the role and became an owner; A stays an owner (ADR-0014)');
select is(public.regenerate_invite_link(current_setting('t.r')::uuid) ~ '^[A-Za-z0-9_-]{43}$', true,
  'A, still an owner, keeps owner actions after the hand-over');
select set_config('t.token2', (select invite_token from public.rooms where id = current_setting('t.r')::uuid), true);
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select throws_ok($$select public.remove_member(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000b')$$,
  'P0001', 'creator_protected', 'the protection moved to B');
select is(public.set_owner_role(current_setting('t.r')::uuid, '52000000-0000-0000-0000-00000000000a', false), 'member',
  'and A, no longer the holder, can be demoted by an owner');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select throws_ok($$select public.step_down(current_setting('t.r')::uuid)$$, 'P0001', 'creator_must_hand_over',
  'the new holder cannot step down either');

-- set_member_limit (members now: A, O, B) ---------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000c", "role": "authenticated"}', true);
select throws_ok($$select public.set_member_limit(current_setting('t.r')::uuid, 0)$$, 'P0001', 'invalid_member_limit',
  'an out-of-range limit is refused before any membership check');
select throws_ok($$select public.set_member_limit(current_setting('t.r')::uuid, 5)$$, 'P0001', 'not_room_member',
  'an outsider cannot change the limit');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000a", "role": "authenticated"}', true);
select throws_ok($$select public.set_member_limit(current_setting('t.r')::uuid, 5)$$, 'P0001', 'not_room_owner',
  'a member cannot change the limit');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select throws_ok($$select public.set_member_limit(current_setting('t.r')::uuid, 21)$$, 'P0001', 'invalid_member_limit', 'limit 21 is refused');
select throws_ok($$select public.set_member_limit(current_setting('t.r')::uuid, null)$$, 'P0001', 'invalid_member_limit', 'a missing limit is refused');
select throws_ok($$select public.set_member_limit(current_setting('t.r')::uuid, 2)$$, 'P0001', 'member_limit_below_count',
  'the limit cannot go below the member count (K2, ADR-0038)');
select is(public.set_member_limit(current_setting('t.r')::uuid, 3), 3, 'the limit can equal the member count (Q6)');
select is((select member_limit from public.rooms where id = current_setting('t.r')::uuid), 3, 'and is stored');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000c", "role": "authenticated"}', true);
select throws_ok($$select public.join_room(current_setting('t.token2'))$$, 'P0001', 'room_full', 'the room is full at the new limit');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select is(public.set_member_limit(current_setting('t.r')::uuid, 20), 20, 'the holder, an owner, sets 20');
select is(public.set_member_limit(current_setting('t.r')::uuid, 3), 3, 'and back to 3');

-- delete_room -----------------------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select throws_ok($$select public.delete_room(current_setting('t.r')::uuid)$$, 'P0001', 'not_room_creator', 'an owner cannot delete the room');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000a", "role": "authenticated"}', true);
select throws_ok($$select public.delete_room(current_setting('t.r')::uuid)$$, 'P0001', 'not_room_creator',
  'the former holder cannot delete the room');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000c", "role": "authenticated"}', true);
select throws_ok($$select public.delete_room(current_setting('t.r')::uuid)$$, 'P0001', 'not_room_member', 'an outsider cannot delete the room');
select throws_ok($$select public.delete_room(gen_random_uuid())$$, 'P0001', 'not_room_member',
  'a room that does not exist: the same not_room_member');
select set_config('request.jwt.claims', '{"sub": "52000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select lives_ok($$select public.delete_room(current_setting('t.r')::uuid)$$, 'the holder deletes the room, with others still in it');
select throws_ok($$select public.delete_room(current_setting('t.r')::uuid)$$, 'P0001', 'not_room_member', 'a deleted room: not_room_member');
select throws_ok($$select * from public.get_invite_room_name(current_setting('t.token2'))$$, 'P0001', 'invite_invalid',
  'its link: invite_invalid');

reset role;
select is((select count(*)::int from public.rooms where id = current_setting('t.r')::uuid)
  + (select count(*)::int from public.room_memberships where room_id = current_setting('t.r')::uuid)
  + (select count(*)::int from public.room_messages where room_id = current_setting('t.r')::uuid), 0,
  'the room, all its memberships and its chat are gone');
select is((select count(*)::int from public.sessions where user_id = '52000000-0000-0000-0000-00000000000a'), 1,
  'sessions are personal and stay (ADR-0003)');
select lives_ok('set constraints all immediate', 'the creator rule holds at the end');

select * from finish();
rollback;

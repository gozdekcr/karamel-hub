-- P3-08 Room settings (task 058; ADR-0041): rename_room (owners, 1–50 characters after
-- trimming) and the 1-minute read window on closed memberships. Users: A the creator-role
-- holder, O an owner, B a member, D a member who is removed, C an outsider. Everything is
-- rolled back.
begin;
select plan(22);

-- Attributes and grants ------------------------------------------------------------------------
select results_eq(
  $$select p.prosecdef, array_to_string(p.proconfig, ',') collate "default",
      has_function_privilege('authenticated', p.oid, 'execute'),
      has_function_privilege('anon', p.oid, 'execute')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'rename_room'$$,
  $$values (true, 'search_path=""'::text, true, false)$$,
  'rename_room: security definer, empty search_path, authenticated only');
select is_empty($$
  select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'rename_room'
    and exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE')
$$, 'PUBLIC cannot execute rename_room (F3)');

-- Fixture: through the functions ---------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('58000000-0000-0000-0000-00000000000a', 'p308a@example.com', '{"username": "p308_a"}'),
  ('58000000-0000-0000-0000-000000000001', 'p308o@example.com', '{"username": "p308_o"}'),
  ('58000000-0000-0000-0000-00000000000b', 'p308b@example.com', '{"username": "p308_b"}'),
  ('58000000-0000-0000-0000-00000000000c', 'p308c@example.com', '{"username": "p308_c"}'),
  ('58000000-0000-0000-0000-00000000000d', 'p308d@example.com', '{"username": "p308_d"}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "58000000-0000-0000-0000-00000000000a", "role": "authenticated"}', true);
select set_config('t.r', public.create_room('Settings', 10)::text, true);
select set_config('t.token', (select invite_token from public.rooms where id = current_setting('t.r')::uuid), true);
select set_config('request.jwt.claims', '{"sub": "58000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select public.join_room(current_setting('t.token'));
select set_config('request.jwt.claims', '{"sub": "58000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select public.join_room(current_setting('t.token'));
select set_config('request.jwt.claims', '{"sub": "58000000-0000-0000-0000-00000000000d", "role": "authenticated"}', true);
select public.join_room(current_setting('t.token'));
select set_config('request.jwt.claims', '{"sub": "58000000-0000-0000-0000-00000000000a", "role": "authenticated"}', true);
select public.set_owner_role(current_setting('t.r')::uuid, '58000000-0000-0000-0000-000000000001', true);

-- rename_room --------------------------------------------------------------------------------------
select is(public.rename_room(current_setting('t.r')::uuid, '  Night Owls  '), 'Night Owls',
  'the creator-role holder renames; the name is trimmed and returned');
select is((select name from public.rooms where id = current_setting('t.r')::uuid), 'Night Owls',
  'the trimmed name is stored');
select throws_ok($$select public.rename_room(current_setting('t.r')::uuid, '')$$, 'P0001',
  'invalid_room_name', 'an empty name is refused');
select throws_ok($$select public.rename_room(current_setting('t.r')::uuid, '   ')$$, 'P0001',
  'invalid_room_name', 'a name of spaces only is refused');
select throws_ok($$select public.rename_room(current_setting('t.r')::uuid, null)$$, 'P0001',
  'invalid_room_name', 'a null name is refused');
select throws_ok($$select public.rename_room(current_setting('t.r')::uuid, repeat('x', 51))$$, 'P0001',
  'invalid_room_name', '51 characters are refused');
select is(public.rename_room(current_setting('t.r')::uuid, repeat('ö', 50)), repeat('ö', 50),
  '50 characters are accepted (characters, not bytes)');
select throws_ok($$select public.rename_room('58000000-0000-0000-0001-00000000ffff', 'Ghost')$$, 'P0001',
  'not_room_member', 'a room that does not exist: not_room_member');

select set_config('request.jwt.claims', '{"sub": "58000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select is(public.rename_room(current_setting('t.r')::uuid, 'Owl Room'), 'Owl Room', 'an owner renames');

select set_config('request.jwt.claims', '{"sub": "58000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select throws_ok($$select public.rename_room(current_setting('t.r')::uuid, 'Mine')$$, 'P0001',
  'not_room_owner', 'a member cannot rename');

select set_config('request.jwt.claims', '{"sub": "58000000-0000-0000-0000-00000000000c", "role": "authenticated"}', true);
select throws_ok($$select public.rename_room(current_setting('t.r')::uuid, 'Mine')$$, 'P0001',
  'not_room_member', 'an outsider cannot rename');

-- The 1-minute window on closed memberships --------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "58000000-0000-0000-0000-00000000000a", "role": "authenticated"}', true);
select public.remove_member(current_setting('t.r')::uuid, '58000000-0000-0000-0000-00000000000d');

select is((select count(*)::int from public.room_memberships
           where user_id = '58000000-0000-0000-0000-00000000000d' and left_at is not null), 1,
  'A reads the removed member''s closed row right after the removal');
select set_config('request.jwt.claims', '{"sub": "58000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select is((select count(*)::int from public.room_memberships
           where user_id = '58000000-0000-0000-0000-00000000000d' and left_at is not null), 1,
  'B, a member, reads it too');
select set_config('request.jwt.claims', '{"sub": "58000000-0000-0000-0000-00000000000c", "role": "authenticated"}', true);
select is((select count(*)::int from public.room_memberships), 0, 'C, an outsider, reads no membership');
select set_config('request.jwt.claims', '{"sub": "58000000-0000-0000-0000-00000000000d", "role": "authenticated"}', true);
select is((select array_agg(user_id) from public.room_memberships),
  array['58000000-0000-0000-0000-00000000000d']::uuid[],
  'D, removed, reads only own row (no window for a former member)');

-- now() is the transaction's start, so the row is moved back to test the edge.
reset role;
update public.room_memberships set joined_at = now() - interval '1 hour', left_at = now() - interval '59 seconds'
where user_id = '58000000-0000-0000-0000-00000000000d';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "58000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select is((select count(*)::int from public.room_memberships
           where user_id = '58000000-0000-0000-0000-00000000000d'), 1, 'closed 59 s ago: still readable');
reset role;
update public.room_memberships set left_at = now() - interval '60 seconds'
where user_id = '58000000-0000-0000-0000-00000000000d';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "58000000-0000-0000-0000-00000000000b", "role": "authenticated"}', true);
select is((select count(*)::int from public.room_memberships
           where user_id = '58000000-0000-0000-0000-00000000000d'), 0, 'closed 60 s ago: no longer readable');

-- Leaving: the same window.
select public.leave_room(current_setting('t.r')::uuid);
select is((select array_agg(user_id) from public.room_memberships),
  array['58000000-0000-0000-0000-00000000000b']::uuid[], 'B, after leaving, reads only own row');
select set_config('request.jwt.claims', '{"sub": "58000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select is((select count(*)::int from public.room_memberships
           where user_id = '58000000-0000-0000-0000-00000000000b' and left_at is not null), 1,
  'O reads the row of B, who just left');
select is((select count(*)::int from public.room_memberships where left_at is null), 2,
  'O reads the two open rows (A and O)');

select * from finish();
rollback;

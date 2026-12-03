-- P3-02 Room and invite functions (task 050; DATABASE.md §5.5; ADR-0012, ADR-0014, ADR-0023,
-- ADR-0026, ADR-0027, ADR-0038; plan in task 050, P1–P7 accepted in 050-v2):
-- create_room, get_invite_room_name, join_room, regenerate_invite_link, leave_room. No reward
-- check (K10). The role functions follow in P3-03.
--
-- Locks (task 050, P4): the caller's profiles row (`for update`) for the per-user room limit,
-- and the rooms row (`for update`) for everything about one room. Always user before room, so
-- two functions never wait on each other in a cycle; P3-03 keeps the same order.
--
-- The creator check of P3-01 is deferred to commit: create_room inserts the room before its
-- first membership, and leave_room moves the role in several statements. In "immediate" mode
-- those steps would fail in between; the API has no way to change the mode.
--
-- Invite tokens never leak whether a room exists (F7; task 050-v2): a malformed, unknown,
-- regenerated or deleted room's token gives the same `invite_invalid`, from the same code
-- path, before any other check.

-- Helpers (not executable by anyone but the owner) -----------------------------------------------

-- 32 random bytes, base64url without padding: 43 characters, 256 bits (ADR-0027). The
-- format matches the rooms_invite_token_format check of P3-01.
create function private.new_invite_token()
returns text
language sql
volatile
set search_path = ''
as $$
  select translate(rtrim(encode(extensions.gen_random_bytes(32), 'base64'), '='), '+/', '-_');
$$;

-- The per-user lock (K3): serializes everything that adds a membership for this user.
create function private.lock_user(p_user uuid)
returns void
language sql
set search_path = ''
as $$
  select 1 from public.profiles p where p.user_id = p_user for update;
$$;

create function private.open_membership_count(p_user uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::integer from public.room_memberships m
  where m.user_id = p_user and m.left_at is null;
$$;

create function private.is_open_member(p_room uuid, p_user uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.room_memberships m
    where m.room_id = p_room and m.user_id = p_user and m.left_at is null
  );
$$;

-- The room of an invite token, optionally locked. Every way a token can be wrong ends in the
-- same error. With the lock, a regeneration or deletion that commits while waiting makes the
-- re-checked row not match (READ COMMITTED re-evaluates the WHERE on the new row version).
create function private.room_by_token(p_token text, p_lock boolean)
returns public.rooms
language plpgsql
set search_path = ''
as $$
declare
  v_room public.rooms;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    perform private.raise_api_error('invite_invalid');
  end if;
  if p_lock then
    select * into v_room from public.rooms r where r.invite_token = p_token for update;
  else
    select * into v_room from public.rooms r where r.invite_token = p_token;
  end if;
  if not found then
    perform private.raise_api_error('invite_invalid');
  end if;
  return v_room;
end;
$$;

-- The room locked, for one of its open members; otherwise `not_room_member`, the same for a
-- room that does not exist (no existence leak).
create function private.lock_room_for_member(p_room uuid, p_user uuid)
returns public.rooms
language plpgsql
set search_path = ''
as $$
declare
  v_room public.rooms;
begin
  select * into v_room from public.rooms r where r.id = p_room for update;
  if not found or not private.is_open_member(p_room, p_user) then
    perform private.raise_api_error('not_room_member');
  end if;
  return v_room;
end;
$$;

-- Leaving, shared with delete_account later (ADR-0026, which chooses the successor itself).
-- The last member's leave deletes the room (ADR-0014); the creator-role holder hands the role
-- to an open member first, who becomes an owner. The deferred creator check of P3-01 runs at
-- commit.
create function private.leave_room_as(p_user uuid, p_room uuid, p_new_creator uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_room public.rooms;
  v_others integer;
begin
  v_room := private.lock_room_for_member(p_room, p_user);

  select count(*)::integer into v_others from public.room_memberships m
  where m.room_id = p_room and m.user_id <> p_user and m.left_at is null;

  if v_others = 0 then
    if p_new_creator is not null then
      perform private.raise_api_error('new_creator_invalid');
    end if;
    delete from public.rooms r where r.id = p_room;
    return 'room_deleted';
  end if;

  if v_room.creator_id = p_user then
    if p_new_creator is null then
      perform private.raise_api_error('new_creator_required');
    end if;
    if p_new_creator = p_user or not private.is_open_member(p_room, p_new_creator) then
      perform private.raise_api_error('new_creator_invalid');
    end if;
    update public.room_memberships m set role = 'owner'
    where m.room_id = p_room and m.user_id = p_new_creator and m.left_at is null;
    update public.rooms r set creator_id = p_new_creator where r.id = p_room;
  elsif p_new_creator is not null then
    -- Only the creator-role holder names a successor.
    perform private.raise_api_error('new_creator_invalid');
  end if;

  update public.room_memberships m set left_at = now()
  where m.room_id = p_room and m.user_id = p_user and m.left_at is null;
  return 'left';
end;
$$;

-- API functions -----------------------------------------------------------------------------------

create function public.create_room(p_name text, p_member_limit integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_name text := btrim(p_name);
  v_room uuid;
begin
  if v_name is null or char_length(v_name) not between 1 and 50 then
    perform private.raise_api_error('invalid_room_name');
  end if;
  if p_member_limit is null or p_member_limit not between 1 and 20 then
    perform private.raise_api_error('invalid_member_limit');
  end if;
  perform private.lock_user(v_user);
  if private.open_membership_count(v_user) >= 10 then
    perform private.raise_api_error('room_limit_reached');
  end if;

  insert into public.rooms (name, member_limit, creator_id, invite_token)
  values (v_name, p_member_limit, v_user, private.new_invite_token())
  returning id into v_room;
  insert into public.room_memberships (room_id, user_id, role) values (v_room, v_user, 'owner');
  return v_room;
end;
$$;

comment on function public.create_room(text, integer) is
  'Creates a room with the caller as creator-role holder and owner (ADR-0014, ADR-0038).';

-- Only the name for a stranger (046 visibility table, row R1); the room id only for a caller
-- who is already a member, so the invite page can go straight to the room (task 050, P2).
create function public.get_invite_room_name(p_token text)
returns table (name text, room_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_room public.rooms;
begin
  v_room := private.room_by_token(p_token, false);
  return query select v_room.name,
    case when private.is_open_member(v_room.id, v_user) then v_room.id end;
end;
$$;

comment on function public.get_invite_room_name(text) is
  'Invite preview: the room name for a valid token; the room id only for a current member (F7).';

create function public.join_room(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_room public.rooms;
begin
  -- A malformed token is refused before any lock.
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    perform private.raise_api_error('invite_invalid');
  end if;
  perform private.lock_user(v_user);
  v_room := private.room_by_token(p_token, true);

  -- Already a member: the room, no error and no new row (task 050, P3).
  if private.is_open_member(v_room.id, v_user) then
    return v_room.id;
  end if;
  -- The room's limit before the user's (task 050, P6).
  if (select count(*) from public.room_memberships m
      where m.room_id = v_room.id and m.left_at is null) >= v_room.member_limit then
    perform private.raise_api_error('room_full');
  end if;
  if private.open_membership_count(v_user) >= 10 then
    perform private.raise_api_error('room_limit_reached');
  end if;

  insert into public.room_memberships (room_id, user_id, role) values (v_room.id, v_user, 'member');
  return v_room.id;
end;
$$;

comment on function public.join_room(text) is
  'Joins a room by invite token under the user and room locks (ADR-0012, ADR-0038, F5, F7).';

create function public.regenerate_invite_link(p_room_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_token text;
begin
  perform private.lock_room_for_member(p_room_id, v_user);
  if not exists (
    select 1 from public.room_memberships m
    where m.room_id = p_room_id and m.user_id = v_user and m.left_at is null and m.role = 'owner'
  ) then
    perform private.raise_api_error('not_room_owner');
  end if;
  -- One update: the old token stops matching at once (U3); it is kept nowhere.
  update public.rooms r set invite_token = private.new_invite_token()
  where r.id = p_room_id
  returning r.invite_token into v_token;
  return v_token;
end;
$$;

comment on function public.regenerate_invite_link(uuid) is
  'Owners replace the invite token; the old link stops working at once (ADR-0014, U3).';

create function public.leave_room(p_room_id uuid, p_new_creator_id uuid default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  return private.leave_room_as(private.require_user(), p_room_id, p_new_creator_id);
end;
$$;

comment on function public.leave_room(uuid, uuid) is
  'Leaves a room: ''left'', or ''room_deleted'' for the last member (ADR-0014, task 050, P7).';

-- Grants ---------------------------------------------------------------------------------------------

revoke all on function private.new_invite_token() from public, anon, authenticated;
revoke all on function private.lock_user(uuid) from public, anon, authenticated;
revoke all on function private.open_membership_count(uuid) from public, anon, authenticated;
revoke all on function private.is_open_member(uuid, uuid) from public, anon, authenticated;
revoke all on function private.room_by_token(text, boolean) from public, anon, authenticated;
revoke all on function private.lock_room_for_member(uuid, uuid) from public, anon, authenticated;
revoke all on function private.leave_room_as(uuid, uuid, uuid) from public, anon, authenticated;

revoke all on function public.create_room(text, integer) from public, anon;
revoke all on function public.get_invite_room_name(text) from public, anon;
revoke all on function public.join_room(text) from public, anon;
revoke all on function public.regenerate_invite_link(uuid) from public, anon;
revoke all on function public.leave_room(uuid, uuid) from public, anon;
grant execute on function public.create_room(text, integer) to authenticated;
grant execute on function public.get_invite_room_name(text) to authenticated;
grant execute on function public.join_room(text) to authenticated;
grant execute on function public.regenerate_invite_link(uuid) to authenticated;
grant execute on function public.leave_room(uuid, uuid) to authenticated;

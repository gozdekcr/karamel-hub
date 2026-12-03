-- P3-03 Role functions (task 052; DATABASE.md §5.5; ADR-0012, ADR-0014, ADR-0038; plan in task
-- 052, Q1–Q7 accepted in 052-v2): set_owner_role, step_down, remove_member,
-- transfer_creator_role, set_member_limit, delete_room. leave_room came in P3-02.
--
-- Every function takes the room lock first (private.lock_room_for_member, P3-02): none adds a
-- membership, so no user lock is needed and the order user → room still holds. A room that
-- does not exist and a room the caller is not in give the same not_room_member.
--
-- The creator-role holder is protected (creator_protected) and only leaves the role by
-- handing it over; the deferred creator check of P3-01 is the safety net at commit.
--
-- remove_member also regenerates the invite link (task 052-v2, Q1 (a); ADR-0014 "removal must
-- prevent rejoining with an old link"): the removed user's copy stops working at once.

-- Helpers ------------------------------------------------------------------------------------------

-- The open role of a user in a room, or null.
create function private.open_role(p_room uuid, p_user uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select m.role from public.room_memberships m
  where m.room_id = p_room and m.user_id = p_user and m.left_at is null;
$$;

-- The room locked for one of its owners; not_room_member, then not_room_owner.
create function private.lock_room_for_owner(p_room uuid, p_user uuid)
returns public.rooms
language plpgsql
set search_path = ''
as $$
declare
  v_room public.rooms;
begin
  v_room := private.lock_room_for_member(p_room, p_user);
  if private.open_role(p_room, p_user) is distinct from 'owner' then
    perform private.raise_api_error('not_room_owner');
  end if;
  return v_room;
end;
$$;

-- The room locked for its creator-role holder; not_room_member, then not_room_creator.
create function private.lock_room_for_creator(p_room uuid, p_user uuid)
returns public.rooms
language plpgsql
set search_path = ''
as $$
declare
  v_room public.rooms;
begin
  v_room := private.lock_room_for_member(p_room, p_user);
  if v_room.creator_id <> p_user then
    perform private.raise_api_error('not_room_creator');
  end if;
  return v_room;
end;
$$;

-- The target of an owner action: not the caller, an open member, never the creator-role holder
-- when it would be removed or demoted.
create function private.check_target(p_room public.rooms, p_caller uuid, p_target uuid, p_protect_creator boolean)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_target = p_caller then
    perform private.raise_api_error('target_is_self');
  end if;
  if p_target is null or not private.is_open_member(p_room.id, p_target) then
    perform private.raise_api_error('member_not_found');
  end if;
  if p_protect_creator and p_target = p_room.creator_id then
    perform private.raise_api_error('creator_protected');
  end if;
end;
$$;

-- API functions -----------------------------------------------------------------------------------

-- Make a member an owner, or take the role away (never from the creator-role holder). The same
-- role again is no error (Q3). Returns the target's role.
create function public.set_owner_role(p_room_id uuid, p_user_id uuid, p_is_owner boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_room public.rooms;
  v_role text := case when p_is_owner then 'owner' else 'member' end;
begin
  -- Input first, before any lock (as create_room and set_member_limit).
  if p_is_owner is null then
    perform private.raise_api_error('invalid_role');
  end if;
  v_room := private.lock_room_for_owner(p_room_id, v_user);
  perform private.check_target(v_room, v_user, p_user_id, not p_is_owner);
  update public.room_memberships m set role = v_role
  where m.room_id = p_room_id and m.user_id = p_user_id and m.left_at is null and m.role <> v_role;
  return v_role;
end;
$$;

comment on function public.set_owner_role(uuid, uuid, boolean) is
  'Owners make members owners or take the role away; never from the creator-role holder (ADR-0014).';

create function public.step_down(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_room public.rooms;
begin
  v_room := private.lock_room_for_owner(p_room_id, v_user);
  if v_room.creator_id = v_user then
    perform private.raise_api_error('creator_must_hand_over');
  end if;
  update public.room_memberships m set role = 'member'
  where m.room_id = p_room_id and m.user_id = v_user and m.left_at is null;
end;
$$;

comment on function public.step_down(uuid) is
  'An owner becomes a member; the creator-role holder hands the role over first (ADR-0014, note 3).';

create function public.remove_member(p_room_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_room public.rooms;
begin
  v_room := private.lock_room_for_owner(p_room_id, v_user);
  perform private.check_target(v_room, v_user, p_user_id, true);
  update public.room_memberships m set left_at = now()
  where m.room_id = p_room_id and m.user_id = p_user_id and m.left_at is null;
  -- Q1 (a): the removed user's copy of the link stops working (ADR-0014).
  update public.rooms r set invite_token = private.new_invite_token() where r.id = p_room_id;
end;
$$;

comment on function public.remove_member(uuid, uuid) is
  'Owners remove a member or another owner (never the creator-role holder); the invite link is regenerated (ADR-0014, task 052 Q1).';

create function public.transfer_creator_role(p_room_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_room public.rooms;
begin
  v_room := private.lock_room_for_creator(p_room_id, v_user);
  perform private.check_target(v_room, v_user, p_user_id, false);
  -- The receiver becomes an owner; the giver stays one (ADR-0014). The creator check runs at
  -- commit, after both statements.
  update public.room_memberships m set role = 'owner'
  where m.room_id = p_room_id and m.user_id = p_user_id and m.left_at is null;
  update public.rooms r set creator_id = p_user_id where r.id = p_room_id;
end;
$$;

comment on function public.transfer_creator_role(uuid, uuid) is
  'The creator-role holder hands the role to a current member, who becomes an owner (ADR-0014).';

create function public.set_member_limit(p_room_id uuid, p_member_limit integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  if p_member_limit is null or p_member_limit not between 1 and 20 then
    perform private.raise_api_error('invalid_member_limit');
  end if;
  perform private.lock_room_for_owner(p_room_id, v_user);
  -- Not below the current member count (K2, ADR-0038); equal is allowed (Q6). Under the room
  -- lock, so a join cannot slip in between (join_room locks the same row).
  if (select count(*) from public.room_memberships m
      where m.room_id = p_room_id and m.left_at is null) > p_member_limit then
    perform private.raise_api_error('member_limit_below_count');
  end if;
  update public.rooms r set member_limit = p_member_limit where r.id = p_room_id;
  return p_member_limit;
end;
$$;

comment on function public.set_member_limit(uuid, integer) is
  'Owners change the member limit: 1–20, never below the current member count (ADR-0038, K2).';

create function public.delete_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  perform private.lock_room_for_creator(p_room_id, v_user);
  -- Memberships and messages go by cascade; the creator check skips a deleted room. No
  -- confirmation, no notification (ADR-0014).
  delete from public.rooms r where r.id = p_room_id;
end;
$$;

comment on function public.delete_room(uuid) is
  'The creator-role holder deletes the room with its history and chat (ADR-0014).';

-- Grants ----------------------------------------------------------------------------------------------

revoke all on function private.open_role(uuid, uuid) from public, anon, authenticated;
revoke all on function private.lock_room_for_owner(uuid, uuid) from public, anon, authenticated;
revoke all on function private.lock_room_for_creator(uuid, uuid) from public, anon, authenticated;
revoke all on function private.check_target(public.rooms, uuid, uuid, boolean) from public, anon, authenticated;

revoke all on function public.set_owner_role(uuid, uuid, boolean) from public, anon;
revoke all on function public.step_down(uuid) from public, anon;
revoke all on function public.remove_member(uuid, uuid) from public, anon;
revoke all on function public.transfer_creator_role(uuid, uuid) from public, anon;
revoke all on function public.set_member_limit(uuid, integer) from public, anon;
revoke all on function public.delete_room(uuid) from public, anon;
grant execute on function public.set_owner_role(uuid, uuid, boolean) to authenticated;
grant execute on function public.step_down(uuid) to authenticated;
grant execute on function public.remove_member(uuid, uuid) to authenticated;
grant execute on function public.transfer_creator_role(uuid, uuid) to authenticated;
grant execute on function public.set_member_limit(uuid, integer) to authenticated;
grant execute on function public.delete_room(uuid) to authenticated;

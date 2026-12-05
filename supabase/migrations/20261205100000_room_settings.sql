-- P3-08 Room settings (task 058; ADR-0041, which supersedes ADR-0014; plan Q1–Q9 accepted in
-- 058-v2, ADR-0041 accepted in 058-v3):
-- 1. rename_room: any owner renames the room (Q1 (a)); 1–50 characters after trimming, the
--    same rule and error as create_room.
-- 2. The read policy on room_memberships keeps a closed row readable by the room's current
--    members for 1 minute after it closes (Q4 (a)), so Realtime delivers the UPDATE of a
--    removal or a leave to them (Postgres Changes checks RLS per event). The same window as
--    roommates' ended sessions (realtime migration, ADR-0039 note). Clients still read only
--    open rows: every membership query carries `left_at is null` (DATABASE.md Conventions).

-- 1. rename_room -----------------------------------------------------------------------------------

create function public.rename_room(p_room_id uuid, p_name text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_name text := btrim(p_name);
begin
  if v_name is null or char_length(v_name) not between 1 and 50 then
    perform private.raise_api_error('invalid_room_name');
  end if;
  perform private.lock_room_for_owner(p_room_id, v_user);
  update public.rooms r set name = v_name where r.id = p_room_id;
  return v_name;
end;
$$;

comment on function public.rename_room(uuid, text) is
  'Owners rename the room: 1–50 characters after trimming (ADR-0041, task 058).';

revoke all on function public.rename_room(uuid, text) from public, anon;
grant execute on function public.rename_room(uuid, text) to authenticated;

-- 2. Closed memberships readable for 1 minute -----------------------------------------------------

drop policy "room_memberships: self and members can read" on public.room_memberships;

create policy "room_memberships: self and members can read"
  on public.room_memberships for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      (left_at is null or left_at > now() - interval '1 minute')
      and private.is_room_member(room_id)
    )
  );

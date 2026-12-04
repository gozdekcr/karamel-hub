-- P3-04 Realtime (task 053; DATABASE.md §6; ADR-0006, ADR-0017, ADR-0039, ADR-0040; plan in
-- task 053, R1–R6 and experiments E1–E5 accepted in 053-v2 and 053-v3).
--
-- 1. Publication: exactly the four tables of DATABASE.md §6. heartbeats and session_details
--    are never published (ADR-0016, T4).
-- 2. sessions: the roommate policy also covers a session for 1 minute after it ends, so that
--    Realtime delivers the ending update (R1 (a); experiment E2; ADR-0039 item 7 note).
-- 3. realtime.messages policies (private channels only; public access is off, ADR-0017):
--    - room:<id>   Presence receive (select) and track (insert) for current members;
--    - user:<uid>  Broadcast receive (select) for its owner only, matched exactly (ADR-0040),
--                  needed by a channel that carries only Postgres Changes (experiment E4);
--    - no other insert: nobody can send Broadcast (T3).
--    Authorization is checked when a channel joins and cached until a new JWT is sent
--    (Supabase); a removed member's client refreshes its token (R5 (b), experiment E5).

-- 1. Publication --------------------------------------------------------------------------------

alter publication supabase_realtime add table
  public.sessions, public.session_pauses, public.room_messages, public.room_memberships;

-- 2. Roommates see the end of a session ------------------------------------------------------------

alter policy "sessions: roommates can read the active session" on public.sessions
  using (
    (ended_at is null or ended_at > now() - interval '1 minute')
    and private.shares_room_with(user_id)
  );

-- 3. realtime.messages ------------------------------------------------------------------------------

-- RLS helper (K15): is the channel topic 'room:<uuid>' of a room the caller is a current member
-- of? A malformed topic is false, never an error. Takes no user (the caller is auth.uid()).
create function private.is_room_topic_member()
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  v_topic text := realtime.topic();
begin
  if v_topic is null
     or v_topic !~ '^room:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return private.is_room_member(substring(v_topic from 6)::uuid);
end;
$$;

comment on function private.is_room_topic_member() is
  'RLS helper (K15, P3-04): is the Realtime topic room:<id> of a room the caller is a current member of?';

revoke all on function private.is_room_topic_member() from public, anon;
grant execute on function private.is_room_topic_member() to authenticated;

create policy "realtime: room members receive presence"
  on realtime.messages for select to authenticated
  using (extension = 'presence' and private.is_room_topic_member());

create policy "realtime: room members track presence"
  on realtime.messages for insert to authenticated
  with check (extension = 'presence' and private.is_room_topic_member());

-- ADR-0040: exact match, no pattern. Nobody can insert here.
create policy "realtime: owner receives on own user topic"
  on realtime.messages for select to authenticated
  using (extension = 'broadcast' and realtime.topic() = 'user:' || (select auth.uid())::text);

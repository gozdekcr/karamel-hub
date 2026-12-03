-- P3-01 Rooms: tables, constraints, RLS helpers and policies (task 048; DATABASE.md §1.4, §3,
-- §4, §8; SECURITY.md §1.1, §3; ADR-0012, ADR-0014, ADR-0016, ADR-0023, ADR-0027, ADR-0038,
-- ADR-0039). No room functions here (P3-02, P3-03) and no Realtime (P3-04): rooms and
-- memberships are written only by those functions, so this migration grants no direct
-- writes on them.
--
-- Decided for this task (tasks 046-v2 … 048-v2):
-- - Member limit 1–20 (ADR-0038); chat messages 1–500 characters (K11).
-- - Roommates read only the **active** session and its pauses (K17, ADR-0039).
-- - Members read the open memberships of their rooms and their own rows, also after leaving
--   (Q3, K6); former members' rows are not needed by the client (statistics come from SQL).
-- - The creator-role holder is always an open owner of the room: a deferred constraint
--   trigger checks it at commit; a deleted room is skipped (Q1). "At most one" holder is
--   rooms.creator_id itself (one column).
-- - left_at >= joined_at (Q2); a message's user_id defaults to auth.uid() and the client
--   cannot send it (Q4).
-- - New members see the whole chat history, also messages from before they joined (task
--   048-v2, deliberate).
-- - profiles: roommates read user_id, username and display_name only; created_at is no
--   longer readable through the API (task 048-v2).
-- - RLS helpers are executable by authenticated (K15): no parameter for the user being
--   checked, the answer is always about auth.uid(), and the list is fixed by name in
--   supabase/tests/whole_schema_security_test.sql. Verified locally in task 048: a policy
--   that calls a function needs the querying role's EXECUTE on it.

-- Tables ----------------------------------------------------------------------------------

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  member_limit integer not null,
  -- No cascade: deleting an account hands the role over first (ADR-0026, DATABASE.md §5.5).
  creator_id uuid not null references auth.users (id),
  invite_token text not null,
  created_at timestamptz not null default now(),
  constraint rooms_name_length check (char_length(name) between 1 and 50),
  constraint rooms_member_limit_range check (member_limit between 1 and 20),
  -- 32 random bytes, base64url without padding (ADR-0027): 43 characters, 256 bits.
  constraint rooms_invite_token_format check (invite_token ~ '^[A-Za-z0-9_-]{43}$'),
  constraint rooms_invite_token_key unique (invite_token)
);

comment on table public.rooms is
  'Study rooms (ADR-0014). Readable by current members, invite token included (ADR-0023). Written by functions only.';

create table public.room_memberships (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  constraint room_memberships_role_check check (role in ('owner', 'member')),
  -- Equal times are allowed (an empty interval, counted as 0), so a join and a leave in one
  -- transaction work (task 048-v2, Q2).
  constraint room_memberships_left_after_joined check (left_at is null or left_at >= joined_at),
  constraint room_memberships_no_overlap exclude using gist (
    room_id with =,
    user_id with =,
    tstzrange(joined_at, left_at) with &&
  )
);

comment on table public.room_memberships is
  'Membership intervals (ADR-0005, ADR-0014): one row per stay in a room. Written by functions only.';

create unique index room_memberships_one_open on public.room_memberships (room_id, user_id)
  where left_at is null;
create index room_memberships_open_user_idx on public.room_memberships (user_id)
  where left_at is null;
create index room_memberships_open_room_idx on public.room_memberships (room_id)
  where left_at is null;

create table public.room_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  constraint room_messages_body_length check (char_length(body) between 1 and 500)
);

comment on table public.room_messages is
  'Room chat (ADR-0006, #54): no editing or deleting. Current members read the whole history.';

-- The latest 50 and "Load older" (UI round 1, U12).
create index room_messages_room_created_idx on public.room_messages (room_id, created_at desc, id desc);

-- Text and server times ---------------------------------------------------------------------

create function private.rooms_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.name := btrim(new.name);
  return new;
end;
$$;

create trigger rooms_before_write
  before insert or update of name on public.rooms
  for each row execute function private.rooms_before_write();

-- The body is trimmed (a message of spaces only is refused by the length check) and the
-- time is the server's (SECURITY.md R7).
create function private.room_messages_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.body := btrim(new.body);
  new.created_at := now();
  return new;
end;
$$;

create trigger room_messages_before_insert
  before insert on public.room_messages
  for each row execute function private.room_messages_before_insert();

-- The creator-role holder is an open owner (ADR-0014; task 048-v2, Q1) ----------------------
-- Deferred to the end of the transaction, so a function can insert a room and then its first
-- membership, or move the role and the owner rows in any order. A room that no longer exists
-- (deleted, memberships removed by cascade) is skipped. Security definer: deferred triggers
-- run at commit as the calling role, and RLS would hide the room from a user who just left.
create function private.check_room_creator()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid;
  v_rooms uuid[];
  v_creator uuid;
begin
  if tg_table_name = 'rooms' then
    v_rooms := array[new.id];
  elsif tg_op = 'DELETE' then
    v_rooms := array[old.room_id];
  elsif tg_op = 'UPDATE' then
    v_rooms := array[old.room_id, new.room_id];
  else
    v_rooms := array[new.room_id];
  end if;

  foreach v_room in array v_rooms loop
    select r.creator_id into v_creator from public.rooms r where r.id = v_room;
    if found and not exists (
      select 1 from public.room_memberships m
      where m.room_id = v_room and m.user_id = v_creator and m.role = 'owner' and m.left_at is null
    ) then
      perform private.raise_api_error('room_creator_not_owner');
    end if;
  end loop;
  return null;
end;
$$;

create constraint trigger rooms_creator_is_owner
  after insert or update of creator_id on public.rooms
  deferrable initially deferred
  for each row execute function private.check_room_creator();

create constraint trigger room_memberships_creator_is_owner
  after insert or update or delete on public.room_memberships
  deferrable initially deferred
  for each row execute function private.check_room_creator();

-- RLS helpers (K15) ----------------------------------------------------------------------------
-- Security definer, so they read room_memberships without its RLS (no recursion, R12). No
-- parameter names the user being checked: the answer is always about auth.uid(), and without
-- a signed-in user it is false.

create function private.is_room_member(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.room_memberships m
    where m.room_id = p_room_id
      and m.user_id = (select auth.uid())
      and m.left_at is null
  );
$$;

comment on function private.is_room_member(uuid) is
  'RLS helper (K15): is the caller an open member of the room?';

create function private.shares_room_with(p_other_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.room_memberships mine
    join public.room_memberships theirs on theirs.room_id = mine.room_id
    where mine.user_id = (select auth.uid())
      and mine.left_at is null
      and theirs.user_id = p_other_user
      and theirs.left_at is null
  );
$$;

comment on function private.shares_room_with(uuid) is
  'RLS helper (K15): are the caller and this user open members of a common room?';

revoke all on function private.rooms_before_write() from public, anon, authenticated;
revoke all on function private.room_messages_before_insert() from public, anon, authenticated;
revoke all on function private.check_room_creator() from public, anon, authenticated;
revoke all on function private.is_room_member(uuid) from public, anon;
revoke all on function private.shares_room_with(uuid) from public, anon;
grant execute on function private.is_room_member(uuid) to authenticated;
grant execute on function private.shares_room_with(uuid) to authenticated;

-- RLS: rooms tables ------------------------------------------------------------------------------

alter table public.rooms enable row level security;
alter table public.room_memberships enable row level security;
alter table public.room_messages enable row level security;

create policy "rooms: members can read"
  on public.rooms for select to authenticated
  using (private.is_room_member(id));

-- Open memberships of the reader's rooms, and the reader's own rows, also closed ones (K6:
-- a removed user receives the update of their own row; Q3: no former members' rows).
create policy "room_memberships: self and members can read"
  on public.room_memberships for select to authenticated
  using (
    user_id = (select auth.uid())
    or (left_at is null and private.is_room_member(room_id))
  );

create policy "room_messages: members can read"
  on public.room_messages for select to authenticated
  using (private.is_room_member(room_id));

create policy "room_messages: members can write as self"
  on public.room_messages for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_room_member(room_id));

grant select on table public.rooms to authenticated;
grant select on table public.room_memberships to authenticated;
grant select on table public.room_messages to authenticated;
-- No user_id: it comes from the default (Q4). No update or delete (#54).
grant insert (room_id, body) on table public.room_messages to authenticated;

-- RLS: roommates on existing tables ----------------------------------------------------------------

create policy "profiles: roommates can read"
  on public.profiles for select to authenticated
  using (private.shares_room_with(user_id));

-- Only the columns a roommate may see (task 048-v2): created_at is not readable through the
-- API any more, by anyone; the app reads only username and display_name.
revoke select on table public.profiles from authenticated;
grant select (user_id, username, display_name) on table public.profiles to authenticated;

-- K17: the running session only. Finished sessions reach roommates as minutes from SQL
-- (ADR-0039, P3-05).
create policy "sessions: roommates can read the active session"
  on public.sessions for select to authenticated
  using (ended_at is null and private.shares_room_with(user_id));

create policy "session_pauses: roommates can read the active session's pauses"
  on public.session_pauses for select to authenticated
  using (
    private.shares_room_with(user_id)
    and exists (
      select 1 from public.sessions s
      where s.id = session_id and s.ended_at is null
    )
  );

-- P1-04 Profiles and settings (ADR-0025, ADR-0033; DATABASE.md §1.1, §3, §4, §5.6).
--
-- profiles      — public part of a user: username and display name. Readable by the user
--                 (roommates get a read policy in Phase 3).
-- user_settings — private settings: goals, timezone, language. Only the owner reads them.
-- Both rows are created by a trigger on auth.users when the user signs up. The username
-- comes from the sign-up metadata; an invalid, reserved or taken username rejects the
-- sign-up. Grants are explicit (task 017-v2): nothing is granted that is not written here.

-- 1. Reserved usernames (ADR-0033) ------------------------------------------------------
-- Data, not code: a later migration can add names. In the non-exposed schema; no grants.
-- Username format (ADR-0033): 3–20 characters from a-z, 0-9, _ and .; no dot at the start
-- or the end, no two dots in a row. The same rule is written in three places that the
-- tests keep in step: this CHECK, the profiles CHECK and private.is_valid_username.
create table private.reserved_usernames (
  username text primary key
    check (username ~ '^[a-z0-9_.]{3,20}$' and username !~ '(^\.|\.$|\.\.)')
);

insert into private.reserved_usernames (username) values
  ('admin'), ('administrator'), ('root'), ('system'), ('support'), ('help'),
  ('moderator'), ('staff'), ('official'), ('team'), ('security'),
  ('karamel'), ('karamelhub'), ('karamel_hub'), ('karamel.hub'),
  ('null'), ('undefined'), ('anonymous'), ('anon'), ('user'), ('users'), ('everyone'),
  ('api'), ('auth'), ('login'), ('logout'), ('signin'), ('signup'), ('account'),
  ('settings'), ('profile'), ('room'), ('rooms'), ('invite'), ('owner'), ('creator');

-- 2. Helpers (private schema, not callable over the API) --------------------------------
-- Usernames are stored in lower case, so uniqueness is case-insensitive (ADR-0033).
create function private.normalize_username(p_username text)
returns text
language sql
immutable
set search_path = ''
as $$
  select lower(btrim(p_username));
$$;

create function private.is_reserved_username(p_username text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.reserved_usernames r
    where r.username = private.normalize_username(p_username)
  );
$$;

-- Used by is_username_available; same rule as the profiles CHECK (kept inline there, so a
-- CHECK never depends on a function the caller cannot execute).
create function private.is_valid_username(p_username text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    p_username ~ '^[a-z0-9_.]{3,20}$' and p_username !~ '(^\.|\.$|\.\.)',
    false
  );
$$;

-- A CHECK cannot look up time zones (DATABASE.md §3), so a trigger uses this.
create function private.is_valid_timezone(p_timezone text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from pg_catalog.pg_timezone_names t where t.name = p_timezone);
$$;

-- 3. profiles ---------------------------------------------------------------------------
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique
    constraint profiles_username_format
      check (username ~ '^[a-z0-9_.]{3,20}$' and username !~ '(^\.|\.$|\.\.)'),
  display_name text not null
    check (char_length(display_name) between 1 and 30 and display_name = btrim(display_name)),
  created_at timestamptz not null default now()
);

comment on table public.profiles is
  'Public part of a user (ADR-0025, ADR-0033): username and display name only. Private fields go to user_settings.';

-- Normalizes input before the CHECKs run and rejects reserved usernames. Trigger functions
-- here are security definer because the private helpers they call have no EXECUTE grant
-- for authenticated (ADR-0027); they only read the reserved list and the time zone list.
create function private.profiles_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.username := private.normalize_username(new.username);
  new.display_name := btrim(new.display_name);
  if (tg_op = 'INSERT' or new.username is distinct from old.username)
     and private.is_reserved_username(new.username) then
    raise exception 'username is reserved'
      using errcode = 'check_violation', constraint = 'profiles_username_reserved';
  end if;
  return new;
end;
$$;

create trigger profiles_before_write
  before insert or update on public.profiles
  for each row execute function private.profiles_before_write();

alter table public.profiles enable row level security;

-- Read: self. (Roommates: Phase 3, with rooms.)
create policy "profiles: self can read"
  on public.profiles for select to authenticated
  using (user_id = (select auth.uid()));

-- Update: self, and only username and display_name (column grant below).
create policy "profiles: self can update"
  on public.profiles for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- No insert or delete for anyone through the API: rows are created at sign-up and
-- removed with the account (on delete cascade).
grant select on table public.profiles to authenticated;
grant update (username, display_name) on table public.profiles to authenticated;

-- 4. user_settings ----------------------------------------------------------------------
create table public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  daily_goal_minutes int check (daily_goal_minutes is null or daily_goal_minutes > 0),
  weekly_goal_minutes int check (weekly_goal_minutes is null or weekly_goal_minutes > 0),
  timezone text not null,
  language text not null check (language in ('tr', 'en')),
  updated_at timestamptz not null default now()
);

comment on table public.user_settings is
  'Private settings (ADR-0025): goals (unused until Phase 2), timezone, language. Owner only.';

create function private.user_settings_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_valid_timezone(new.timezone) then
    raise exception 'timezone is not a valid IANA name'
      using errcode = 'check_violation', constraint = 'user_settings_timezone_valid';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger user_settings_before_write
  before insert or update on public.user_settings
  for each row execute function private.user_settings_before_write();

alter table public.user_settings enable row level security;

create policy "user_settings: self can read"
  on public.user_settings for select to authenticated
  using (user_id = (select auth.uid()));

create policy "user_settings: self can update"
  on public.user_settings for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

grant select on table public.user_settings to authenticated;
grant update (daily_goal_minutes, weekly_goal_minutes, timezone, language)
  on table public.user_settings to authenticated;

-- 5. Creation at sign-up ----------------------------------------------------------------
-- The client sends username, timezone and language in signUp's options.data
-- (raw_user_meta_data). The display name starts as the username (ADR-0033). A missing or
-- invalid timezone or language falls back to 'UTC' / 'tr'; a missing, invalid, reserved
-- or taken username raises, so the sign-up fails and no user is created.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_username text := private.normalize_username(v_meta ->> 'username');
  v_timezone text := v_meta ->> 'timezone';
  v_language text := v_meta ->> 'language';
begin
  if v_timezone is null or not private.is_valid_timezone(v_timezone) then
    v_timezone := 'UTC';
  end if;
  if v_language is null or v_language not in ('tr', 'en') then
    v_language := 'tr';
  end if;

  insert into public.profiles (user_id, username, display_name)
  values (new.id, v_username, v_username);

  insert into public.user_settings (user_id, timezone, language)
  values (new.id, v_timezone, v_language);

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- 6. Username availability (ADR-0033: the only function anon may execute) ---------------
-- Returns only true or false: false for a taken, reserved or invalid name. Used by the
-- sign-up form and the settings screen. The final check is the sign-up itself.
create function public.is_username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    private.is_valid_username(private.normalize_username(p_username))
      and not private.is_reserved_username(p_username)
      and not exists (
        select 1 from public.profiles p
        where p.username = private.normalize_username(p_username)
      ),
    false
  );
$$;

grant execute on function public.is_username_available(text) to anon, authenticated;

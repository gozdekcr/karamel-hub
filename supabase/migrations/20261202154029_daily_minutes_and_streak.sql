-- P2-01 Daily minutes and streak (ADR-0022, ADR-0024, ADR-0036; DATABASE.md §5.7, §7;
-- GAMIFICATION.md §4).
--
-- Every value grouped by the user's day comes from here (ADR-0036): charts, the study
-- calendar, goal rings and the streak. Days end at midnight in the user's saved timezone
-- (user_settings.timezone); PostgreSQL computes the midnights, so a daylight-saving day has
-- 23 or 25 hours. Only finished sessions count (task 033-v2, K3). Within a day the study
-- seconds are summed, then rounded down to minutes (K2).
--
-- Core functions live in `private` and take a user id (Phase 4's reward check calls them
-- for other users); nobody can call them over the API. The `public` wrappers take no user
-- id: they always use auth.uid(), so a caller only ever sees their own values.
--
-- Security (SECURITY.md F1–F4): wrappers are security definer (they call private
-- functions that `authenticated` cannot execute) with search_path = '' and schema-qualified
-- names. EXECUTE: wrappers for authenticated only; private functions for nobody.
--
-- Errors (task 025 rule): SQLSTATE P0001 with a fixed code as the message. New codes:
-- invalid_date_range, date_range_too_long. Existing: not_signed_in.

-- 1. The user's timezone ------------------------------------------------------------------
-- user_settings is created at sign-up, so the row exists; UTC is only a safety net.
create function private.user_timezone(p_user_id uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select us.timezone from public.user_settings us where us.user_id = p_user_id),
    'UTC'
  );
$$;

-- 2. Study seconds per day ----------------------------------------------------------------
-- One row per day from p_from to p_to (0 when nothing was studied). For each day: the part
-- of every finished session that lies inside the day, minus the part of its pauses that
-- lies inside the day. Pauses lie inside their session (P1-10 functions), so subtracting
-- them is exact. Seconds are rounded down; minutes = seconds ÷ 60, rounded down.
create function private.daily_study_seconds(p_user_id uuid, p_from date, p_to date)
returns table (day date, study_seconds integer, minutes integer)
language sql
stable
set search_path = ''
as $$
  with days as (
    select
      g.d::date as day,
      (g.d::date::timestamp at time zone tz.name) as day_start,
      ((g.d::date + 1)::timestamp at time zone tz.name) as day_end
    from (select private.user_timezone(p_user_id) as name) tz,
      generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as g(d)
  ),
  sess as (
    -- Finished sessions that touch the range.
    select s.id, s.started_at, s.ended_at
    from public.sessions s
    where s.user_id = p_user_id
      and s.ended_at is not null
      and s.started_at < (select max(days.day_end) from days)
      and s.ended_at > (select min(days.day_start) from days)
  ),
  totals as (
    select
      days.day,
      coalesce((
        select sum(extract(epoch from
          least(sess.ended_at, days.day_end) - greatest(sess.started_at, days.day_start)))
        from sess
        where sess.started_at < days.day_end and sess.ended_at > days.day_start
      ), 0)
      - coalesce((
        select sum(extract(epoch from
          least(coalesce(p.ended_at, sess.ended_at), days.day_end)
          - greatest(p.started_at, days.day_start)))
        from sess
        join public.session_pauses p on p.session_id = sess.id
        where p.started_at < days.day_end
          and coalesce(p.ended_at, sess.ended_at) > days.day_start
      ), 0) as seconds
    from days
  )
  select
    totals.day,
    floor(greatest(totals.seconds, 0))::integer,
    (floor(greatest(totals.seconds, 0))::integer / 60)
  from totals
  order by totals.day;
$$;

-- 3. Streak ---------------------------------------------------------------------------------
-- Walks the days from the first study day to p_today (ADR-0022, GAMIFICATION.md §4):
--   - a day with at least 25 minutes adds 1;
--   - p_today below 25 minutes changes nothing (today is not missed until it ends);
--   - another day below 25 minutes while the streak is above 0: the first such day of its
--     Monday–Sunday week is forgiven (keeps the streak), a second one breaks it;
--   - while the streak is 0, a missed day changes nothing and does not use the week's
--     forgiveness (task 034-v2).
-- p_today is a parameter so that tests can choose "today"; get_streak passes the real one.
create function private.streak(p_user_id uuid, p_today date)
returns table (current_streak integer, longest_streak integer)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_first timestamptz;
  v_first_day date;
  v_day record;
  v_week date;
  v_forgiven_week date;
  v_streak integer := 0;
  v_longest integer := 0;
begin
  select min(s.started_at) into v_first
  from public.sessions s
  where s.user_id = p_user_id and s.ended_at is not null;

  if v_first is not null then
    v_first_day := (v_first at time zone private.user_timezone(p_user_id))::date;
  end if;

  if v_first_day is null or v_first_day > p_today then
    return query select 0, 0;
    return;
  end if;

  for v_day in
    select d.day, d.minutes
    from private.daily_study_seconds(p_user_id, v_first_day, p_today) d
    order by d.day
  loop
    if v_day.minutes >= 25 then
      v_streak := v_streak + 1;
      v_longest := greatest(v_longest, v_streak);
    elsif v_day.day = p_today then
      null; -- today is still in progress
    elsif v_streak > 0 then
      v_week := date_trunc('week', v_day.day::timestamp)::date; -- Monday
      if v_forgiven_week is not distinct from v_week then
        v_streak := 0; -- second missed day of the week
      else
        v_forgiven_week := v_week; -- forgiven: keeps the streak, does not add
      end if;
    end if;
  end loop;

  return query select v_streak, v_longest;
end;
$$;

-- 4. API wrappers -----------------------------------------------------------------------------
-- The caller's study seconds and minutes per day for a range of at most 366 days.
create function public.get_daily_minutes(p_from date, p_to date)
returns table (day date, study_seconds integer, minutes integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  if p_from is null or p_to is null or p_from > p_to then
    perform private.raise_timer_error('invalid_date_range');
  end if;
  if p_to - p_from + 1 > 366 then
    perform private.raise_timer_error('date_range_too_long');
  end if;
  return query
    select d.day, d.study_seconds, d.minutes
    from private.daily_study_seconds(v_user, p_from, p_to) d;
end;
$$;

-- The caller's current and longest streak, with today in their timezone.
create function public.get_streak()
returns table (current_streak integer, longest_streak integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_today date := (now() at time zone private.user_timezone(v_user))::date;
begin
  return query select s.current_streak, s.longest_streak from private.streak(v_user, v_today) s;
end;
$$;

-- Today in the caller's timezone: the date, when it started and ends, and the study seconds
-- of finished sessions so far. The client adds the running session's part since
-- max(started_at, day_started_at) minus its pauses (ADR-0036) and fetches again at
-- day_ends_at.
create function public.get_today()
returns table (
  day date,
  day_started_at timestamptz,
  day_ends_at timestamptz,
  study_seconds integer,
  timezone text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_tz text := private.user_timezone(v_user);
  v_day date := (now() at time zone v_tz)::date;
begin
  return query
    select
      v_day,
      (v_day::timestamp at time zone v_tz),
      ((v_day + 1)::timestamp at time zone v_tz),
      d.study_seconds,
      v_tz
    from private.daily_study_seconds(v_user, v_day, v_day) d;
end;
$$;

-- 5. Grants ---------------------------------------------------------------------------------
-- Default privileges already keep EXECUTE from PUBLIC and anon (P1-03); the revokes below
-- make the rule explicit for these functions and are tested.
revoke all on function private.user_timezone(uuid) from public, anon, authenticated;
revoke all on function private.daily_study_seconds(uuid, date, date) from public, anon, authenticated;
revoke all on function private.streak(uuid, date) from public, anon, authenticated;

revoke all on function public.get_daily_minutes(date, date) from public, anon;
revoke all on function public.get_streak() from public, anon;
revoke all on function public.get_today() from public, anon;
grant execute on function public.get_daily_minutes(date, date) to authenticated;
grant execute on function public.get_streak() to authenticated;
grant execute on function public.get_today() to authenticated;

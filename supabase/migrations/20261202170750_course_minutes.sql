-- P2-04 Per-course study minutes of a range (ADR-0036; DATABASE.md §7; task 037-v2, D6).
--
-- The Statistics screen lists the courses of the shown week or month with their study time.
-- The range runs from midnight of p_from to midnight after p_to in the user's saved
-- timezone (the same bounds as get_daily_minutes, §5.7). Only finished sessions count (K3).
-- Each session is clipped to the range, minus its pauses clipped to the range; the seconds
-- are summed per course, then rounded down (K2). Totals are rounded per course, so they can
-- differ by less than a minute per course from the sum of daily minutes (ADR-0036).
--
-- Rows: one per course with at least one whole minute, archived courses included (with their flag),
-- largest first; sessions without a course (none chosen, or the course was deleted:
-- session_details.course_id is set to NULL) form one row with course_id NULL, always last.
--
-- No private core with a user id (task 037-v2, D6): no feature needs another user's
-- courses, and room members must never see them (ADR-0006). The function reads only the
-- caller's rows (auth.uid()).
--
-- Security (SECURITY.md F1–F4): security definer with search_path = '' (it calls
-- private.require_user and private.user_timezone, which authenticated cannot execute);
-- EXECUTE for authenticated only. Errors: P0001 with not_signed_in, invalid_date_range,
-- date_range_too_long (more than 366 days), like get_daily_minutes.

create function public.get_course_minutes(p_from date, p_to date)
returns table (
  course_id uuid,
  course_name text,
  archived boolean,
  study_seconds bigint,
  minutes integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_tz text;
  v_start timestamptz;
  v_end timestamptz;
begin
  if p_from is null or p_to is null or p_from > p_to then
    perform private.raise_timer_error('invalid_date_range');
  end if;
  if p_to - p_from + 1 > 366 then
    perform private.raise_timer_error('date_range_too_long');
  end if;
  v_tz := private.user_timezone(v_user);
  v_start := p_from::timestamp at time zone v_tz;
  v_end := (p_to + 1)::timestamp at time zone v_tz;

  return query
    with sess as (
      -- The caller's finished sessions that touch the range, clipped to it.
      select
        s.id,
        d.course_id,
        greatest(s.started_at, v_start) as clip_start,
        least(s.ended_at, v_end) as clip_end,
        s.ended_at
      from public.sessions s
      -- Every session has its details row (start_session, add_manual_session); a missing
      -- one would count as "no course".
      left join public.session_details d on d.session_id = s.id
      where s.user_id = v_user
        and s.ended_at is not null
        and s.started_at < v_end
        and s.ended_at > v_start
    ),
    per_session as (
      select
        sess.course_id,
        extract(epoch from sess.clip_end - sess.clip_start)
        - coalesce((
            select sum(extract(epoch from
              least(coalesce(p.ended_at, sess.ended_at), sess.clip_end)
              - greatest(p.started_at, sess.clip_start)))
            from public.session_pauses p
            where p.session_id = sess.id
              and p.started_at < sess.clip_end
              and coalesce(p.ended_at, sess.ended_at) > sess.clip_start
          ), 0) as seconds
      from sess
    ),
    per_course as (
      select ps.course_id, floor(greatest(sum(ps.seconds), 0))::bigint as seconds
      from per_session ps
      group by ps.course_id
    )
    select
      pc.course_id,
      c.name,
      coalesce(c.archived_at is not null, false),
      pc.seconds,
      (pc.seconds / 60)::integer
    from per_course pc
    left join public.courses c on c.id = pc.course_id and c.user_id = v_user
    where pc.seconds >= 60 -- at least one whole minute, so no "0 min" rows
    order by (pc.course_id is null), pc.seconds desc, c.name;
end;
$$;

revoke all on function public.get_course_minutes(date, date) from public, anon;
grant execute on function public.get_course_minutes(date, date) to authenticated;

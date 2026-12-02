-- P2-03 Goals: upper bounds (ADR-0025; DATABASE.md §1.1, §3; task 033-v2, K4).
--
-- P1-04 allowed any goal above 0. A daily goal can be at most a day (1,440 minutes) and a
-- weekly goal at most a week (10,080 minutes). Goals stay optional (NULL = no goal). The
-- checks keep their names; the Settings form checks the same bounds with Zod
-- (src/data/settings/settingsSchemas.ts, DAILY_GOAL_MAX and WEEKLY_GOAL_MAX).
--
-- Existing rows: no screen could set a goal before P2-03, so every goal is NULL and the new
-- checks validate without changes. A value outside the bounds would make this migration fail
-- instead of changing data.

alter table public.user_settings
  drop constraint user_settings_daily_goal_minutes_check,
  add constraint user_settings_daily_goal_minutes_check
    check (daily_goal_minutes is null or daily_goal_minutes between 1 and 1440),
  drop constraint user_settings_weekly_goal_minutes_check,
  add constraint user_settings_weekly_goal_minutes_check
    check (weekly_goal_minutes is null or weekly_goal_minutes between 1 and 10080);

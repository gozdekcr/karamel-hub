import { supabase } from '@/data/supabase'
import type { DateRange } from '@/domain/stats/calendarDate'
import {
  courseMinutesSchema,
  dailyMinutesSchema,
  streakSchema,
  todaySchema,
  type CourseMinutes,
  type DailyMinutes,
  type Streak,
  type Today,
} from './statsSchemas'

// Day-grouped study values from SQL (ADR-0036; DATABASE.md §5.7). Each function returns only
// the caller's values (auth.uid()). Their error codes (not_signed_in, invalid_date_range,
// date_range_too_long) are programming errors here, not something a user can fix, so they
// are thrown as they come.

/** Minutes per day for the range (at most 366 days), one row per day. */
export async function getDailyMinutes(range: DateRange): Promise<DailyMinutes[]> {
  const { data, error } = await supabase.rpc('get_daily_minutes', {
    p_from: range.from,
    p_to: range.to,
  })
  if (error) throw error
  return dailyMinutesSchema.parse(data)
}

/**
 * Study minutes per course for the range (at most 366 days; DATABASE.md §7): courses with at
 * least one minute, largest first, "No course" (courseId null) last.
 */
export async function getCourseMinutes(range: DateRange): Promise<CourseMinutes[]> {
  const { data, error } = await supabase.rpc('get_course_minutes', {
    p_from: range.from,
    p_to: range.to,
  })
  if (error) throw error
  return courseMinutesSchema.parse(data)
}

/** Current and longest streak, counting finished sessions (K3). */
export async function getStreak(): Promise<Streak> {
  const { data, error } = await supabase.rpc('get_streak')
  if (error) throw error
  return streakSchema.parse(data)
}

/** Today in the user's timezone: its bounds and the finished study seconds so far. */
export async function getToday(): Promise<Today> {
  const { data, error } = await supabase.rpc('get_today')
  if (error) throw error
  return todaySchema.parse(data)
}

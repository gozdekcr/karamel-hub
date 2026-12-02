import { useCourses } from '@/data/courses/useCourses'
import { useMySettings } from '@/data/settings/useMySettings'
import { useDayRollover } from '@/data/stats/useDayRollover'
import { useCourseMinutes, useDailyMinutes, useToday } from '@/data/stats/useStats'
import {
  useActiveSession,
  useClockOffset,
  useHasAnySession,
  useServerNow,
} from '@/data/timer/useActiveSession'
import { dailyAverage, startedDays } from '@/domain/stats/average'
import { daysOf, weekRange } from '@/domain/stats/calendarDate'
import { dailyGoalCount, weekGoalStatus, weeklyGoalCount } from '@/domain/stats/goalProgress'
import { withLiveCourse, withLiveDay } from '@/domain/stats/live'
import { dataRange } from '@/domain/stats/statsRange'
import { liveTodayMs, todayMinutes } from '@/domain/stats/today'
import { sumMinutes } from '@/domain/stats/totals'
import { useStatisticsRange } from './useStatisticsRange'

// Everything the Statistics screen shows for its range (UI_UX.md §2.4, task 037-v2):
// day values and per-course totals from SQL (ADR-0036), plus the running session's part of
// today (D5) with the server clock, redrawn every 30 seconds.

const TICK_MS = 30_000

export function useStatistics() {
  const today = useToday()
  const settings = useMySettings()
  const hasAnySession = useHasAnySession()
  const session = useActiveSession()
  const clock = useClockOffset()
  const now = useServerNow(clock.data ?? 0, TICK_MS)
  // At midnight the day values are fetched again; the current range follows (task 038-v2).
  useDayRollover(today.data?.dayEndsAt, clock.data ?? 0)
  const range = useStatisticsRange(today.data?.day ?? null)
  const daily = useDailyMinutes(range ? dataRange(range.range) : null)
  const courseMinutes = useCourseMinutes(range ? range.range : null)
  const courses = useCourses()

  const queries = [today, settings, hasAnySession, session, daily, courseMinutes]
  const failed = queries.some((q) => q.isError)
  const retry = () => queries.filter((q) => q.isError).forEach((q) => void q.refetch())
  if (failed) return { state: 'failed' as const, retry }
  if (
    !range ||
    !today.data ||
    !settings.data ||
    hasAnySession.data === undefined ||
    session.data === undefined ||
    !daily.data ||
    !courseMinutes.data
  ) {
    return { state: 'loading' as const }
  }

  const day = today.data.day
  const active = session.data
  // The live part counts only while the range contains today (D5).
  const liveMs = range.current ? liveTodayMs(today.data, active, now) : 0
  const loaded = range.current
    ? withLiveDay(daily.data, day, todayMinutes(today.data, active, now))
    : daily.data
  const minutesOf = new Map(loaded.map((d) => [d.day, d.minutes]))
  const rangeDays = daysOf(range.range).map((d) => ({ day: d, minutes: minutesOf.get(d) ?? 0 }))
  const liveCourse = active?.courseId ? courses.data?.find((c) => c.id === active.courseId) : undefined
  const courseRows =
    active && liveMs > 0
      ? withLiveCourse(courseMinutes.data, {
          courseId: active.courseId,
          ms: liveMs,
          course: liveCourse ? { name: liveCourse.name, archived: liveCourse.archived_at !== null } : null,
        })
      : courseMinutes.data
  const dailyGoal = settings.data.dailyGoalMinutes
  const weeklyGoal = settings.data.weeklyGoalMinutes
  // The weekly tile's second line (task 037-v5): the shown week; in the month view the
  // current week while the month is the current one, nothing for a past month.
  const statusWeek =
    range.view === 'week' ? range.range : range.current ? weekRange(day) : null

  return {
    state: 'ready' as const,
    range,
    today: day,
    neverStudied: hasAnySession.data === false,
    days: rangeDays,
    total: sumMinutes(loaded, range.range),
    average: dailyAverage(loaded, range.range, day),
    startedDays: startedDays(range.range, day),
    dailyGoal,
    weeklyGoal,
    dailyCount: dailyGoalCount(loaded, range.range, dailyGoal, day),
    weeklyCount: weeklyGoalCount(loaded, range.range, weeklyGoal, day),
    weekStatus: statusWeek ? weekGoalStatus(loaded, statusWeek, weeklyGoal, day) : null,
    courses: courseRows,
  }
}

export type ReadyStatistics = Extract<ReturnType<typeof useStatistics>, { state: 'ready' }>

import { useMySettings } from '@/data/settings/useMySettings'
import { useDayRollover } from '@/data/stats/useDayRollover'
import { useDailyMinutes, useStreak, useToday } from '@/data/stats/useStats'
import {
  useActiveSession,
  useClockOffset,
  useHasAnySession,
  useServerNow,
} from '@/data/timer/useActiveSession'
import { weekRange } from '@/domain/stats/calendarDate'
import { goalStatus } from '@/domain/stats/goals'
import { withLiveDay } from '@/domain/stats/live'
import { homeDataRange, monthCalendar } from '@/domain/stats/monthCalendar'
import { streakDayProgress } from '@/domain/stats/streakRing'
import { todayMinutes } from '@/domain/stats/today'
import { sumMinutes } from '@/domain/stats/totals'

// What the Home cards show (UI_UX.md §2.2, P2-05, task 038-v2): day values from SQL
// (ADR-0036) plus the running session's part of today, with the server clock (same pieces as
// Statistics), redrawn every 30 seconds. At midnight the day values are fetched again.

const TICK_MS = 30_000

export function useHome() {
  const today = useToday()
  const settings = useMySettings()
  const session = useActiveSession()
  const hasAnySession = useHasAnySession()
  const streak = useStreak()
  const clock = useClockOffset()
  const now = useServerNow(clock.data ?? 0, TICK_MS)
  useDayRollover(today.data?.dayEndsAt, clock.data ?? 0)
  const daily = useDailyMinutes(today.data ? homeDataRange(today.data.day) : null)

  const queries = [today, settings, session, hasAnySession, streak, daily]
  if (queries.some((q) => q.isError)) {
    return {
      state: 'failed' as const,
      retry: () => queries.filter((q) => q.isError).forEach((q) => void q.refetch()),
    }
  }
  if (
    !today.data ||
    !settings.data ||
    session.data === undefined ||
    hasAnySession.data === undefined ||
    !streak.data ||
    !daily.data
  ) {
    return { state: 'loading' as const }
  }

  const day = today.data.day
  const minutesToday = todayMinutes(today.data, session.data, now)
  const days = withLiveDay(daily.data, day, minutesToday)
  return {
    state: 'ready' as const,
    day,
    daily: goalStatus(minutesToday, settings.data.dailyGoalMinutes),
    weekly: goalStatus(sumMinutes(days, weekRange(day)), settings.data.weeklyGoalMinutes),
    todayMinutes: minutesToday,
    streak: streak.data,
    streakDay: streakDayProgress(minutesToday),
    calendar: monthCalendar(days, day),
    hasAnySession: hasAnySession.data,
  }
}

export type HomeData = Extract<ReturnType<typeof useHome>, { state: 'ready' }>

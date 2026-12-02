import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { listCourses, listTasks } from '@/data/courses/courses'
import {
  endSession,
  getActiveSession,
  hasAnySession,
  measureClockOffset,
  pauseSession,
  resumeSession,
  startSession,
} from '@/data/timer/timer'
import { timerErrorCodeOf, type TimerErrorCode } from '@/data/timer/timerErrors'
import type { TimerMode } from '@/data/timer/timerSchemas'
import { serverNow } from '@/domain/timer/clock'
import { timerDisplay } from '@/domain/timer/display'

// Server state of the timer (ADR-0009). The active session is read from the database and
// every change goes through the timer functions; the screen recomputes the time from the
// stored times and the server clock on every tick (ADR-0003).

const ACTIVE_SESSION_KEY = ['timer', 'activeSession'] as const
const CLOCK_OFFSET_KEY = ['timer', 'clockOffset'] as const
const HAS_ANY_SESSION_KEY = ['timer', 'hasAnySession'] as const
// Shared with the Courses and tasks page, so both use one cache.
const COURSES_KEY = ['courses'] as const
const TASKS_KEY = ['tasks'] as const

/** How often the screen redraws; the shown time is computed, not counted. */
const TICK_MS = 250

export function useActiveSession() {
  // Refetched when the window gets focus again (TanStack default), so a change made in
  // another tab shows up; live updates come with Realtime in Phase 3.
  return useQuery({ queryKey: ACTIVE_SESSION_KEY, queryFn: getActiveSession })
}

/** false only for a user who has never had a session (the first-session line on Home). */
export function useHasAnySession() {
  return useQuery({ queryKey: HAS_ANY_SESSION_KEY, queryFn: hasAnySession })
}

function useClockOffset() {
  return useQuery({
    queryKey: CLOCK_OFFSET_KEY,
    queryFn: () => measureClockOffset(),
    // A computer's clock drifts slowly; measure again every 10 minutes and after a refocus.
    staleTime: 10 * 60_000,
    retry: 2,
  })
}

/** The server's "now", redrawn every TICK_MS. */
function useServerNow(offset: number): number {
  const [localNow, setLocalNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setLocalNow(Date.now()), TICK_MS)
    return () => window.clearInterval(timer)
  }, [])
  return serverNow(localNow, offset)
}

/**
 * The active session and what to show for it now. `ready` is false until both the session
 * and the clock offset are known (if the offset cannot be measured, the local clock is used).
 */
export function useTimer() {
  const session = useActiveSession()
  const clock = useClockOffset()
  const now = useServerNow(clock.data ?? 0)
  const active = session.data ?? null
  return {
    ready: session.isSuccess && !clock.isPending,
    loadFailed: session.isError,
    session: active,
    now,
    display: active ? timerDisplay(active, now) : null,
  }
}

/** Codes that only mean "the session changed elsewhere": refetch, no message. */
const STALE_STATE_CODES: readonly TimerErrorCode[] = [
  'no_active_session',
  'already_paused',
  'not_paused',
]

export function isStaleStateError(error: unknown): boolean {
  return STALE_STATE_CODES.includes(timerErrorCodeOf(error))
}

function useTimerWrite<Args extends unknown[]>(write: (...args: Args) => Promise<void>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (args: Args) => write(...args),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ACTIVE_SESSION_KEY }),
        queryClient.invalidateQueries({ queryKey: HAS_ANY_SESSION_KEY }),
      ]),
  })
}

export function useTimerActions() {
  return {
    start: useTimerWrite(
      (mode: TimerMode, courseId: string | null, taskId: string | null) =>
        startSession(mode, courseId, taskId),
    ),
    pause: useTimerWrite((at?: number) => pauseSession(at)),
    resume: useTimerWrite(resumeSession),
    end: useTimerWrite((endedAt?: number) => endSession(endedAt)),
  }
}

export function useCoursePickers() {
  const courses = useQuery({ queryKey: COURSES_KEY, queryFn: listCourses })
  const tasks = useQuery({ queryKey: TASKS_KEY, queryFn: listTasks })
  return { courses: courses.data ?? [], tasks: tasks.data ?? [] }
}

/** The translated message for a failed timer action (UI_UX.md §5). */
export function useTimerErrorText() {
  const { t } = useTranslation('timer')
  return (error: unknown): string =>
    timerErrorCodeOf(error) === 'session_already_active'
      ? t('errors.sessionAlreadyActive')
      : t('errors.unknown')
}

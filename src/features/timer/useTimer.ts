import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useCourses, useTasks } from '@/data/courses/useCourses'
import { STATS_KEY } from '@/data/stats/useStats'
import { endSession, pauseSession, resumeSession, startSession } from '@/data/timer/timer'
import {
  ACTIVE_SESSION_KEY,
  HAS_ANY_SESSION_KEY,
  useActiveSession,
  useClockOffset,
  useServerNow,
} from '@/data/timer/useActiveSession'
import { apiErrorCodeOf, userErrorCodeOf, type ApiErrorCode } from '@/data/apiErrors'
import type { TimerMode } from '@/data/timer/timerSchemas'
import { timerDisplay } from '@/domain/timer/display'

// Server state of the timer (ADR-0009). The active session is read from the database and
// every change goes through the timer functions; the screen recomputes the time from the
// stored times and the server clock on every tick (ADR-0003). The active-session and clock
// hooks live in data/timer (shared with statistics, ADR-0034).

/** How often the screen redraws; the shown time is computed, not counted. */
const TICK_MS = 250

/**
 * The active session and what to show for it now. `ready` is false until both the session
 * and the clock offset are known (if the offset cannot be measured, the local clock is used).
 */
export function useTimer() {
  const session = useActiveSession()
  const clock = useClockOffset()
  const now = useServerNow(clock.data ?? 0, TICK_MS)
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
const STALE_STATE_CODES: readonly ApiErrorCode[] = [
  'no_active_session',
  'already_paused',
  'not_paused',
]

export function isStaleStateError(error: unknown): boolean {
  return STALE_STATE_CODES.includes(apiErrorCodeOf(error))
}

/**
 * A timer action. `endsSession`: the session becomes finished, so the SQL statistics change
 * (finished sessions only, K3) and every ['stats'] query is fetched again (task 037-v4).
 */
function useTimerWrite<Args extends unknown[]>(
  write: (...args: Args) => Promise<void>,
  endsSession = false,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (args: Args) => write(...args),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ACTIVE_SESSION_KEY }),
        queryClient.invalidateQueries({ queryKey: HAS_ANY_SESSION_KEY }),
        endsSession ? queryClient.invalidateQueries({ queryKey: STATS_KEY }) : undefined,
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
    end: useTimerWrite((endedAt?: number) => endSession(endedAt), true),
  }
}

export function useCoursePickers() {
  // The same cache as the Courses page (data/courses, ADR-0034).
  const courses = useCourses()
  const tasks = useTasks()
  return { courses: courses.data ?? [], tasks: tasks.data ?? [] }
}

/**
 * The translated message for a failed timer action (UI_UX.md §5). Codes a user can act on
 * (e.g. task_course_mismatch, course_not_found) use the shared texts in common.json (task 044).
 */
export function useTimerErrorText() {
  const { t } = useTranslation('timer')
  const { t: tCommon } = useTranslation('common')
  return (error: unknown): string => {
    if (apiErrorCodeOf(error) === 'session_already_active') return t('errors.sessionAlreadyActive')
    const code = userErrorCodeOf(error)
    return code ? tCommon(`apiErrors.${code}`) : t('errors.unknown')
  }
}

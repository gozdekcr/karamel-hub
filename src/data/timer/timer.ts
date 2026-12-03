import { bestOffset, type ClockSample } from '@/domain/timer/clock'
import { supabase } from '@/data/supabase'
import { ApiError, mapApiError, type DatabaseErrorLike } from '@/data/apiErrors'
import { requireUserId } from '@/data/currentUser'
import {
  activeSessionRowSchema,
  toActiveSession,
  type ActiveSession,
  type TimerMode,
} from './timerSchemas'

// The timer's server calls (DATABASE.md §5.1). Sessions and pauses are written only by the
// timer functions with the server's clock (ADR-0003); this file reads the caller's active
// session and measures the clock offset with server_time() (P1-12). Roommates' active
// sessions are readable too (P3-01, K17), so every read filters by the caller's id.

function fail(error: DatabaseErrorLike): never {
  throw new ApiError(mapApiError(error))
}

const ACTIVE_SESSION_COLUMNS =
  'id, started_at, ended_at, session_pauses(started_at, ended_at), session_details(mode, course_id, task_id)'

/** The caller's active session, or null when none is running. */
export async function getActiveSession(): Promise<ActiveSession | null> {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('sessions')
    .select(ACTIVE_SESSION_COLUMNS)
    .eq('user_id', userId)
    .is('ended_at', null)
    .maybeSingle()
  if (error) throw error
  return data ? toActiveSession(activeSessionRowSchema.parse(data)) : null
}

/** Whether the caller has any session at all (Home's first-session line, UI_UX.md §4). */
export async function hasAnySession(): Promise<boolean> {
  const userId = await requireUserId()
  const { count, error } = await supabase
    .from('sessions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .limit(1)
  if (error) throw error
  return (count ?? 0) > 0
}

/** One clock sample: the server's time and the local times around the request. */
async function sampleClock(): Promise<ClockSample> {
  const sentAt = Date.now()
  const { data, error } = await supabase.rpc('server_time')
  const receivedAt = Date.now()
  if (error) throw error
  const serverTime = typeof data === 'string' ? Date.parse(data) : Number.NaN
  if (Number.isNaN(serverTime)) throw new Error('server_time returned no timestamp')
  return { sentAt, receivedAt, serverTime }
}

/**
 * server time − local time in milliseconds. A few samples one after another; the one with
 * the shortest round trip wins (domain/timer/clock.ts), so one slow request does not skew it.
 */
export async function measureClockOffset(samples = 3): Promise<number> {
  const taken: ClockSample[] = []
  for (let i = 0; i < samples; i += 1) taken.push(await sampleClock())
  return bestOffset(taken)
}

export async function startSession(
  mode: TimerMode,
  courseId: string | null,
  taskId: string | null,
): Promise<void> {
  const { error } = await supabase.rpc('start_session', {
    p_mode: mode,
    p_course_id: courseId,
    p_task_id: taskId,
  })
  if (error) fail(error)
}

/**
 * Free mode: pause now (`at` omitted). Pomodoro: the automatic break at the exact end of the
 * work phase (`at`, epoch ms; the database checks it within 1 second, #68).
 */
export async function pauseSession(at?: number): Promise<void> {
  const { error } = await supabase.rpc(
    'pause_session',
    at === undefined ? {} : { p_at: new Date(at).toISOString() },
  )
  if (error) fail(error)
}

/** Ends the pause; in Pomodoro this is "Continue" (the next work phase starts). */
export async function resumeSession(): Promise<void> {
  const { error } = await supabase.rpc('resume_session')
  if (error) fail(error)
}

/**
 * Ends the session now, or at `endedAt` (epoch ms, not in the future). The timer uses
 * `endedAt` when a Pomodoro work phase is over but its break is not stored yet: the session
 * then ends at the phase end, so the minutes after it are not counted as study (#68).
 */
export async function endSession(endedAt?: number): Promise<void> {
  const { error } = await supabase.rpc(
    'end_session',
    endedAt === undefined ? {} : { p_ended_at: new Date(endedAt).toISOString() },
  )
  if (error) fail(error)
}

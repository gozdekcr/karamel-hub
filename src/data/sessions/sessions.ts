import { ApiError, mapApiError, type DatabaseErrorLike } from '@/data/apiErrors'
import { supabase } from '@/data/supabase'
import { PAGE_SIZE } from '@/domain/sessions/history'
import type { DateRange } from '@/domain/stats/calendarDate'
import { historyRowsSchema, type HistorySession, type SessionInput } from './sessionsSchemas'

// Session history calls (P2-07; DATABASE.md §5.2). Local times go to SQL as they were typed
// and SQL turns them into instants in the saved timezone (task 044-v2): no timezone
// arithmetic in TypeScript (ADR-0036). Errors come back as ApiError codes.

function fail(error: DatabaseErrorLike): never {
  throw new ApiError(mapApiError(error))
}

/** A datetime-local value as a `timestamp without time zone` for PostgREST. */
function asTimestamp(local: string): string {
  return `${local}:00`
}

/** One page of finished sessions that touch the range, newest first (PAGE_SIZE + 1 rows). */
export async function getSessions(range: DateRange, before: string | null): Promise<HistorySession[]> {
  const { data, error } = await supabase.rpc('get_sessions', {
    p_from: range.from,
    p_to: range.to,
    ...(before === null ? {} : { p_before: before }),
    p_limit: PAGE_SIZE + 1,
  })
  if (error) fail(error)
  return historyRowsSchema.parse(data)
}

export async function addManualSession(input: SessionInput): Promise<void> {
  const { error } = await supabase.rpc('add_manual_session_local', {
    p_start_local: asTimestamp(input.startLocal),
    p_end_local: asTimestamp(input.endLocal),
    p_course_id: input.courseId,
    p_task_id: input.taskId,
  })
  if (error) fail(error)
}

/** Times, course and task in one call (one transaction, task 044-v2). */
export async function editSession(id: string, input: SessionInput): Promise<void> {
  const { error } = await supabase.rpc('edit_session_local', {
    p_session_id: id,
    p_start_local: asTimestamp(input.startLocal),
    p_end_local: asTimestamp(input.endLocal),
    p_course_id: input.courseId,
    p_task_id: input.taskId,
  })
  if (error) fail(error)
}

export async function deleteSession(id: string): Promise<void> {
  const { error } = await supabase.rpc('delete_session', { p_session_id: id })
  if (error) fail(error)
}

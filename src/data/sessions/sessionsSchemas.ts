import '@/data/zodConfig'
import { z } from 'zod'
import { toLocalDateTime, type LocalDateTime } from '@/domain/sessions/history'

// Rows of get_sessions (P2-07; DATABASE.md §5.2): a finished session with its local start and
// end in the saved timezone (computed by SQL, ADR-0036). startedAt stays the database's text
// (microseconds included): it is sent back unchanged as the next page's key.

export type HistorySession = {
  id: string
  startedAt: string
  startLocal: LocalDateTime
  endLocal: LocalDateTime
  studySeconds: number
  isManual: boolean
  mode: 'pomodoro' | 'free'
  courseId: string | null
  taskId: string | null
}

const local = z.string().transform((value, ctx) => {
  const parsed = toLocalDateTime(value)
  if (parsed === null) {
    ctx.addIssue({ code: 'custom', message: 'invalid local time' })
    return z.NEVER
  }
  return parsed
})

export const historyRowsSchema = z
  .array(
    z.object({
      id: z.string(),
      started_at: z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'invalid timestamp'),
      start_local: local,
      end_local: local,
      study_seconds: z.number().int().nonnegative(),
      is_manual: z.boolean(),
      mode: z.enum(['pomodoro', 'free']),
      course_id: z.string().nullable(),
      task_id: z.string().nullable(),
    }),
  )
  .transform((rows): HistorySession[] =>
    rows.map((row) => ({
      id: row.id,
      startedAt: row.started_at,
      startLocal: row.start_local,
      endLocal: row.end_local,
      studySeconds: row.study_seconds,
      isManual: row.is_manual,
      mode: row.mode,
      courseId: row.course_id,
      taskId: row.task_id,
    })),
  )

/** What the form saves: local times (datetime-local values) and the links. */
export type SessionInput = {
  startLocal: LocalDateTime
  endLocal: LocalDateTime
  courseId: string | null
  taskId: string | null
}

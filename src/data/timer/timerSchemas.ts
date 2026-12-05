import '@/data/zodConfig'
import { z } from 'zod'
import type { TimerSession } from '@/domain/timer/elapsed'

// The active session as the database returns it (sessions + session_pauses +
// session_details, DATABASE.md §1.2), turned into the domain's epoch-millisecond shape.

export type TimerMode = 'pomodoro' | 'free'

export type ActiveSession = TimerSession & {
  id: string
  mode: TimerMode
  courseId: string | null
  taskId: string | null
}

/**
 * A timestamptz from PostgREST; microseconds are cut to milliseconds by Date.parse. Also used
 * by data/stats (get_today).
 */
export const timestamp = z.string().transform((value, ctx) => {
  const ms = Date.parse(value)
  if (Number.isNaN(ms)) {
    ctx.addIssue({ code: 'custom', message: 'invalid timestamp' })
    return z.NEVER
  }
  return ms
})

const detailsSchema = z.object({
  mode: z.enum(['pomodoro', 'free']),
  course_id: z.string().nullable(),
  task_id: z.string().nullable(),
})

export const activeSessionRowSchema = z.object({
  id: z.string(),
  started_at: timestamp,
  ended_at: timestamp.nullable(),
  session_pauses: z.array(z.object({ started_at: timestamp, ended_at: timestamp.nullable() })),
  // One row per session; PostgREST returns an object or a one-item array depending on how it
  // reads the foreign key, so both are accepted.
  session_details: z.union([detailsSchema, z.array(detailsSchema).length(1)]),
})

export function toActiveSession(row: z.output<typeof activeSessionRowSchema>): ActiveSession {
  const details = Array.isArray(row.session_details) ? row.session_details[0]! : row.session_details
  return {
    id: row.id,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    pauses: row.session_pauses
      .map((pause) => ({ startedAt: pause.started_at, endedAt: pause.ended_at }))
      .sort((a, b) => a.startedAt - b.startedAt),
    mode: details.mode,
    courseId: details.course_id,
    taskId: details.task_id,
  }
}

import { describe, expect, it } from 'vitest'
import { activeSessionRowSchema, toActiveSession } from './timerSchemas'

const row = {
  id: 's1',
  started_at: '2026-12-02T10:00:00.123456+00:00',
  ended_at: null,
  session_pauses: [
    { started_at: '2026-12-02T10:50:00+00:00', ended_at: null },
    { started_at: '2026-12-02T10:25:00.123456+00:00', ended_at: '2026-12-02T10:30:00+00:00' },
  ],
  session_details: { mode: 'pomodoro', course_id: 'c1', task_id: null },
}

describe('active session row', () => {
  it('turns database timestamps into epoch milliseconds and sorts the pauses', () => {
    const session = toActiveSession(activeSessionRowSchema.parse(row))
    expect(session).toEqual({
      id: 's1',
      startedAt: Date.UTC(2026, 11, 2, 10, 0, 0, 123),
      endedAt: null,
      pauses: [
        { startedAt: Date.UTC(2026, 11, 2, 10, 25, 0, 123), endedAt: Date.UTC(2026, 11, 2, 10, 30) },
        { startedAt: Date.UTC(2026, 11, 2, 10, 50), endedAt: null },
      ],
      mode: 'pomodoro',
      courseId: 'c1',
      taskId: null,
    })
  })

  it('accepts the details as a one-item array too', () => {
    const session = toActiveSession(
      activeSessionRowSchema.parse({ ...row, session_details: [row.session_details] }),
    )
    expect(session.mode).toBe('pomodoro')
  })

  it('refuses an unknown mode and a broken timestamp', () => {
    const badMode = { ...row, session_details: { ...row.session_details, mode: 'x' } }
    expect(activeSessionRowSchema.safeParse(badMode).success).toBe(false)
    expect(activeSessionRowSchema.safeParse({ ...row, started_at: 'yesterday' }).success).toBe(false)
  })
})

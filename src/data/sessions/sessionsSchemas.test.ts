import { describe, expect, it } from 'vitest'
import { historyRowsSchema } from './sessionsSchemas'

const row = {
  id: 's1',
  started_at: '2026-11-10T20:30:00.123456+00:00',
  start_local: '2026-11-10T23:30:00.123456',
  end_local: '2026-11-11T00:40:00',
  study_seconds: 4200,
  is_manual: true,
  mode: 'free',
  course_id: null,
  task_id: null,
}

describe('historyRowsSchema', () => {
  it('turns a get_sessions row into the history shape, keeping started_at as text', () => {
    expect(historyRowsSchema.parse([row])).toEqual([
      {
        id: 's1',
        startedAt: '2026-11-10T20:30:00.123456+00:00',
        startLocal: '2026-11-10T23:30',
        endLocal: '2026-11-11T00:40',
        studySeconds: 4200,
        isManual: true,
        mode: 'free',
        courseId: null,
        taskId: null,
      },
    ])
  })

  it('refuses bad rows', () => {
    expect(historyRowsSchema.safeParse([{ ...row, start_local: 'soon' }]).success).toBe(false)
    expect(historyRowsSchema.safeParse([{ ...row, started_at: 'soon' }]).success).toBe(false)
    expect(historyRowsSchema.safeParse([{ ...row, mode: 'walk' }]).success).toBe(false)
    expect(historyRowsSchema.safeParse([{ ...row, study_seconds: -1 }]).success).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'
import { todayTasks, TODAY_TASKS_MAX } from './todayTasks'

// Today = 2026-12-03 in Istanbul: 2026-12-02T21:00Z … 2026-12-03T21:00Z.
const today = { dayStartedAt: Date.parse('2026-12-02T21:00:00Z'), dayEndsAt: Date.parse('2026-12-03T21:00:00Z') }

const course = (id: string, archived = false) => ({
  id,
  archived_at: archived ? '2026-12-01T10:00:00Z' : null,
  created_at: '2026-11-01T10:00:00Z',
})
const task = (id: string, courseId: string | null, doneAt: string | null = null, created = '2026-11-20T10:00:00Z') => ({
  id,
  course_id: courseId,
  done_at: doneAt,
  created_at: created,
})

const ids = (r: { shown: { id: string }[] }) => r.shown.map((t) => t.id)

describe('todayTasks (task 038-v2, #67)', () => {
  it('shows open tasks and tasks done today, open first', () => {
    const r = todayTasks(
      [course('c1')],
      [
        task('done', 'c1', '2026-12-03T08:00:00Z'),
        task('open', 'c1', null, '2026-11-20T10:00:00Z'),
        task('free', null, null, '2026-11-21T10:00:00Z'),
      ],
      today,
    )
    expect(ids(r)).toEqual(['open', 'free', 'done'])
    expect(r.more).toBe(0)
  })

  it('hides tasks done before today, at the bounds included correctly', () => {
    const r = todayTasks(
      [],
      [
        task('yesterday', null, '2026-12-02T20:59:59Z'),
        task('atMidnight', null, '2026-12-02T21:00:00Z'),
        task('tomorrow', null, '2026-12-03T21:00:00Z'),
      ],
      today,
    )
    expect(ids(r)).toEqual(['atMidnight'])
  })

  it('hides the tasks of archived courses, open or done today', () => {
    const r = todayTasks(
      [course('active'), course('old', true)],
      [task('a', 'active'), task('b', 'old'), task('c', 'old', '2026-12-03T08:00:00Z')],
      today,
    )
    expect(ids(r)).toEqual(['a'])
  })

  it('a task whose course is unknown counts as without a course (shown)', () => {
    expect(ids(todayTasks([], [task('x', 'gone')], today))).toEqual(['x'])
  })

  it(`shows at most ${TODAY_TASKS_MAX} and counts the rest`, () => {
    const many = Array.from({ length: 9 }, (_, i) => task(`t${i}`, null, null, `2026-11-2${i}T10:00:00Z`))
    const r = todayTasks([], many, today)
    expect(r.shown).toHaveLength(6)
    expect(ids(r)[0]).toBe('t0') // oldest first
    expect(r.more).toBe(3)
  })

  it('nothing for today: an empty list', () => {
    expect(todayTasks([], [], today)).toEqual({ shown: [], more: 0 })
  })
})

import { describe, expect, it } from 'vitest'
import type { Task } from './coursesSchemas'
import { withPendingTaskDone } from './pendingTaskDone'

const AT = Date.UTC(2026, 11, 5, 10, 0, 0)

function task(id: string, done_at: string | null = null): Task {
  return { id, course_id: null, title: id, done_at, created_at: '2026-12-01T00:00:00.000Z' }
}

describe('withPendingTaskDone', () => {
  it('returns the same list when nothing is pending', () => {
    const tasks = [task('a')]
    expect(withPendingTaskDone(tasks, [])).toBe(tasks)
  })

  it('shows a pending "done" on an open task from the server (the refetch case)', () => {
    const result = withPendingTaskDone([task('a'), task('b')], [{ id: 'a', done: true, submittedAt: AT }])
    expect(result[0]!.done_at).toBe(new Date(AT).toISOString())
    expect(result[1]!.done_at).toBeNull()
  })

  it('shows a pending "not done" on a done task', () => {
    const result = withPendingTaskDone([task('a', '2026-12-04T09:00:00.000Z')], [
      { id: 'a', done: false, submittedAt: AT },
    ])
    expect(result[0]!.done_at).toBeNull()
  })

  it('keeps the server row and the same list when it already agrees', () => {
    const tasks = [task('a', '2026-12-04T09:00:00.000Z')]
    const result = withPendingTaskDone(tasks, [{ id: 'a', done: true, submittedAt: AT }])
    expect(result).toBe(tasks)
    expect(result[0]!.done_at).toBe('2026-12-04T09:00:00.000Z')
  })

  it('lets the latest write to a task win, whatever the order', () => {
    const writes = [
      { id: 'a', done: false, submittedAt: AT + 1 },
      { id: 'a', done: true, submittedAt: AT },
    ]
    expect(withPendingTaskDone([task('a')], writes)[0]!.done_at).toBeNull()
    expect(withPendingTaskDone([task('a')], [...writes].reverse())[0]!.done_at).toBeNull()
  })

  it('ignores a write for a task that is not in the list', () => {
    const tasks = [task('a')]
    expect(withPendingTaskDone(tasks, [{ id: 'gone', done: true, submittedAt: AT }])).toBe(tasks)
  })
})

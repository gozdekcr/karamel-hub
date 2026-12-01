import { describe, expect, it } from 'vitest'
import { groupCourses, sortTasks, type CourseLike, type TaskLike } from './taskList'

const course = (id: string, created: string, archived: string | null = null): CourseLike => ({
  id,
  created_at: `2026-12-01T${created}:00Z`,
  archived_at: archived && `2026-12-01T${archived}:00Z`,
})
const task = (
  id: string,
  courseId: string | null,
  created: string,
  done: string | null = null,
): TaskLike => ({
  id,
  course_id: courseId,
  created_at: `2026-12-01T${created}:00Z`,
  done_at: done && `2026-12-01T${done}:00Z`,
})
const ids = (rows: { id: string }[]) => rows.map((row) => row.id)

describe('sortTasks', () => {
  it('puts open tasks first, oldest first, then done tasks, most recently done last', () => {
    const tasks = [
      task('done-late', null, '08:00', '12:00'),
      task('open-new', null, '10:00'),
      task('done-early', null, '09:00', '11:00'),
      task('open-old', null, '07:00'),
    ]
    expect(ids(sortTasks(tasks))).toEqual(['open-old', 'open-new', 'done-early', 'done-late'])
  })

  it('reopening a task moves it back among the open ones by its creation time', () => {
    const tasks = [task('a', null, '07:00', '09:00'), task('b', null, '08:00')]
    expect(ids(sortTasks(tasks))).toEqual(['b', 'a'])
    expect(ids(sortTasks([{ ...tasks[0]!, done_at: null }, tasks[1]!]))).toEqual(['a', 'b'])
  })

  it('does not change the input', () => {
    const tasks = [task('b', null, '08:00'), task('a', null, '07:00')]
    sortTasks(tasks)
    expect(ids(tasks)).toEqual(['b', 'a'])
  })
})

describe('groupCourses', () => {
  const courses = [
    course('math', '09:00'),
    course('old-1', '07:00', '10:00'),
    course('physics', '08:00'),
    course('old-2', '06:00', '11:00'),
  ]
  const tasks = [
    task('m1', 'math', '09:30'),
    task('p1', 'physics', '08:30', '09:00'),
    task('p2', 'physics', '08:40'),
    task('o1', 'old-1', '07:30'),
    task('free', null, '12:00'),
    task('orphan', 'unknown-course', '12:30'),
  ]
  const groups = groupCourses(courses, tasks)

  it('lists active courses oldest first, each with its sorted tasks', () => {
    expect(groups.active.map((g) => g.course.id)).toEqual(['physics', 'math'])
    expect(ids(groups.active[0]!.tasks)).toEqual(['p2', 'p1'])
    expect(ids(groups.active[1]!.tasks)).toEqual(['m1'])
  })

  it('keeps tasks without a known course in their own group', () => {
    expect(ids(groups.withoutCourse)).toEqual(['free', 'orphan'])
  })

  it('lists archived courses most recently archived first and hides their tasks', () => {
    expect(ids(groups.archived)).toEqual(['old-2', 'old-1'])
    const shown = [...groups.active.flatMap((g) => g.tasks), ...groups.withoutCourse]
    expect(ids(shown)).not.toContain('o1')
  })

  it('handles no data', () => {
    expect(groupCourses([], [])).toEqual({ active: [], withoutCourse: [], archived: [] })
  })
})

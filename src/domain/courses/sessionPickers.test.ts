import { describe, expect, it } from 'vitest'
import { chooseCourse, chooseTask, courseOptions, taskOptions, type Links } from './sessionPickers'

const courses = [
  { id: 'calc', archived_at: null },
  { id: 'phys', archived_at: null },
  { id: 'old', archived_at: '2026-10-01T00:00:00Z' },
]
const tasks = [
  { id: 'calc-open', course_id: 'calc', done_at: null },
  { id: 'calc-done', course_id: 'calc', done_at: '2026-11-01T00:00:00Z' },
  { id: 'phys-open', course_id: 'phys', done_at: null },
  { id: 'old-open', course_id: 'old', done_at: null },
  { id: 'free-open', course_id: null, done_at: null },
]
const none: Links = { courseId: null, taskId: null }
const ids = (rows: readonly { id: string }[]) => rows.map((row) => row.id)

describe('courseOptions', () => {
  it('offers active courses only', () => {
    expect(ids(courseOptions(courses, none))).toEqual(['calc', 'phys'])
  })

  it("keeps the session's archived course", () => {
    expect(ids(courseOptions(courses, { courseId: 'old', taskId: null }))).toEqual(['calc', 'phys', 'old'])
  })
})

describe('taskOptions', () => {
  it('with no course: open tasks of active courses and tasks without a course', () => {
    expect(ids(taskOptions(courses, tasks, none, null))).toEqual(['calc-open', 'phys-open', 'free-open'])
  })

  it('with a course: only its open tasks', () => {
    expect(ids(taskOptions(courses, tasks, none, 'calc'))).toEqual(['calc-open'])
  })

  it("keeps the session's done task next to its course", () => {
    const current = { courseId: 'calc', taskId: 'calc-done' }
    expect(ids(taskOptions(courses, tasks, current, 'calc'))).toEqual(['calc-open', 'calc-done'])
    expect(ids(taskOptions(courses, tasks, current, 'phys'))).toEqual(['phys-open'])
  })

  it("offers the tasks of the session's archived course", () => {
    const current = { courseId: 'old', taskId: 'old-open' }
    expect(ids(taskOptions(courses, tasks, current, 'old'))).toEqual(['old-open'])
  })

  it("keeps a current task that moved to another course next to the session's course", () => {
    const moved = [...tasks, { id: 'moved', course_id: 'phys', done_at: null }]
    const current = { courseId: 'calc', taskId: 'moved' }
    expect(ids(taskOptions(courses, moved, current, 'calc'))).toEqual(['calc-open', 'moved'])
  })
})

describe('chooseCourse and chooseTask', () => {
  it('a new course keeps only a task of that course', () => {
    expect(chooseCourse({ courseId: null, taskId: 'calc-open' }, 'calc', tasks)).toEqual({ courseId: 'calc', taskId: 'calc-open' })
    expect(chooseCourse({ courseId: 'calc', taskId: 'calc-open' }, 'phys', tasks)).toEqual({ courseId: 'phys', taskId: null })
    expect(chooseCourse({ courseId: null, taskId: 'free-open' }, 'calc', tasks)).toEqual({ courseId: 'calc', taskId: null })
    expect(chooseCourse({ courseId: 'calc', taskId: 'calc-open' }, null, tasks)).toEqual({ courseId: null, taskId: null })
  })

  it('a task brings its course; a task without a course clears it', () => {
    expect(chooseTask(none, 'phys-open', tasks)).toEqual({ courseId: 'phys', taskId: 'phys-open' })
    expect(chooseTask({ courseId: 'calc', taskId: null }, 'free-open', tasks)).toEqual({ courseId: null, taskId: 'free-open' })
  })

  it('no task keeps the course; an unknown task changes nothing', () => {
    expect(chooseTask({ courseId: 'calc', taskId: 'calc-open' }, null, tasks)).toEqual({ courseId: 'calc', taskId: null })
    expect(chooseTask({ courseId: 'calc', taskId: null }, 'gone', tasks)).toEqual({ courseId: 'calc', taskId: null })
  })
})

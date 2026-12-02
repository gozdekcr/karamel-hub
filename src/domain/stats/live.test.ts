import { describe, expect, it } from 'vitest'
import { sortCourseRows, withLiveCourse, withLiveDay, type CourseRow } from './live'

const row = (courseId: string | null, name: string | null, seconds: number, archived = false): CourseRow => ({
  courseId,
  name,
  archived,
  studySeconds: seconds,
  minutes: Math.floor(seconds / 60),
})

describe('withLiveDay (D5)', () => {
  it("replaces only today's minutes", () => {
    const days = [
      { day: '2026-12-01', minutes: 10 },
      { day: '2026-12-02', minutes: 20 },
    ]
    expect(withLiveDay(days, '2026-12-02', 45)).toEqual([
      { day: '2026-12-01', minutes: 10 },
      { day: '2026-12-02', minutes: 45 },
    ])
  })
})

describe('sortCourseRows (D3)', () => {
  it('puts the largest first and "No course" last, even when it is the largest', () => {
    const rows = [row(null, null, 9000), row('a', 'Art', 600), row('b', 'Bio', 1200)]
    expect(sortCourseRows(rows).map((r) => r.courseId)).toEqual(['b', 'a', null])
  })
})

describe('withLiveCourse (D5)', () => {
  const rows = [row('a', 'Art', 1200), row(null, null, 600)]

  it("adds the live part to the session's course, seconds first, then rounded down", () => {
    const next = withLiveCourse(rows, { courseId: 'a', ms: 59_000, course: null })
    expect(next[0]).toMatchObject({ courseId: 'a', minutes: 20 }) // 1259 s → 20
    const more = withLiveCourse([row('a', 'Art', 1230)], { courseId: 'a', ms: 30_000, course: null })
    expect(more[0]).toMatchObject({ minutes: 21 }) // 1260 s → 21
  })

  it('adds to "No course" for a session without a course', () => {
    const next = withLiveCourse(rows, { courseId: null, ms: 600_000, course: null })
    expect(next.find((r) => r.courseId === null)?.minutes).toBe(20)
  })

  it('creates a row for a course with no finished time yet, and re-sorts', () => {
    const next = withLiveCourse(rows, {
      courseId: 'c',
      ms: 3_600_000,
      course: { name: 'Chem', archived: false },
    })
    expect(next.map((r) => r.courseId)).toEqual(['c', 'a', null])
    expect(next[0]).toMatchObject({ name: 'Chem', minutes: 60 })
  })

  it('leaves a new row out below one minute, and an unknown course out', () => {
    expect(withLiveCourse(rows, { courseId: 'c', ms: 30_000, course: { name: 'C', archived: false } })).toHaveLength(2)
    expect(withLiveCourse(rows, { courseId: 'x', ms: 600_000, course: null })).toHaveLength(2)
  })

  it('changes nothing without live time', () => {
    expect(withLiveCourse(rows, { courseId: 'a', ms: 0, course: null })).toEqual(rows)
  })
})

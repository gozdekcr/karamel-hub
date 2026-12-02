import type { IsoDate } from './calendarDate'
import type { DayMinutes } from './totals'

// The running session's part of today, added to the SQL values of the Statistics screen
// (task 037-v2, D5; ADR-0036). SQL counts finished sessions only (K3); today's live part
// comes from domain/stats/today.ts (liveTodayMs, todayMinutes), with the server clock.

/** The day list with today's minutes replaced by `todayMinutes` (SQL + live part). */
export function withLiveDay(
  days: readonly DayMinutes[],
  today: IsoDate,
  todayMinutes: number,
): DayMinutes[] {
  return days.map((d) => (d.day === today ? { ...d, minutes: todayMinutes } : d))
}

/** One row of the per-course list; courseId null = "No course". */
export type CourseRow = {
  courseId: string | null
  name: string | null
  archived: boolean
  studySeconds: number
  minutes: number
}

/** Largest first, ties by name; "No course" always last (D3). */
export function sortCourseRows(rows: readonly CourseRow[]): CourseRow[] {
  return [...rows].sort((a, b) => {
    if ((a.courseId === null) !== (b.courseId === null)) return a.courseId === null ? 1 : -1
    if (a.studySeconds !== b.studySeconds) return b.studySeconds - a.studySeconds
    return (a.name ?? '').localeCompare(b.name ?? '')
  })
}

/**
 * The rows with the running session's live milliseconds added to its course (or to "No
 * course"). A course without a row yet gets one, with its name from `course` (null when the
 * course is unknown: then the time is not shown). Minutes are rounded down from the seconds
 * plus the live part (K2); rows below one minute are left out, like in SQL.
 */
export function withLiveCourse(
  rows: readonly CourseRow[],
  live: { courseId: string | null; ms: number; course: { name: string; archived: boolean } | null },
): CourseRow[] {
  const liveSeconds = Math.max(0, live.ms) / 1000
  if (liveSeconds === 0) return [...rows]
  const index = rows.findIndex((row) => row.courseId === live.courseId)
  let next: CourseRow[]
  if (index >= 0) {
    next = rows.map((row, i) => (i === index ? { ...row, studySeconds: row.studySeconds + liveSeconds } : row))
  } else if (live.courseId === null) {
    next = [...rows, { courseId: null, name: null, archived: false, studySeconds: liveSeconds, minutes: 0 }]
  } else if (live.course) {
    next = [
      ...rows,
      { courseId: live.courseId, name: live.course.name, archived: live.course.archived, studySeconds: liveSeconds, minutes: 0 },
    ]
  } else {
    return [...rows]
  }
  return sortCourseRows(
    next
      .map((row) => ({ ...row, minutes: Math.floor(row.studySeconds / 60) }))
      .filter((row) => row.minutes >= 1),
  )
}

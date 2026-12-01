// How the Courses and tasks page arranges its data (UI_UX.md §2.3, task 023). Pure TypeScript
// (ADR-0002): the row types are structural, so data/ rows fit without an import.

export type CourseLike = { id: string; archived_at: string | null; created_at: string }
export type TaskLike = {
  id: string
  course_id: string | null
  done_at: string | null
  created_at: string
}

const time = (value: string) => Date.parse(value)

/** Open tasks first (oldest first), then done tasks (the most recently done last). */
export function sortTasks<T extends TaskLike>(tasks: readonly T[]): T[] {
  const open = tasks
    .filter((task) => task.done_at === null)
    .sort((a, b) => time(a.created_at) - time(b.created_at) || a.id.localeCompare(b.id))
  const done = tasks
    .filter((task) => task.done_at !== null)
    .sort((a, b) => time(a.done_at!) - time(b.done_at!) || a.id.localeCompare(b.id))
  return [...open, ...done]
}

export type CourseGroups<C, T> = {
  /** Active courses, oldest first, each with its sorted tasks. */
  active: { course: C; tasks: T[] }[]
  /** Tasks without a course (or whose course is unknown), sorted. */
  withoutCourse: T[]
  /** Archived courses, most recently archived first. Their tasks are hidden with them. */
  archived: C[]
}

export function groupCourses<C extends CourseLike, T extends TaskLike>(
  courses: readonly C[],
  tasks: readonly T[],
): CourseGroups<C, T> {
  const byCreated = [...courses].sort(
    (a, b) => time(a.created_at) - time(b.created_at) || a.id.localeCompare(b.id),
  )
  const known = new Set(courses.map((course) => course.id))
  const active = byCreated
    .filter((course) => course.archived_at === null)
    .map((course) => ({
      course,
      tasks: sortTasks(tasks.filter((task) => task.course_id === course.id)),
    }))
  const withoutCourse = sortTasks(
    tasks.filter((task) => task.course_id === null || !known.has(task.course_id)),
  )
  const archived = byCreated
    .filter((course) => course.archived_at !== null)
    .sort((a, b) => time(b.archived_at!) - time(a.archived_at!))
  return { active, withoutCourse, archived }
}

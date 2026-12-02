import { sortTasks, type CourseLike, type TaskLike } from './taskList'

// Home's "Today's tasks" (UI_UX.md §2.2, #67, task 038-v2): open tasks plus the tasks done
// today. Tasks have no due date in the first version. Tasks of archived courses are hidden,
// as on the Courses page (task 038-v2). A task whose course is not in the list is treated as
// a task without a course, like groupCourses does.

/** Today in the user's timezone, from get_today (epoch ms; ADR-0036). */
export type TodayBounds = { dayStartedAt: number; dayEndsAt: number }

/** At most this many tasks on the card; the rest are counted for "+N more tasks". */
export const TODAY_TASKS_MAX = 6

export type TodayTasks<T> = { shown: T[]; more: number }

function doneToday(task: TaskLike, today: TodayBounds): boolean {
  if (task.done_at === null) return false
  const at = Date.parse(task.done_at)
  return at >= today.dayStartedAt && at < today.dayEndsAt
}

export function todayTasks<T extends TaskLike>(
  courses: readonly CourseLike[],
  tasks: readonly T[],
  today: TodayBounds,
  max: number = TODAY_TASKS_MAX,
): TodayTasks<T> {
  const archived = new Set(courses.filter((c) => c.archived_at !== null).map((c) => c.id))
  const visible = tasks.filter(
    (task) =>
      !(task.course_id !== null && archived.has(task.course_id)) &&
      (task.done_at === null || doneToday(task, today)),
  )
  // Open tasks first (oldest first), then the ones done today.
  const sorted = sortTasks(visible)
  return { shown: sorted.slice(0, max), more: Math.max(0, sorted.length - max) }
}

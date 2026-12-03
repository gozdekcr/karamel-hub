// Course and task pickers of the session form (P2-07, K8; UI_UX.md §2.4, §3.3). Same rules as
// the timer card: active courses; open tasks of active courses and tasks without a course;
// with a course chosen only its tasks; choosing a task chooses its course too. A session's task
// must belong to its course (DATABASE.md §3, task 042-v3).
// For an existing session, its current course and task are always offered, even when the
// course is archived or the task done, so opening the form never changes them silently.

export type PickerCourse = { id: string; archived_at: unknown }
export type PickerTask = { id: string; course_id: string | null; done_at: unknown }

export type Links = { courseId: string | null; taskId: string | null }

export function courseOptions<C extends PickerCourse>(courses: readonly C[], current: Links): C[] {
  return courses.filter((course) => course.archived_at === null || course.id === current.courseId)
}

export function taskOptions<C extends PickerCourse, T extends PickerTask>(
  courses: readonly C[],
  tasks: readonly T[],
  current: Links,
  chosenCourseId: string | null,
): T[] {
  const offered = new Set(courseOptions(courses, current).map((course) => course.id))
  return tasks.filter((task) => {
    if (task.id === current.taskId) {
      // The current task stays next to the current course, even if it moved since.
      return chosenCourseId === null || chosenCourseId === current.courseId || task.course_id === chosenCourseId
    }
    if (task.done_at !== null) return false
    if (task.course_id !== null && !offered.has(task.course_id)) return false
    return chosenCourseId === null || task.course_id === chosenCourseId
  })
}

/** A new course: its task is kept only if it belongs to that course. */
export function chooseCourse<T extends PickerTask>(links: Links, courseId: string | null, tasks: readonly T[]): Links {
  const task = tasks.find((option) => option.id === links.taskId)
  const keep = task !== undefined && courseId !== null && task.course_id === courseId
  return { courseId, taskId: keep ? links.taskId : null }
}

/** A new task brings its course (none for a task without a course); no task keeps the course. */
export function chooseTask<T extends PickerTask>(links: Links, taskId: string | null, tasks: readonly T[]): Links {
  if (taskId === null) return { courseId: links.courseId, taskId: null }
  const task = tasks.find((option) => option.id === taskId)
  if (!task) return links
  return { courseId: task.course_id, taskId }
}

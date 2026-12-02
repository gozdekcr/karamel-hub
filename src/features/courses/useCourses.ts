import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  addCourse,
  addTask,
  deleteTask,
  renameCourse,
  setCourseArchived,
  updateTask,
} from '@/data/courses/courses'
import {
  COURSE_NAME_MAX,
  TASK_TITLE_MAX,
  type CourseErrorCode,
} from '@/data/courses/coursesSchemas'
import { COURSES_KEY, TASKS_KEY, useSetTaskDone } from '@/data/courses/useCourses'

// Writes of the Courses and tasks page (ADR-0009). Every write refetches both lists; they
// are small and only the user's own rows (RLS). The lists themselves and marking a task done
// are shared hooks in data/courses (task 038-v2).

function useWrite<Args extends unknown[]>(write: (...args: Args) => Promise<void>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (args: Args) => write(...args),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: COURSES_KEY }),
        queryClient.invalidateQueries({ queryKey: TASKS_KEY }),
      ]),
  })
}

export function useCourseWrites() {
  return {
    addCourse: useWrite(addCourse),
    renameCourse: useWrite(renameCourse),
    setCourseArchived: useWrite(setCourseArchived),
    addTask: useWrite(addTask),
    updateTask: useWrite(updateTask),
    setTaskDone: useSetTaskDone(),
    deleteTask: useWrite(deleteTask),
  }
}

/** Turns an error code into translated text with the right limit filled in. */
export function useCourseErrorText() {
  const { t } = useTranslation('courses')
  return (code: CourseErrorCode | null | undefined): string | undefined => {
    if (!code) return undefined
    const max = code.startsWith('title') ? TASK_TITLE_MAX : COURSE_NAME_MAX
    return t(`errors.${code}`, { max })
  }
}

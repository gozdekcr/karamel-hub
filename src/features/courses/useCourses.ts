import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  addCourse,
  addTask,
  deleteTask,
  listCourses,
  listTasks,
  renameCourse,
  setCourseArchived,
  setTaskDone,
  updateTask,
} from '@/data/courses/courses'
import {
  COURSE_NAME_MAX,
  TASK_TITLE_MAX,
  type CourseErrorCode,
  type Task,
} from '@/data/courses/coursesSchemas'

// Server state for the Courses and tasks page (ADR-0009). Every write refetches both lists;
// they are small and only the user's own rows (RLS).

const COURSES_KEY = ['courses'] as const
const TASKS_KEY = ['tasks'] as const

export function useCourses() {
  return useQuery({ queryKey: COURSES_KEY, queryFn: listCourses })
}

export function useTasks() {
  return useQuery({ queryKey: TASKS_KEY, queryFn: listTasks })
}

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

// Marking a task done shows at once (optimistic update); a failed write puts it back.
function useSetTaskDone() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ([id, done]: [id: string, done: boolean]) => setTaskDone(id, done),
    onMutate: async ([id, done]) => {
      await queryClient.cancelQueries({ queryKey: TASKS_KEY })
      const previous = queryClient.getQueryData<Task[]>(TASKS_KEY)
      queryClient.setQueryData<Task[]>(TASKS_KEY, (tasks) =>
        tasks?.map((task) =>
          task.id === id ? { ...task, done_at: done ? new Date().toISOString() : null } : task,
        ),
      )
      return { previous }
    },
    onError: (_error, _args, context) => {
      if (context?.previous) queryClient.setQueryData(TASKS_KEY, context.previous)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: TASKS_KEY }),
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

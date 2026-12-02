import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { listCourses, listTasks, setTaskDone } from './courses'
import type { Task } from './coursesSchemas'

// The course and task lists, shared by the Courses page, the timer's pickers, Statistics and
// Home (ADR-0034; gathered here in task 038-v2). Every feature uses these keys, so one write
// refreshes them everywhere. Both lists are small and hold only the user's own rows (RLS).

export const COURSES_KEY = ['courses'] as const
export const TASKS_KEY = ['tasks'] as const

export function useCourses() {
  return useQuery({ queryKey: COURSES_KEY, queryFn: listCourses })
}

export function useTasks() {
  return useQuery({ queryKey: TASKS_KEY, queryFn: listTasks })
}

/** Marking a task done shows at once (optimistic update); a failed write puts it back. */
export function useSetTaskDone() {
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

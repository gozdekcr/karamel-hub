import { useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { listCourses, listTasks, setTaskDone } from './courses'
import type { Task } from './coursesSchemas'
import { withPendingTaskDone, type PendingTaskDone } from './pendingTaskDone'

// The course and task lists, shared by the Courses page, the timer's pickers, Statistics and
// Home (ADR-0034; gathered here in task 038-v2). Every feature uses these keys, so one write
// refreshes them everywhere. Both lists are small and hold only the user's own rows (RLS).

export const COURSES_KEY = ['courses'] as const
export const TASKS_KEY = ['tasks'] as const

export function useCourses() {
  return useQuery({ queryKey: COURSES_KEY, queryFn: listCourses })
}

const SET_TASK_DONE_KEY = ['setTaskDone'] as const
type SetTaskDoneArgs = [id: string, done: boolean]

/** The task list, with any pending "done" writes already shown (see `pendingTaskDone`). */
export function useTasks() {
  const pending = useMutationState({
    filters: { mutationKey: SET_TASK_DONE_KEY, status: 'pending' },
    select: (mutation): PendingTaskDone => {
      const [id, done] = mutation.state.variables as SetTaskDoneArgs
      return { id, done, submittedAt: mutation.state.submittedAt }
    },
  })
  const select = useCallback((tasks: Task[]) => withPendingTaskDone(tasks, pending), [pending])
  return useQuery({ queryKey: TASKS_KEY, queryFn: listTasks, select })
}

/**
 * Marking a task done shows at once and stays shown until the list is refetched, even if
 * another refetch answers in between (task 060: the earlier optimistic cache update was
 * overwritten by such a refetch). A failed write stops being pending, which puts it back.
 * `onSettled` returns the refetch, so the write stays pending until fresh data is there.
 */
export function useSetTaskDone() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: SET_TASK_DONE_KEY,
    mutationFn: ([id, done]: SetTaskDoneArgs) => setTaskDone(id, done),
    onSettled: () => queryClient.invalidateQueries({ queryKey: TASKS_KEY }),
  })
}

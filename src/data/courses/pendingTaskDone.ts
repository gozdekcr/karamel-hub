import type { Task } from './coursesSchemas'

// Marking a task done while the write is still pending (task 060). The pending writes are laid
// over the task list each time it is read, so a refetch that answers during the write (another
// write's refresh, for example) cannot show the task as open again. A failed write simply stops
// being pending, which puts the server's value back.

export interface PendingTaskDone {
  id: string
  done: boolean
  /** When the write was sent (ms since epoch); becomes `done_at` while pending. */
  submittedAt: number
}

/** The task list with the pending writes applied; the same array when nothing changes. */
export function withPendingTaskDone(tasks: Task[], pending: readonly PendingTaskDone[]): Task[] {
  if (pending.length === 0) return tasks
  // The latest write to a task wins.
  const latest = new Map<string, PendingTaskDone>()
  for (const write of pending) {
    const seen = latest.get(write.id)
    if (!seen || write.submittedAt >= seen.submittedAt) latest.set(write.id, write)
  }
  let changed = false
  const result = tasks.map((task) => {
    const write = latest.get(task.id)
    if (!write || write.done === (task.done_at !== null)) return task
    changed = true
    return { ...task, done_at: write.done ? new Date(write.submittedAt).toISOString() : null }
  })
  return changed ? result : tasks
}

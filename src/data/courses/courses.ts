import '@/data/zodConfig'
import { z } from 'zod'
import { requireUserId } from '@/data/currentUser'
import { supabase } from '@/data/supabase'
import { CourseWriteError, mapCourseWriteError, type DatabaseErrorLike } from './coursesErrors'
import { courseSchema, taskSchema, type Course, type Task } from './coursesSchemas'

// Reads and direct writes of the user's own courses and tasks (DATABASE.md §4: self only).
// Reads filter by the user's id explicitly: RLS is for security, not a filter (task 049). Inputs are validated by the caller with the
// Zod schemas in coursesSchemas.ts.

const COURSE_COLUMNS = 'id, name, archived_at, created_at'
const TASK_COLUMNS = 'id, course_id, title, done_at, created_at'

function fail(error: DatabaseErrorLike): never {
  throw new CourseWriteError(mapCourseWriteError(error))
}

async function currentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getSession()
  const id = data.session?.user.id
  if (error || !id) throw new CourseWriteError('unknown')
  return id
}

/** All courses, archived ones included, oldest first. */
export async function listCourses(): Promise<Course[]> {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('courses')
    .select(COURSE_COLUMNS)
    .eq('user_id', userId)
    .order('created_at')
    .order('id')
  if (error) throw error
  return z.array(courseSchema).parse(data)
}

/** All tasks, oldest first; the screen groups and orders them. */
export async function listTasks(): Promise<Task[]> {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('tasks')
    .select(TASK_COLUMNS)
    .eq('user_id', userId)
    .order('created_at')
    .order('id')
  if (error) throw error
  return z.array(taskSchema).parse(data)
}

export async function addCourse(name: string): Promise<void> {
  const { error } = await supabase.from('courses').insert({ user_id: await currentUserId(), name })
  if (error) fail(error)
}

export async function renameCourse(id: string, name: string): Promise<void> {
  const { error } = await supabase.from('courses').update({ name }).eq('id', id)
  if (error) fail(error)
}

/** Archives (hidden from pickers, kept for statistics) or restores a course. */
export async function setCourseArchived(id: string, archived: boolean): Promise<void> {
  const archived_at = archived ? new Date().toISOString() : null
  const { error } = await supabase.from('courses').update({ archived_at }).eq('id', id)
  if (error) fail(error)
}

export async function addTask(title: string, courseId: string | null): Promise<void> {
  const { error } = await supabase
    .from('tasks')
    .insert({ user_id: await currentUserId(), title, course_id: courseId })
  if (error) fail(error)
}

export async function updateTask(
  id: string,
  changes: { title: string; courseId: string | null },
): Promise<void> {
  const { error } = await supabase
    .from('tasks')
    .update({ title: changes.title, course_id: changes.courseId })
    .eq('id', id)
  if (error) fail(error)
}

export async function setTaskDone(id: string, done: boolean): Promise<void> {
  const done_at = done ? new Date().toISOString() : null
  const { error } = await supabase.from('tasks').update({ done_at }).eq('id', id)
  if (error) fail(error)
}

export async function deleteTask(id: string): Promise<void> {
  const { error } = await supabase.from('tasks').delete().eq('id', id)
  if (error) fail(error)
}

import '@/data/zodConfig'
import { z } from 'zod'

// Courses and tasks (P1-07, P1-08). Form validation repeats the database limits (task 022):
// course name 1–50, task title 1–200 characters, trimmed. Rows from the network are parsed
// before they reach the UI (ARCHITECTURE.md §2).

export const COURSE_NAME_MAX = 50
export const TASK_TITLE_MAX = 200

// Error codes double as i18n keys under "courses:errors.*" (ADR-0010).
export const COURSE_ERROR_CODES = [
  'nameRequired',
  'nameTooLong',
  'nameTaken',
  'titleRequired',
  'titleTooLong',
  'unknown',
] as const
export type CourseErrorCode = (typeof COURSE_ERROR_CODES)[number]

export function isCourseErrorCode(value: string): value is CourseErrorCode {
  return (COURSE_ERROR_CODES as readonly string[]).includes(value)
}

const code = (c: CourseErrorCode) => ({ error: c })

export const courseNameSchema = z
  .string()
  .trim()
  .min(1, code('nameRequired'))
  .max(COURSE_NAME_MAX, code('nameTooLong'))

export const taskTitleSchema = z
  .string()
  .trim()
  .min(1, code('titleRequired'))
  .max(TASK_TITLE_MAX, code('titleTooLong'))

/** The first error code of a failed parse. */
export function firstErrorCode(error: z.ZodError): CourseErrorCode {
  const message = error.issues[0]?.message ?? ''
  return isCourseErrorCode(message) ? message : 'unknown'
}

/**
 * The same comparison as the unique index on courses(user_id, lower(name)): trimmed and
 * lower-cased. JavaScript's toLowerCase turns "İ" into "i̇" like the database does
 * (OPEN_QUESTIONS #84), so both sides agree.
 */
export function courseNameKey(name: string): string {
  return name.trim().toLowerCase()
}

const timestamp = z.string().min(1)

export const courseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  archived_at: timestamp.nullable(),
  created_at: timestamp,
})
export type Course = z.infer<typeof courseSchema>

export const taskSchema = z.object({
  id: z.uuid(),
  course_id: z.uuid().nullable(),
  title: z.string(),
  done_at: timestamp.nullable(),
  created_at: timestamp,
})
export type Task = z.infer<typeof taskSchema>

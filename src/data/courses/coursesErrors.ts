import type { CourseErrorCode } from './coursesSchemas'

// Maps a database error from a course or task write to an error code for the UI. Raw
// database messages are never shown (UI_UX.md §5).
export type DatabaseErrorLike = { code?: string | undefined }

export function mapCourseWriteError(error: DatabaseErrorLike): CourseErrorCode {
  switch (error.code) {
    case '23505': // unique index courses(user_id, lower(name))
      return 'nameTaken'
    default:
      // 23514 (length CHECKs) cannot happen after the Zod check; anything else is unexpected.
      return 'unknown'
  }
}

/** Thrown by the write functions; carries the code for the UI. */
export class CourseWriteError extends Error {
  readonly code: CourseErrorCode
  constructor(code: CourseErrorCode) {
    super(code)
    this.name = 'CourseWriteError'
    this.code = code
  }
}

export function errorCodeOf(error: unknown): CourseErrorCode {
  return error instanceof CourseWriteError ? error.code : 'unknown'
}

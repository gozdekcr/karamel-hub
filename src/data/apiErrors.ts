// Error codes of the API functions (DATABASE.md §5): SQLSTATE P0001 with a fixed code as the
// message, raised by private.raise_api_error. The UI maps a code to an i18n key and never
// shows raw database text (UI_UX.md §5). Replaces the timer-only list of P1-12 (task 044).

export const API_ERROR_CODES = [
  'not_signed_in',
  // Timer (P1-10)
  'invalid_mode',
  'course_not_found',
  'task_not_found',
  'session_already_active',
  'no_active_session',
  'already_paused',
  'not_paused',
  'pause_time_required',
  'pause_time_not_allowed',
  'invalid_pause_time',
  'invalid_end_time',
  // Session edits (P2-06) and history (P2-07)
  'session_not_found',
  'session_active',
  'invalid_session_time',
  'session_in_future',
  'session_overlap',
  'task_course_mismatch',
  'invalid_local_time',
  // Rooms (P3-01 creator rule, P3-02 room and invite functions, task 050; P3-03 roles, task 052). The texts of
  // create and join came with P3-06 (task 055); the others come with their screens (P3-07, P3-08).
  'room_creator_not_owner',
  'invalid_room_name',
  'invalid_member_limit',
  'room_limit_reached',
  'invite_invalid',
  'room_full',
  'not_room_member',
  'not_room_owner',
  'new_creator_required',
  'new_creator_invalid',
  // Role functions (P3-03, task 052)
  'not_room_creator',
  'invalid_role',
  'target_is_self',
  'member_not_found',
  'creator_protected',
  'creator_must_hand_over',
  'member_limit_below_count',
] as const

export type ApiErrorCode = (typeof API_ERROR_CODES)[number] | 'unknown'

/**
 * The codes a user can act on, with a text in common.json → apiErrors (TR and EN). Every
 * other code is a programming error or a stale screen and reads "Something went wrong".
 */
export const USER_ERROR_CODES = [
  'course_not_found',
  'task_not_found',
  'session_not_found',
  'session_active',
  'invalid_session_time',
  'session_in_future',
  'session_overlap',
  'task_course_mismatch',
  'invalid_local_time',
  // Create room and the invite page (P3-06, task 055; report 047 §4)
  'invalid_room_name',
  'invalid_member_limit',
  'room_limit_reached',
  'invite_invalid',
  'room_full',
  // Room settings (P3-08, task 058; report 047 §4). Codes the UI never causes (target_is_self,
  // invalid_role, creator_protected, creator_must_hand_over) keep the general text.
  'not_room_member',
  'not_room_owner',
  'not_room_creator',
  'member_not_found',
  'member_limit_below_count',
  'new_creator_required',
  'new_creator_invalid',
] as const satisfies readonly ApiErrorCode[]

export type UserErrorCode = (typeof USER_ERROR_CODES)[number]

export type DatabaseErrorLike = { code?: string | undefined; message?: string | undefined }

export function mapApiError(error: DatabaseErrorLike): ApiErrorCode {
  if (error.code !== 'P0001') return 'unknown'
  const code = API_ERROR_CODES.find((known) => known === error.message)
  return code ?? 'unknown'
}

/** Thrown by the data calls; carries the code for the UI. */
export class ApiError extends Error {
  readonly code: ApiErrorCode
  constructor(code: ApiErrorCode) {
    super(code)
    this.name = 'ApiError'
    this.code = code
  }
}

export function apiErrorCodeOf(error: unknown): ApiErrorCode {
  return error instanceof ApiError ? error.code : 'unknown'
}

/** The code if the user can act on it (a text exists), otherwise null. */
export function userErrorCodeOf(error: unknown): UserErrorCode | null {
  const code = apiErrorCodeOf(error)
  return USER_ERROR_CODES.find((known) => known === code) ?? null
}

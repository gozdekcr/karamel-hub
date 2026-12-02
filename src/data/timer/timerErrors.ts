// Error codes of the timer functions (P1-10, DATABASE.md §5.1): SQLSTATE P0001 with a fixed
// code as the message. The UI maps a code to an i18n key and never shows raw database text
// (UI_UX.md §5).

export const TIMER_ERROR_CODES = [
  'not_signed_in',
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
] as const

export type TimerErrorCode = (typeof TIMER_ERROR_CODES)[number] | 'unknown'

export type DatabaseErrorLike = { code?: string | undefined; message?: string | undefined }

export function mapTimerError(error: DatabaseErrorLike): TimerErrorCode {
  if (error.code !== 'P0001') return 'unknown'
  const code = TIMER_ERROR_CODES.find((known) => known === error.message)
  return code ?? 'unknown'
}

/** Thrown by the timer calls; carries the code for the UI. */
export class TimerError extends Error {
  readonly code: TimerErrorCode
  constructor(code: TimerErrorCode) {
    super(code)
    this.name = 'TimerError'
    this.code = code
  }
}

export function timerErrorCodeOf(error: unknown): TimerErrorCode {
  return error instanceof TimerError ? error.code : 'unknown'
}

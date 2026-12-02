import type { SettingsErrorCode } from './settingsSchemas'

// Maps a database error from a profile or settings update to a code for the UI; raw database
// messages are never shown (UI_UX.md §5). The triggers of P1-04 raise check_violation (23514)
// with a fixed message for a reserved username and an unknown timezone; PostgREST passes the
// message on, not the constraint name.
export type DatabaseErrorLike = { code?: string | undefined; message?: string | undefined }

export function mapSettingsError(error: DatabaseErrorLike): SettingsErrorCode {
  if (error.code === '23505') return 'usernameTaken' // profiles.username is unique
  if (error.code === '23514') {
    if (error.message === 'username is reserved') return 'usernameTaken'
    if (error.message === 'timezone is not a valid IANA name') return 'timezoneInvalid'
  }
  // Other CHECKs (username format, display name length) cannot fail after the Zod checks.
  return 'unknown'
}

export class SettingsError extends Error {
  readonly code: SettingsErrorCode
  constructor(code: SettingsErrorCode) {
    super(code)
    this.name = 'SettingsError'
    this.code = code
  }
}

export function settingsErrorCodeOf(error: unknown): SettingsErrorCode {
  return error instanceof SettingsError ? error.code : 'unknown'
}

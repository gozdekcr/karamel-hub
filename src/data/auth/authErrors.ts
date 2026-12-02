import type { AuthErrorCode } from './authSchemas'

// Maps a Supabase Auth error to an error code for the UI. Raw server messages are never
// shown (UI_UX.md §5).
//
// A database error during sign-up (e.g. a username taken a moment ago, which the profiles
// trigger rejects) reaches supabase-js as HTTP 500 without its database code, so the caller
// checks the username again: 'recheckUsername'.
export type AuthErrorLike = {
  code?: string | undefined
  status?: number | undefined
  /** AuthWeakPasswordError: 'length', 'characters' or 'pwned'. */
  reasons?: readonly string[] | undefined
}

export function mapSignUpError(error: AuthErrorLike): AuthErrorCode | 'recheckUsername' {
  switch (error.code) {
    case 'user_already_exists':
    case 'email_exists':
      return 'emailTaken'
    case 'signup_disabled':
      return 'signUpsClosed'
    case 'over_request_rate_limit':
      return 'rateLimited'
    case 'weak_password':
      // Zod checks the same rules first; this covers a server rule that changed.
      return error.reasons?.includes('characters') ? 'passwordCharacters' : 'passwordTooShort'
    case 'email_address_invalid':
    case 'validation_failed':
      return 'emailInvalid'
  }
  if (error.status === 500) return 'recheckUsername'
  if (error.status === 429) return 'rateLimited'
  return 'unknown'
}

export function mapSignInError(error: AuthErrorLike): AuthErrorCode {
  switch (error.code) {
    case 'invalid_credentials':
      return 'invalidCredentials'
    case 'over_request_rate_limit':
      return 'rateLimited'
  }
  if (error.status === 400) return 'invalidCredentials'
  if (error.status === 429) return 'rateLimited'
  return 'unknown'
}

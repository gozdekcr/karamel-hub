import { describe, expect, it } from 'vitest'
import { mapSignInError, mapSignUpError } from './authErrors'

describe('mapSignUpError', () => {
  it.each([
    [{ code: 'user_already_exists', status: 422 }, 'emailTaken'],
    [{ code: 'email_exists', status: 422 }, 'emailTaken'],
    [{ code: 'signup_disabled', status: 422 }, 'signUpsClosed'],
    [{ code: 'over_request_rate_limit', status: 429 }, 'rateLimited'],
    [{ code: 'weak_password', status: 422 }, 'passwordTooShort'],
    [{ code: 'weak_password', status: 422, reasons: ['length'] }, 'passwordTooShort'],
    [{ code: 'weak_password', status: 422, reasons: ['characters'] }, 'passwordCharacters'],
    [{ status: 429 }, 'rateLimited'],
    // A database error from the sign-up trigger: supabase-js gives HTTP 500 without a code.
    [{ status: 500 }, 'recheckUsername'],
    [{ status: 0 }, 'unknown'],
  ])('%o → %s', (error, expected) => {
    expect(mapSignUpError(error)).toBe(expected)
  })
})

describe('mapSignInError', () => {
  it.each([
    [{ code: 'invalid_credentials', status: 400 }, 'invalidCredentials'],
    [{ status: 400 }, 'invalidCredentials'],
    [{ code: 'over_request_rate_limit', status: 429 }, 'rateLimited'],
    [{ status: 503 }, 'unknown'],
  ])('%o → %s', (error, expected) => {
    expect(mapSignInError(error)).toBe(expected)
  })
})

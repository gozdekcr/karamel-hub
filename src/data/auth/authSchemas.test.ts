import { describe, expect, it } from 'vitest'
import { fieldErrors, signInSchema, signUpSchema, usernameSchema } from './authSchemas'

// The username cases mirror supabase/tests/profiles_and_settings_test.sql (ADR-0033).
function usernameError(value: string) {
  const result = usernameSchema.safeParse(value)
  return result.success ? null : result.error.issues[0]?.message
}

describe('usernameSchema', () => {
  it.each(['abc', 'cagla.k', 'deniz_99', 'a.b.c', 'abc_123.xyz_456.qrst'])('accepts %s', (name) => {
    expect(usernameError(name)).toBeNull()
  })

  it('trims and lower-cases like the database', () => {
    expect(usernameSchema.parse('  Cagla.K ')).toBe('cagla.k')
  })

  it.each([
    ['ab', 'usernameTooShort'],
    ['abcdefghijklmnopqrstu', 'usernameTooLong'],
    ['çağla', 'usernameCharacters'],
    ['has space', 'usernameCharacters'],
    ['a-b-c', 'usernameCharacters'],
    ['.cagla', 'usernameDotAtEdge'],
    ['cagla.', 'usernameDotAtEdge'],
    ['ca..gla', 'usernameDoubleDot'],
  ])('rejects %s with %s', (name, code) => {
    expect(usernameError(name)).toBe(code)
  })
})

describe('signUpSchema', () => {
  const valid = { email: 'a@example.com', password: 'secret1', username: 'cagla' }

  it('accepts a valid form and trims the email', () => {
    expect(signUpSchema.parse({ ...valid, email: ' a@example.com ' }).email).toBe('a@example.com')
  })

  it('reports the first error of each field', () => {
    const result = signUpSchema.safeParse({ email: 'not-an-email', password: '12345', username: '.x' })
    expect(result.success).toBe(false)
    if (result.success) return
    expect(fieldErrors(result.error)).toEqual({
      email: 'emailInvalid',
      password: 'passwordTooShort',
      username: 'usernameTooShort',
    })
  })

  it('accepts a 6-character password and rejects one over 72', () => {
    expect(signUpSchema.safeParse({ ...valid, password: '123456' }).success).toBe(true)
    const long = signUpSchema.safeParse({ ...valid, password: 'x'.repeat(73) })
    expect(long.success ? null : fieldErrors(long.error)).toEqual({ password: 'passwordTooLong' })
  })
})

describe('signInSchema', () => {
  it('needs an email and any password', () => {
    expect(signInSchema.safeParse({ email: 'a@example.com', password: 'x' }).success).toBe(true)
    const empty = signInSchema.safeParse({ email: 'a@example.com', password: '' })
    expect(empty.success ? null : fieldErrors(empty.error)).toEqual({ password: 'passwordRequired' })
  })
})

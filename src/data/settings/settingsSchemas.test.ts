import { describe, expect, it } from 'vitest'
import { usernameSchema } from '@/data/auth/authSchemas'
import { mapSettingsError } from './settingsErrors'
import { DISPLAY_NAME_MAX, displayNameErrorCode, displayNameSchema } from './settingsSchemas'

function displayNameResult(value: string) {
  const parsed = displayNameSchema.safeParse(value)
  return parsed.success ? parsed.data : displayNameErrorCode(parsed.error)
}

describe('display name (1–30 characters after trimming, like the database CHECK)', () => {
  it('trims and accepts 1 to 30 characters, Turkish letters included', () => {
    expect(displayNameResult('  Çağla Şimşek  ')).toBe('Çağla Şimşek')
    expect(displayNameResult('a')).toBe('a')
    expect(displayNameResult('İ'.repeat(DISPLAY_NAME_MAX))).toBe('İ'.repeat(30))
  })

  it('refuses an empty name and one longer than 30 characters', () => {
    expect(displayNameResult('')).toBe('displayNameRequired')
    expect(displayNameResult('    ')).toBe('displayNameRequired')
    expect(displayNameResult('x'.repeat(31))).toBe('displayNameTooLong')
    // Surrounding spaces do not count.
    expect(displayNameResult(` ${'x'.repeat(30)} `)).toBe('x'.repeat(30))
  })
})

describe('username in settings (the sign-up rules, ADR-0033)', () => {
  it('accepts 3–20 characters and lower-cases', () => {
    expect(usernameSchema.parse(' Cagla.K ')).toBe('cagla.k')
    expect(usernameSchema.safeParse('ab').success).toBe(false)
    expect(usernameSchema.safeParse('a'.repeat(21)).success).toBe(false)
    expect(usernameSchema.safeParse('çağla').success).toBe(false)
  })
})

describe('mapSettingsError', () => {
  it('maps a taken or reserved username and an unknown timezone', () => {
    expect(mapSettingsError({ code: '23505', message: 'duplicate key' })).toBe('usernameTaken')
    expect(mapSettingsError({ code: '23514', message: 'username is reserved' })).toBe('usernameTaken')
    expect(mapSettingsError({ code: '23514', message: 'timezone is not a valid IANA name' })).toBe(
      'timezoneInvalid',
    )
  })

  it('treats anything else as unknown', () => {
    expect(mapSettingsError({ code: '23514', message: 'other' })).toBe('unknown')
    expect(mapSettingsError({ code: '42501' })).toBe('unknown')
    expect(mapSettingsError({})).toBe('unknown')
  })
})

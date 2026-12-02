import { describe, expect, it } from 'vitest'
import { usernameSchema } from '@/data/auth/authSchemas'
import { mapSettingsError } from './settingsErrors'
import {
  DAILY_GOAL_MAX,
  DISPLAY_NAME_MAX,
  displayNameErrorCode,
  displayNameSchema,
  goalErrorCodes,
  goalsFormSchema,
  WEEKLY_GOAL_MAX,
  type GoalFields,
} from './settingsSchemas'

const f = (hours: string, minutes: string): GoalFields => ({ hours, minutes })
const empty = f('', '')

/** The goals form result: the minutes, or the error code of each goal. */
function goals(daily: GoalFields, weekly: GoalFields = empty) {
  const parsed = goalsFormSchema.safeParse({ daily, weekly })
  return parsed.success ? parsed.data : goalErrorCodes(parsed.error)
}

describe('goals (hours + minutes → minutes; bounds like the database CHECKs)', () => {
  it('repeats the database bounds: a day and a week', () => {
    expect(DAILY_GOAL_MAX).toBe(1440)
    expect(WEEKLY_GOAL_MAX).toBe(10080)
  })

  it('clears a goal when both fields are empty (or only spaces)', () => {
    expect(goals(empty)).toEqual({ daily: null, weekly: null })
    expect(goals(f('  ', ' '))).toEqual({ daily: null, weekly: null })
  })

  it('converts hours and minutes; one empty field counts as 0', () => {
    expect(goals(f('1', '30'))).toEqual({ daily: 90, weekly: null })
    expect(goals(f('2', ''))).toEqual({ daily: 120, weekly: null })
    expect(goals(f('', '45'))).toEqual({ daily: 45, weekly: null })
    expect(goals(f(' 01 ', '05'))).toEqual({ daily: 65, weekly: null })
  })

  it('daily: refuses 0, accepts 1 minute and 24 hours, refuses 24 h 1 min', () => {
    expect(goals(f('0', '0'))).toEqual({ daily: 'goalTooSmall', weekly: null })
    expect(goals(f('0', '1'))).toEqual({ daily: 1, weekly: null })
    expect(goals(f('24', '0'))).toEqual({ daily: 1440, weekly: null })
    expect(goals(f('24', '1'))).toEqual({ daily: 'goalTooLarge', weekly: null })
    expect(goals(f('25', ''))).toEqual({ daily: 'goalTooLarge', weekly: null })
  })

  it('weekly: accepts 168 hours, refuses 168 h 1 min', () => {
    expect(goals(empty, f('168', '0'))).toEqual({ daily: null, weekly: 10080 })
    expect(goals(empty, f('168', '1'))).toEqual({ daily: null, weekly: 'goalTooLarge' })
    expect(goals(empty, f('0', '1'))).toEqual({ daily: null, weekly: 1 })
  })

  it('minutes must be 0–59 (task 036-v2)', () => {
    expect(goals(f('1', '59'))).toEqual({ daily: 119, weekly: null })
    expect(goals(f('1', '60'))).toEqual({ daily: 'goalMinutesTooLarge', weekly: null })
    expect(goals(f('', '90'))).toEqual({ daily: 'goalMinutesTooLarge', weekly: null })
  })

  it('accepts whole numbers only', () => {
    for (const bad of [f('-1', ''), f('1.5', ''), f('', '1,5'), f('a', ''), f('1e2', ''), f('+2', '')]) {
      expect(goals(bad)).toEqual({ daily: 'goalNotNumber', weekly: null })
    }
  })

  it('reports each goal on its own', () => {
    expect(goals(f('30', ''), f('', '75'))).toEqual({
      daily: 'goalTooLarge',
      weekly: 'goalMinutesTooLarge',
    })
  })

  it('allows a weekly goal smaller than the daily goal (task 036-v2)', () => {
    expect(goals(f('10', '0'), f('1', '0'))).toEqual({ daily: 600, weekly: 60 })
  })
})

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

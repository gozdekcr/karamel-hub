import '@/data/zodConfig'
import { z } from 'zod'
import { toMinutes } from '@/domain/goals/goalTime'
import { SUPPORTED_LANGUAGES } from '@/domain/language/language'

// Settings (P1-13, UI_UX.md §2.9). The username rules are the sign-up rules (usernameSchema in
// data/auth/authSchemas.ts, ADR-0033). The display name repeats the database CHECK: 1–30
// characters after trimming (DATABASE.md #53); Turkish letters and any other characters are
// allowed.

export const DISPLAY_NAME_MAX = 30

// Error codes double as i18n keys under "settings:errors.*" (ADR-0010).
export const SETTINGS_ERROR_CODES = [
  'displayNameRequired',
  'displayNameTooLong',
  'usernameTaken',
  'timezoneInvalid',
  'goalNotNumber',
  'goalMinutesTooLarge',
  'goalTooSmall',
  'goalTooLarge',
  'unknown',
] as const
export type SettingsErrorCode = (typeof SETTINGS_ERROR_CODES)[number]

const code = (c: SettingsErrorCode) => ({ error: c })

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, code('displayNameRequired'))
  .max(DISPLAY_NAME_MAX, code('displayNameTooLong'))

/** The first error code of a failed display-name parse. */
export function displayNameErrorCode(error: z.ZodError): SettingsErrorCode {
  const message = error.issues[0]?.message ?? ''
  return (SETTINGS_ERROR_CODES as readonly string[]).includes(message)
    ? (message as SettingsErrorCode)
    : 'unknown'
}

// Goals (P2-03, ADR-0025): entered as hours + minutes, stored as minutes. The bounds repeat
// the database CHECKs (migration …_goal_bounds.sql; DATABASE.md §3; task 033-v2, K4).
export const DAILY_GOAL_MAX = 1440 // a day
export const WEEKLY_GOAL_MAX = 10080 // a week

/** The two text fields of one goal, as typed. */
export type GoalFields = { hours: string; minutes: string }

const WHOLE_NUMBER = /^\d+$/

/**
 * One goal's fields → minutes, or null when both are empty (no goal; clears it). One empty
 * field counts as 0. Whole numbers only; minutes 0–59 (task 036-v2); the total 1 … max.
 */
export function goalFieldsSchema(max: number) {
  return z.object({ hours: z.string(), minutes: z.string() }).transform((fields, ctx) => {
    const hours = fields.hours.trim()
    const minutes = fields.minutes.trim()
    if (hours === '' && minutes === '') return null
    const fail = (c: SettingsErrorCode) => {
      ctx.addIssue({ code: 'custom', message: c })
      return z.NEVER
    }
    if ((hours !== '' && !WHOLE_NUMBER.test(hours)) || (minutes !== '' && !WHOLE_NUMBER.test(minutes))) {
      return fail('goalNotNumber')
    }
    const h = hours === '' ? 0 : Number(hours)
    const m = minutes === '' ? 0 : Number(minutes)
    if (m > 59) return fail('goalMinutesTooLarge')
    const total = toMinutes({ hours: h, minutes: m })
    if (total < 1) return fail('goalTooSmall')
    if (total > max) return fail('goalTooLarge')
    return total
  })
}

/**
 * Both goals of the form. Each is checked on its own: a weekly goal smaller than the daily
 * one is allowed (task 036-v2).
 */
export const goalsFormSchema = z.object({
  daily: goalFieldsSchema(DAILY_GOAL_MAX),
  weekly: goalFieldsSchema(WEEKLY_GOAL_MAX),
})
export type Goals = z.output<typeof goalsFormSchema>

/** The error code of each goal in a failed goals parse. */
export function goalErrorCodes(error: z.ZodError): { daily: SettingsErrorCode | null; weekly: SettingsErrorCode | null } {
  const of = (key: 'daily' | 'weekly'): SettingsErrorCode | null => {
    const message = error.issues.find((issue) => issue.path[0] === key)?.message
    if (message === undefined) return null
    return (SETTINGS_ERROR_CODES as readonly string[]).includes(message)
      ? (message as SettingsErrorCode)
      : 'unknown'
  }
  return { daily: of('daily'), weekly: of('weekly') }
}

const goalMinutes = z.number().int().positive().nullable()

/** The signed-in user's profile and settings rows, as the settings page needs them. */
export const mySettingsSchema = z.object({
  username: z.string(),
  displayName: z.string(),
  language: z.enum(SUPPORTED_LANGUAGES),
  timezone: z.string(),
  dailyGoalMinutes: goalMinutes,
  weeklyGoalMinutes: goalMinutes,
})
export type MySettings = z.infer<typeof mySettingsSchema>

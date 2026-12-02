import { z } from 'zod'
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

/** The signed-in user's profile and settings rows, as the settings page needs them. */
export const mySettingsSchema = z.object({
  username: z.string(),
  displayName: z.string(),
  language: z.enum(SUPPORTED_LANGUAGES),
  timezone: z.string(),
})
export type MySettings = z.infer<typeof mySettingsSchema>

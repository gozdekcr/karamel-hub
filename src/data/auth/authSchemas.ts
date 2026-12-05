import '@/data/zodConfig'
import { z } from 'zod'

// Form validation for sign-in and sign-up (ADR-0015). The database checks the same rules
// again (ADR-0033); reserved and taken usernames are known only to the database
// (is_username_available), so they are not repeated here.

// Error codes double as i18n keys under "auth:errors.*" (ADR-0010).
export const AUTH_ERROR_CODES = [
  'emailInvalid',
  'passwordRequired',
  'passwordTooShort',
  'passwordCharacters',
  'passwordTooLong',
  'usernameTooShort',
  'usernameTooLong',
  'usernameCharacters',
  'usernameDotAtEdge',
  'usernameDoubleDot',
  'usernameTaken',
  'emailTaken',
  'invalidCredentials',
  'signUpsClosed',
  'rateLimited',
  'unknown',
] as const
export type AuthErrorCode = (typeof AUTH_ERROR_CODES)[number]

export function isAuthErrorCode(value: string): value is AuthErrorCode {
  return (AUTH_ERROR_CODES as readonly string[]).includes(value)
}

export const USERNAME_MIN = 3
export const USERNAME_MAX = 20
// The same rules as Supabase Auth (task 031, security review F-5): at least 8 characters
// (config.toml minimum_password_length; hosted: the same value in the dashboard) and at
// least one letter and one digit (password_requirements = "letters_digits"; hosted: "Letters
// and digits"). Supabase counts only a–z and A–Z as letters, so "ğ" alone is not enough.
export const PASSWORD_MIN = 8
// Supabase Auth rejects longer passwords (bcrypt uses at most 72 bytes).
export const PASSWORD_MAX = 72

const code = (c: AuthErrorCode) => ({ error: c })

// Trimmed and lower-cased like the database does (ADR-0033), so "Cagla" is checked as "cagla".
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(USERNAME_MIN, code('usernameTooShort'))
  .max(USERNAME_MAX, code('usernameTooLong'))
  .regex(/^[a-z0-9_.]+$/, code('usernameCharacters'))
  .refine((v) => !v.startsWith('.') && !v.endsWith('.'), code('usernameDotAtEdge'))
  .refine((v) => !v.includes('..'), code('usernameDoubleDot'))

export const emailSchema = z.string().trim().pipe(z.email(code('emailInvalid')))

export const signUpSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(PASSWORD_MIN, code('passwordTooShort'))
    .regex(/[A-Za-z]/, code('passwordCharacters'))
    .regex(/[0-9]/, code('passwordCharacters'))
    .max(PASSWORD_MAX, code('passwordTooLong')),
  username: usernameSchema,
})
export type SignUpInput = z.infer<typeof signUpSchema>

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, code('passwordRequired')),
})
export type SignInInput = z.infer<typeof signInSchema>

/** The first error code per field, for showing next to each input. */
export function fieldErrors<T extends string>(error: z.ZodError): Partial<Record<T, AuthErrorCode>> {
  const result: Partial<Record<T, AuthErrorCode>> = {}
  for (const issue of error.issues) {
    const field = issue.path[0]
    if (typeof field !== 'string' || field in result) continue
    result[field as T] = isAuthErrorCode(issue.message) ? issue.message : 'unknown'
  }
  return result
}

import '@/data/zodConfig'
import { z } from 'zod'
import { clearPendingInvite } from '@/data/rooms/pendingInvite'
import { supabase } from '@/data/supabase'
import { mapSignInError, mapSignUpError } from './authErrors'
import type { AuthErrorCode, SignInInput, SignUpInput } from './authSchemas'

// Sign-up, sign-in, sign-out and the username check (ADR-0001, ADR-0033).

/** true if the username is valid, not reserved and not taken (public.is_username_available). */
export async function isUsernameAvailable(username: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_username_available', { p_username: username })
  if (error) throw error
  return z.boolean().parse(data)
}

/**
 * Creates the account. The username, timezone and language go into the sign-up metadata;
 * the database trigger creates profiles and user_settings from them (ADR-0033). Email
 * confirmation is off (ADR-0027), so a successful sign-up is also signed in.
 * Returns null on success, otherwise an error code for the UI.
 */
export async function signUp(
  input: SignUpInput,
  settings: { timezone: string; language: string },
): Promise<AuthErrorCode | null> {
  const { error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: { username: input.username, timezone: settings.timezone, language: settings.language },
    },
  })
  if (!error) return null

  const mapped = mapSignUpError(error)
  if (mapped !== 'recheckUsername') return mapped
  try {
    return (await isUsernameAvailable(input.username)) ? 'unknown' : 'usernameTaken'
  } catch {
    return 'unknown'
  }
}

/** Returns null on success, otherwise an error code for the UI. */
export async function signIn(input: SignInInput): Promise<AuthErrorCode | null> {
  const { error } = await supabase.auth.signInWithPassword(input)
  return error ? mapSignInError(error) : null
}

/** Signs out; a pending invite of this tab is dropped with the account (task 055). */
export async function signOut(): Promise<void> {
  clearPendingInvite()
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

/** The browser's IANA timezone, sent at sign-up (#56); the database falls back to UTC. */
export function browserTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}
